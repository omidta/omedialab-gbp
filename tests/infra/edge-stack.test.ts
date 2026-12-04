import type { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildStacks } from './stacks.js';

let template: Template;
let app: App;

beforeAll(() => {
  const stacks = buildStacks();
  app = stacks.app;
  const edge = stacks.edge;
  template = Template.fromStack(edge);
}, 120_000);

describe('EdgeStack (us-east-1)', () => {
  it('has a DNS-validated ACM certificate for the API domain', () => {
    template.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'reviews-api-test.example.com',
      ValidationMethod: 'DNS',
    });
  });

  it('has a CLOUDFRONT-scoped web ACL with a rate-based rule limited to 100 per IP', () => {
    template.hasResourceProperties('AWS::WAFv2::WebACL', {
      Scope: 'CLOUDFRONT',
      DefaultAction: { Allow: {} },
      Rules: Match.arrayWith([
        Match.objectLike({
          Statement: { RateBasedStatement: Match.objectLike({ Limit: 100, AggregateKeyType: 'IP' }) },
          Action: { Block: {} },
        }),
      ]),
    });
  });

  it('attaches the three AWS managed rule groups', () => {
    for (const name of [
      'AWSManagedRulesCommonRuleSet',
      'AWSManagedRulesKnownBadInputsRuleSet',
      'AWSManagedRulesAmazonIpReputationList',
    ]) {
      template.hasResourceProperties('AWS::WAFv2::WebACL', {
        Rules: Match.arrayWith([
          Match.objectLike({
            Statement: { ManagedRuleGroupStatement: Match.objectLike({ Name: name, VendorName: 'AWS' }) },
          }),
        ]),
      });
    }
  });

  it('is tagged component=edge and has its own Resource Group (groups are regional)', () => {
    template.hasResourceProperties('AWS::WAFv2::WebACL', {
      Tags: Match.arrayWith([
        { Key: 'app', Value: 'gbp-reviews' },
        { Key: 'component', Value: 'edge' },
        { Key: 'managed-by', Value: 'cdk' },
      ]),
    });
    template.hasResourceProperties('AWS::ResourceGroups::Group', { Name: 'gbp-reviews-test' });
  });

  it('has no unsuppressed cdk-nag errors', () => {
    // cdk-nag 3 reports through CDK's policy validation: any unacknowledged finding makes synth throw.
    expect(() => app.synth()).not.toThrow();
  });
});
