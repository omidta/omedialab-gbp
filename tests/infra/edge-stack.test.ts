import { Annotations, Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildStacks } from './stacks.js';

let template: Template;
let annotations: Annotations;

beforeAll(() => {
  const { edge } = buildStacks();
  template = Template.fromStack(edge);
  annotations = Annotations.fromStack(edge);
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

  it('has no unsuppressed cdk-nag errors', () => {
    const errors = annotations.findError('*', Match.stringLikeRegexp('AwsSolutions-.*'));
    expect(errors.map((e) => `${e.id}: ${String(e.entry.data).slice(0, 140)}`)).toEqual([]);
  });
});
