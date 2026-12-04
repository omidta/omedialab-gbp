import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App, Validations } from 'aws-cdk-lib';
import { AwsSolutionsChecks } from 'cdk-nag';
import { EdgeStack } from '../../infra/lib/edge-stack.js';
import { ServiceStack } from '../../infra/lib/service-stack.js';
import type { EnvConfig } from '../../infra/lib/config.js';
import { applyStandardTags } from '../../infra/lib/tags.js';

export const testConfig: EnvConfig = {
  envName: 'test',
  account: '111111111111',
  domainName: 'reviews-api-test.example.com',
  hostedZoneName: 'example.com',
  hostedZoneId: 'Z0000000000TEST',
  dailyPlacesCap: 1000,
  googleAuthMode: 'apiKey',
  gcpQuotaProject: 'omedia-lab-saas-dev',
  publicApiReservedConcurrency: 20,
  wafRateLimitPer5Min: 100,
  alertEmail: 'alerts@example.com',
  monthlyBudgetUsd: 50,
};

export function buildStacks(config: EnvConfig = testConfig) {
  // A private outdir per build: test files run in parallel and must not share bundling output.
  const app = new App({ outdir: mkdtempSync(join(tmpdir(), 'gbp-cdk-')) });
  const edge = new EdgeStack(app, 'GbpEdge', {
    env: { account: config.account, region: 'us-east-1' },
    crossRegionReferences: true,
    config,
  });
  const service = new ServiceStack(app, 'GbpService', {
    env: { account: config.account, region: 'ap-southeast-2' },
    crossRegionReferences: true,
    config,
    certificate: edge.certificate,
    webAclArn: edge.webAclArn,
  });
  service.addStackDependency(edge);
  applyStandardTags(app, config, { edge, service });
  Validations.of(app).addPlugins(new AwsSolutionsChecks(app, { verbose: true }));
  return { app, edge, service };
}
