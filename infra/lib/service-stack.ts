import { fileURLToPath } from 'node:url';
import { CfnOutput, Duration, Fn, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { AccessLogFormat } from 'aws-cdk-lib/aws-apigateway';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as authorizers from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cwActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import type { Construct } from 'constructs';
import { INTERNAL_ROUTES } from '../../src/handlers/internalApi.js';
import { PUBLIC_ROUTES } from '../../src/handlers/publicApi.js';
import type { EnvConfig } from './config.js';
import { acknowledge } from './nag.js';
import { addResourceGroup } from './tags.js';

export interface ServiceStackProps extends StackProps {
  config: EnvConfig;
  certificate: acm.ICertificate;
  /** Undefined when the environment runs without the web ACL (`wafEnabled: false`). */
  webAclArn?: string;
}

const entry = (file: string) => fileURLToPath(new URL(`../../src/handlers/${file}`, import.meta.url));

const ESM_BANNER =
  "import { createRequire } from 'module';const require = createRequire(import.meta.url);";

export class ServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: ServiceStackProps) {
    super(scope, id, props);
    const { config } = props;
    const prefix = `gbp-reviews/${config.envName}`;

    // ---- DynamoDB (on-demand). Places content is never stored: only placeId. ----
    const businesses = new dynamodb.Table(this, 'Businesses', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    // No externalId GSI: lookups go through the strongly consistent uniqueness item (see data/businesses.ts).
    businesses.addGlobalSecondaryIndex({
      indexName: 'publicKey-index',
      partitionKey: { name: 'publicKey', type: dynamodb.AttributeType.STRING },
    });
    const consumers = new dynamodb.Table(this, 'Consumers', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    const usage = new dynamodb.Table(this, 'Usage', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expiresAt',
      removalPolicy: RemovalPolicy.DESTROY,
    });
    acknowledge(usage, [
      {
        id: 'AwsSolutions-DDB3',
        reason:
          'Usage holds disposable counters that expire by TTL (13 months for quota, 2 days for caps). Losing them resets a quota window at worst; a restore would be stale anyway.',
      },
    ]);

    // ---- Secrets ----
    const originSecret = new secretsmanager.Secret(this, 'OriginVerify', {
      secretName: `${prefix}/origin-verify`,
      description: 'Shared secret CloudFront sends as x-origin-verify so only CloudFront can reach the public routes',
      generateSecretString: { passwordLength: 48, excludePunctuation: true },
    });
    const placesKeySecret =
      config.googleAuthMode === 'apiKey'
        ? new secretsmanager.Secret(this, 'PlacesApiKey', {
            secretName: `${prefix}/places-api-key`,
            description: 'Restricted Google Places API key. Replace the generated placeholder with the real key.',
          })
        : undefined;
    for (const [secret, why] of [
      [
        originSecret,
        'Automatic rotation is deliberately off: CloudFront reads this value only at deploy time, so rotating it alone would make CloudFront send a stale header and take the public API offline until the next deploy. Rotate by redeploying (runbook).',
      ],
      [
        placesKeySecret,
        'A Google API key cannot be rotated by Secrets Manager without a custom Lambda that calls the Google API Keys API. Rotation is a manual 90-day runbook step.',
      ],
    ] as const) {
      if (secret) acknowledge(secret, [{ id: 'AwsSolutions-SMG4', reason: why }]);
    }

    // ---- Lambdas ----
    const baseEnv: Record<string, string> = {
      POWERTOOLS_SERVICE_NAME: 'gbp-reviews',
      POWERTOOLS_METRICS_NAMESPACE: 'GbpReviews',
      LOG_LEVEL: 'INFO',
      NODE_OPTIONS: '--enable-source-maps',
    };
    const googleEnv: Record<string, string> = {
      GOOGLE_AUTH_MODE: config.googleAuthMode,
      GCP_QUOTA_PROJECT: config.gcpQuotaProject,
      DAILY_PLACES_CAP: String(config.dailyPlacesCap),
      BUSINESSES_TABLE: businesses.tableName,
      USAGE_TABLE: usage.tableName,
      ...(config.wifCredentialConfig
        ? { WIF_CREDENTIAL_CONFIG: JSON.stringify(config.wifCredentialConfig) }
        : {}),
      ...(placesKeySecret ? { PLACES_API_KEY_SECRET_ARN: placesKeySecret.secretArn } : {}),
    };

    const makeFunction = (
      name: string,
      file: string,
      env: Record<string, string>,
      opts: { memorySize: number; timeout: Duration; reservedConcurrentExecutions?: number },
    ) => {
      const logGroup = new logs.LogGroup(this, `${name}Logs`, {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      });
      // Explicit role: only log writes, no AWS managed policy.
      const role = new iam.Role(this, `${name}Role`, {
        assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      });
      logGroup.grantWrite(role);
      const fn = new NodejsFunction(this, name, {
        entry: entry(file),
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_24_X,
        architecture: lambda.Architecture.ARM_64,
        role,
        logGroup,
        environment: { ...baseEnv, ...env },
        bundling: {
          format: OutputFormat.ESM,
          target: 'node24',
          minify: true,
          sourceMap: true,
          mainFields: ['module', 'main'],
          banner: ESM_BANNER,
          externalModules: [],
        },
        ...opts,
      });
      acknowledge(fn, [
        {
          id: 'AwsSolutions-L1',
          reason:
            'The design pins nodejs24.x (Node 24 LTS, validated with Powertools v2 and google-auth-library). Newer runtimes exist; moving is a deliberate upgrade task, not an automatic one.',
        },
      ]);
      return { fn, role };
    };
    const allow = (role: iam.IRole, actions: string[], resources: string[]) =>
      role.addToPrincipalPolicy(new iam.PolicyStatement({ actions, resources }));

    const authorizer = makeFunction(
      'Authorizer',
      'authorizer.ts',
      { CONSUMERS_TABLE: consumers.tableName },
      { memorySize: 256, timeout: Duration.seconds(5) },
    );
    allow(authorizer.role, ['dynamodb:GetItem'], [consumers.tableArn]);

    const internal = makeFunction(
      'InternalApi',
      'internalApi.ts',
      { ...googleEnv, SEARCH_DAILY_LIMIT: '500' },
      { memorySize: 512, timeout: Duration.seconds(15) },
    );
    const publicFn = makeFunction(
      'PublicApi',
      'publicApi.ts',
      { ...googleEnv, ORIGIN_VERIFY_SECRET_ARN: originSecret.secretArn },
      {
        memorySize: 512,
        timeout: Duration.seconds(15),
        reservedConcurrentExecutions: config.publicApiReservedConcurrency,
      },
    );
    const publicKeyIndexArn = `${businesses.tableArn}/index/publicKey-index`;
    // The public (internet-facing) function only resolves a public key and flags/updates a business.
    allow(internal.role, ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'], [businesses.tableArn]);
    allow(publicFn.role, ['dynamodb:UpdateItem'], [businesses.tableArn]);
    for (const { role } of [internal, publicFn]) {
      allow(role, ['dynamodb:Query'], [publicKeyIndexArn]);
      allow(role, ['dynamodb:GetItem', 'dynamodb:UpdateItem', 'dynamodb:BatchGetItem'], [usage.tableArn]);
      placesKeySecret?.grantRead(role);
    }
    originSecret.grantRead(publicFn.role);

    // ---- HTTP API ----
    const api = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: `gbp-reviews-${config.envName}`,
      createDefaultStage: false,
    });
    const accessLogs = new logs.LogGroup(this, 'ApiAccessLogs', {
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const stage = new apigwv2.HttpStage(this, 'Stage', {
      httpApi: api,
      autoDeploy: true,
      throttle: { burstLimit: 200, rateLimit: 100 },
      accessLogSettings: {
        destination: new apigwv2.LogGroupLogDestination(accessLogs),
        // No client IP, no path values: route template, status and timing only.
        format: AccessLogFormat.custom(
          JSON.stringify({
            requestId: '$context.requestId',
            routeKey: '$context.routeKey',
            status: '$context.status',
            responseLatency: '$context.responseLatency',
            integrationError: '$context.integrationErrorMessage',
          }),
        ),
      },
    });

    const lambdaAuthorizer = new authorizers.HttpLambdaAuthorizer('ApiKeyAuthorizer', authorizer.fn, {
      responseTypes: [authorizers.HttpLambdaResponseType.SIMPLE],
      resultsCacheTtl: Duration.seconds(300),
      identitySource: ['$request.header.x-api-key'],
    });
    const internalIntegration = new integrations.HttpLambdaIntegration('InternalIntegration', internal.fn);
    const publicIntegration = new integrations.HttpLambdaIntegration('PublicIntegration', publicFn.fn);

    const addRoute = (key: string, integration: apigwv2.HttpRouteIntegration, authz?: apigwv2.IHttpRouteAuthorizer) => {
      const [method, path] = key.split(' ') as [keyof typeof apigwv2.HttpMethod, string];
      api.addRoutes({ path, methods: [apigwv2.HttpMethod[method]], integration, authorizer: authz });
    };
    for (const key of INTERNAL_ROUTES) addRoute(key, internalIntegration, lambdaAuthorizer);
    for (const key of PUBLIC_ROUTES) addRoute(key, publicIntegration);

    acknowledge(
      api,
      [
        {
          id: 'AwsSolutions-APIG4',
          reason:
            'The /v1/public/* routes are intentionally unauthenticated (browsers call them). They are reachable only through CloudFront (x-origin-verify secret checked first in the Lambda), are rate limited by WAF, throttled at the stage, and capped by reserved concurrency and per-business quotas.',
        },
      ],
    );

    // ---- CloudFront (public routes only) ----
    const apiHost = Fn.select(2, Fn.split('/', api.apiEndpoint));
    const origin = new origins.HttpOrigin(apiHost, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
      customHeaders: {
        'x-origin-verify': originSecret.secretValue.unsafeUnwrap(),
        // The secret is a CloudFormation dynamic reference, resolved only when this resource changes.
        // Bumping originHeaderRevision changes it, so a rotated secret reaches CloudFront on redeploy.
        'x-origin-rev': String(config.originHeaderRevision ?? 1),
      },
    });
    const denyFn = new cloudfront.Function(this, 'DenyNonPublic', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      comment: 'Only /v1/public/* is served through CloudFront',
      code: cloudfront.FunctionCode.fromInline(
        "function handler() { return { statusCode: 404, statusDescription: 'Not Found', headers: { 'content-type': { value: 'application/json' }, 'cache-control': { value: 'no-store' } }, body: '{\"error\":{\"code\":\"not_found\",\"message\":\"Not found\"}}' }; }",
      ),
    });
    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `gbp-reviews ${config.envName}`,
      domainNames: [config.domainName],
      certificate: props.certificate,
      webAclId: props.webAclArn,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL, // NZ edge locations are only in the all-regions class
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultBehavior: {
        origin,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: denyFn, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        '/v1/public/*': {
          origin,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          compress: true,
        },
      },
    });
    acknowledge(distribution, [
      {
        id: 'AwsSolutions-CFR1',
        reason: 'Public global service: NZ businesses\' customers browse from anywhere, so geo restriction would break pages for travellers.',
      },
      {
        id: 'AwsSolutions-CFR3',
        reason:
          'Privacy-first design: CloudFront standard logs would retain viewer IPs. WAF sampled requests, API access logs (no IPs) and Lambda logs cover operations.',
      },
      ...(props.webAclArn
        ? []
        : [
            {
              id: 'AwsSolutions-CFR2',
              reason:
                'wafEnabled: false saves the fixed WAF cost while only a few sites use the service. API Gateway throttling, the daily Places cap, per-business quotas, reserved concurrency and the x-origin-verify header still bound abuse. Turn the ACL on as clients grow.',
            },
          ]),
    ]);

    const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
      hostedZoneId: config.hostedZoneId,
      zoneName: config.hostedZoneName,
    });
    const alias = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
    new route53.ARecord(this, 'AliasA', { zone, recordName: config.domainName, target: alias });
    new route53.AaaaRecord(this, 'AliasAaaa', { zone, recordName: config.domainName, target: alias });

    // ---- Alarms and budget ----
    const alertTopic = new sns.Topic(this, 'Alerts', { enforceSSL: true });
    alertTopic.addSubscription(new subs.EmailSubscription(config.alertEmail));
    acknowledge(alertTopic, [
      {
        id: 'AwsSolutions-SNS2',
        reason:
          'CloudWatch alarms cannot publish to a topic encrypted with the AWS managed SNS key, and a customer managed key is disproportionate for alert notifications that contain no customer data.',
      },
    ]);
    const alarmAction = new cwActions.SnsAction(alertTopic);
    const period = Duration.minutes(5);

    for (const [name, fn] of [
      ['Authorizer', authorizer.fn],
      ['InternalApi', internal.fn],
      ['PublicApi', publicFn.fn],
    ] as const) {
      new cloudwatch.Alarm(this, `${name}ErrorRate`, {
        alarmDescription: `${name} Lambda error rate above 1% for 5 minutes`,
        metric: new cloudwatch.MathExpression({
          expression: '100 * errors / invocations',
          usingMetrics: { errors: fn.metricErrors({ period }), invocations: fn.metricInvocations({ period }) },
          period,
        }),
        threshold: 1,
        evaluationPeriods: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }
    const appMetric = (metricName: string) =>
      new cloudwatch.Metric({
        namespace: 'GbpReviews',
        metricName,
        dimensionsMap: { service: 'gbp-reviews' },
        statistic: 'Sum',
        period,
      });
    new cloudwatch.Alarm(this, 'GlobalCapReached', {
      alarmDescription: 'Daily Google Places cap reached: reviews are being served as unavailable',
      metric: appMetric('GlobalCapReached'),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
    new cloudwatch.Alarm(this, 'GoogleUnavailable', {
      alarmDescription: 'More than 10 Google Places failures in 5 minutes',
      metric: appMetric('GoogleUnavailable'),
      threshold: 10,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetName: `gbp-reviews-${config.envName}-monthly`,
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: config.monthlyBudgetUsd, unit: 'USD' },
      },
      notificationsWithSubscribers: [
        { notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold: 80, thresholdType: 'PERCENTAGE' }, subscribers: [{ subscriptionType: 'EMAIL', address: config.alertEmail }] },
        { notification: { notificationType: 'FORECASTED', comparisonOperator: 'GREATER_THAN', threshold: 100, thresholdType: 'PERCENTAGE' }, subscribers: [{ subscriptionType: 'EMAIL', address: config.alertEmail }] },
      ],
    });
    void stage;

    addResourceGroup(this, config);

    // Values the Google Cloud setup runbook needs (docs/runbooks/google-cloud-setup.md).
    new CfnOutput(this, 'InternalRoleName', { value: internal.role.roleName });
    new CfnOutput(this, 'PublicRoleName', { value: publicFn.role.roleName });
    new CfnOutput(this, 'ApiEndpoint', { value: api.apiEndpoint });
    new CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
  }
}
