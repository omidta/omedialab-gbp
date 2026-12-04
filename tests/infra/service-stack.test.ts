import type { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildStacks } from './stacks.js';

let template: Template;
let app: App;

beforeAll(() => {
  const stacks = buildStacks();
  app = stacks.app;
  const service = stacks.service;
  template = Template.fromStack(service);
}, 180_000);

const appFunctions = () =>
  Object.values(template.findResources('AWS::Lambda::Function')).filter(
    (r) => r.Properties?.Environment?.Variables?.POWERTOOLS_SERVICE_NAME,
  );

describe('Lambdas', () => {
  it('there are exactly three app functions: authorizer, internal and public', () => {
    expect(appFunctions()).toHaveLength(3);
  });

  it('every app Lambda is nodejs24.x on arm64', () => {
    for (const fn of appFunctions()) {
      expect(fn.Properties.Runtime).toBe('nodejs24.x');
      expect(fn.Properties.Architectures).toEqual(['arm64']);
    }
  });

  it('the public Lambda has reserved concurrency', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      ReservedConcurrentExecutions: 20,
      Environment: { Variables: Match.objectLike({ ORIGIN_VERIFY_SECRET_ARN: Match.anyValue() }) },
    });
  });

  it('only the public Lambda holds reserved concurrency', () => {
    const reserved = appFunctions().filter((f) => f.Properties.ReservedConcurrentExecutions !== undefined);
    expect(reserved).toHaveLength(1);
  });
});

describe('DynamoDB', () => {
  it('businesses has PITR, deletion protection, the publicKey GSI and no externalId GSI', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      DeletionProtectionEnabled: true,
      GlobalSecondaryIndexes: [Match.objectLike({ IndexName: 'publicKey-index' })],
    });
  });

  it('consumers has PITR and deletion protection', () => {
    const tables = Object.values(template.findResources('AWS::DynamoDB::Table'));
    const protectedTables = tables.filter(
      (t) =>
        t.Properties.PointInTimeRecoverySpecification?.PointInTimeRecoveryEnabled === true &&
        t.Properties.DeletionProtectionEnabled === true,
    );
    expect(protectedTables).toHaveLength(2);
  });

  it('usage has TTL on expiresAt and is on-demand', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TimeToLiveSpecification: { AttributeName: 'expiresAt', Enabled: true },
      BillingMode: 'PAY_PER_REQUEST',
    });
  });
});

describe('IAM', () => {
  it('no policy grants dynamodb:*', () => {
    const policies = Object.values(template.findResources('AWS::IAM::Policy'));
    const actions = policies.flatMap((p) =>
      p.Properties.PolicyDocument.Statement.flatMap((s: { Action: string | string[] }) =>
        Array.isArray(s.Action) ? s.Action : [s.Action],
      ),
    );
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.filter((a: string) => a === 'dynamodb:*' || a === '*')).toEqual([]);
  });

  it('the authorizer role can only GetItem on consumers', () => {
    const policies = Object.values(template.findResources('AWS::IAM::Policy'));
    const ddbActionsByPolicy = policies
      .map((p) => p.Properties.PolicyDocument.Statement.filter((s: { Action: string | string[] }) =>
        [s.Action].flat().some((a) => a.startsWith('dynamodb:'))))
      .filter((s: unknown[]) => s.length > 0);
    const readOnlyGetItem = ddbActionsByPolicy.filter((stmts: { Action: string | string[] }[]) =>
      stmts.every((s) => [s.Action].flat().join() === 'dynamodb:GetItem'));
    expect(readOnlyGetItem).toHaveLength(1);
  });
});

describe('Tagging and grouping', () => {
  const standard = [
    { Key: 'app', Value: 'gbp-reviews' },
    { Key: 'env', Value: 'test' },
    { Key: 'owner', Value: 'omedia' },
    { Key: 'managed-by', Value: 'cdk' },
    { Key: 'repo', Value: 'omidta/omedialab-gbp' },
    { Key: 'component', Value: 'service' },
  ];

  // CloudFormation lists tags alphabetically and Match.arrayWith is order-sensitive.
  const sortedStandard = [...standard].sort((a, b) => a.Key.localeCompare(b.Key));

  it.each(['AWS::Lambda::Function', 'AWS::DynamoDB::Table', 'AWS::SecretsManager::Secret', 'AWS::SNS::Topic'])(
    '%s carries the standard tags',
    (type) => {
      const resources = Object.values(template.findResources(type));
      expect(resources.length).toBeGreaterThan(0);
      for (const r of resources.filter((x) => x.Properties?.Tags)) {
        expect(r.Properties.Tags).toEqual(expect.arrayContaining(standard));
      }
      expect(resources.some((r) => r.Properties?.Tags)).toBe(true);
    },
  );

  it('CloudFront and log groups are tagged too', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', { Tags: Match.arrayWith(sortedStandard) });
    template.hasResourceProperties('AWS::Logs::LogGroup', { Tags: Match.arrayWith(sortedStandard) });
  });

  it('has a Resource Group that collects everything tagged for this app and env', () => {
    template.hasResourceProperties('AWS::ResourceGroups::Group', {
      Name: 'gbp-reviews-test',
      ResourceQuery: {
        Type: 'TAG_FILTERS_1_0',
        Query: {
          ResourceTypeFilters: ['AWS::AllSupported'],
          TagFilters: [
            { Key: 'app', Values: ['gbp-reviews'] },
            { Key: 'env', Values: ['test'] },
          ],
        },
      },
    });
  });
});

describe('Public Lambda least privilege', () => {
  it('cannot create or delete businesses', () => {
    const policies = Object.values(template.findResources('AWS::IAM::Policy')).filter((p) =>
      JSON.stringify(p.Properties.Roles).includes('PublicApiRole'),
    );
    expect(policies.length).toBeGreaterThan(0);
    const actions = policies.flatMap((p) =>
      p.Properties.PolicyDocument.Statement.flatMap((s: { Action: string | string[] }) => [s.Action].flat()),
    );
    expect(actions).toContain('dynamodb:UpdateItem');
    expect(actions).not.toContain('dynamodb:PutItem');
    expect(actions).not.toContain('dynamodb:DeleteItem');
  });
});

describe('Secrets', () => {
  it('origin-verify is a generated 48-character secret', () => {
    template.hasResourceProperties('AWS::SecretsManager::Secret', {
      GenerateSecretString: Match.objectLike({ PasswordLength: 48 }),
      Name: Match.stringLikeRegexp('origin-verify'),
    });
  });

  it('places-api-key exists in apiKey mode', () => {
    template.hasResourceProperties('AWS::SecretsManager::Secret', {
      Name: Match.stringLikeRegexp('places-api-key'),
    });
  });
});

describe('HTTP API', () => {
  it('internal routes use a simple-response Lambda authorizer cached 300 s on x-api-key', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      AuthorizerType: 'REQUEST',
      AuthorizerPayloadFormatVersion: '2.0',
      EnableSimpleResponses: true,
      AuthorizerResultTtlInSeconds: 300,
      IdentitySource: ['$request.header.x-api-key'],
    });
  });

  it('public routes have no authorizer and internal routes all have one', () => {
    const routes = Object.values(template.findResources('AWS::ApiGatewayV2::Route'));
    const pub = routes.filter((r) => String(r.Properties.RouteKey).includes('/v1/public/'));
    const internal = routes.filter((r) => !String(r.Properties.RouteKey).includes('/v1/public/'));
    expect(pub.map((r) => r.Properties.RouteKey).sort()).toEqual([
      'GET /v1/public/{publicKey}/review-link',
      'GET /v1/public/{publicKey}/reviews',
    ]);
    for (const r of pub) expect(r.Properties.AuthorizationType ?? 'NONE').toBe('NONE');
    expect(internal).toHaveLength(8);
    for (const r of internal) expect(r.Properties.AuthorizationType).toBe('CUSTOM');
  });

  it('the stage is throttled to burst 200, rate 100 and writes access logs', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      DefaultRouteSettings: { ThrottlingBurstLimit: 200, ThrottlingRateLimit: 100 },
      AccessLogSettings: Match.objectLike({ DestinationArn: Match.anyValue() }),
    });
  });
});

describe('CloudFront', () => {
  it('serves /v1/public/* with CachingDisabled and forwards viewer headers', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['reviews-api-test.example.com'],
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: '/v1/public/*',
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
            OriginRequestPolicyId: 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
            ViewerProtocolPolicy: 'redirect-to-https',
          }),
        ],
      }),
    });
  });

  it('adds the x-origin-verify custom header on the origin', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Origins: Match.arrayWith([
          Match.objectLike({
            OriginCustomHeaders: Match.arrayWith([Match.objectLike({ HeaderName: 'x-origin-verify' })]),
            CustomOriginConfig: Match.objectLike({ OriginProtocolPolicy: 'https-only' }),
          }),
        ]),
      }),
    });
  });

  it('sends an x-origin-rev header so bumping originHeaderRevision forces CloudFront to re-read the secret', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Origins: Match.arrayWith([
          Match.objectLike({ OriginCustomHeaders: Match.arrayWith([{ HeaderName: 'x-origin-rev', HeaderValue: '1' }]) }),
        ]),
      }),
    });
  });

  it('the default behavior serves nothing (internal routes are not reachable through CloudFront)', () => {
    const dist = Object.values(template.findResources('AWS::CloudFront::Distribution'))[0]!;
    const assoc = dist.Properties.DistributionConfig.DefaultCacheBehavior.FunctionAssociations;
    expect(assoc).toEqual([expect.objectContaining({ EventType: 'viewer-request' })]);
  });

  it('attaches the web ACL and the certificate, with TLS 1.2+', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        WebACLId: Match.anyValue(),
        ViewerCertificate: Match.objectLike({ MinimumProtocolVersion: Match.stringLikeRegexp('TLSv1.2') }),
      }),
    });
  });

  it('has Route 53 alias records for IPv4 and IPv6', () => {
    template.resourceCountIs('AWS::Route53::RecordSet', 2);
  });
});

describe('Monitoring and cost', () => {
  it('alarms on Lambda error rate, GlobalCapReached and GoogleUnavailable', () => {
    const alarms = Object.values(template.findResources('AWS::CloudWatch::Alarm'));
    const text = JSON.stringify(alarms);
    expect(text).toContain('GlobalCapReached');
    expect(text).toContain('GoogleUnavailable');
    expect(text).toContain('Errors');
    expect(alarms.length).toBeGreaterThanOrEqual(5);
  });

  it('has a monthly cost budget that emails the alert address', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: Match.objectLike({ TimeUnit: 'MONTHLY', BudgetType: 'COST' }),
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({ Subscribers: [{ SubscriptionType: 'EMAIL', Address: 'alerts@example.com' }] }),
      ]),
    });
  });
});

describe('Outputs for the Google Cloud setup runbook', () => {
  it('exports the Lambda role names that Workload Identity Federation must trust', () => {
    template.hasOutput('InternalRoleName', {});
    template.hasOutput('PublicRoleName', {});
    template.hasOutput('ApiEndpoint', {});
  });
});

describe('cdk-nag', () => {
  it('has no unsuppressed AwsSolutions errors', () => {
    // cdk-nag 3 reports through CDK's policy validation: any unacknowledged finding makes synth throw.
    expect(() => app.synth()).not.toThrow();
  });
});
