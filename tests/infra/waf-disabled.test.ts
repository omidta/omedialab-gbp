import type { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildStacks, testConfig } from './stacks.js';

let app: App;
let edge: Template;
let service: Template;

beforeAll(() => {
  const stacks = buildStacks({ ...testConfig, wafEnabled: false });
  app = stacks.app;
  edge = Template.fromStack(stacks.edge);
  service = Template.fromStack(stacks.service);
}, 120_000);

describe('wafEnabled: false (dev, to save the fixed WAF cost)', () => {
  it('creates no web ACL', () => edge.resourceCountIs('AWS::WAFv2::WebACL', 0));

  it('still creates the certificate', () => edge.resourceCountIs('AWS::CertificateManager::Certificate', 1));

  it('leaves the distribution without a web ACL', () => {
    const dist = Object.values(service.findResources('AWS::CloudFront::Distribution'))[0]!;
    expect(dist.Properties.DistributionConfig.WebACLId).toBeUndefined();
  });

  it('has no unsuppressed cdk-nag errors', () => expect(() => app.synth()).not.toThrow());
});

describe('wafEnabled: false with retainWebAcl (step 1 of removing a deployed ACL)', () => {
  let edgeKept: Template;
  let serviceKept: Template;
  beforeAll(() => {
    const stacks = buildStacks({ ...testConfig, wafEnabled: false, retainWebAcl: true });
    edgeKept = Template.fromStack(stacks.edge);
    serviceKept = Template.fromStack(stacks.service);
  }, 120_000);

  it('keeps the web ACL so it can be detached before it is deleted', () =>
    edgeKept.resourceCountIs('AWS::WAFv2::WebACL', 1));

  it('detaches it from the distribution', () => {
    const dist = Object.values(serviceKept.findResources('AWS::CloudFront::Distribution'))[0]!;
    expect(dist.Properties.DistributionConfig.WebACLId).toBeUndefined();
  });
});
