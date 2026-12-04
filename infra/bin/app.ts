import { App, Validations } from 'aws-cdk-lib';
import { AwsSolutionsChecks } from 'cdk-nag';
import { loadConfig } from '../lib/config.js';
import { EdgeStack } from '../lib/edge-stack.js';
import { ServiceStack } from '../lib/service-stack.js';
import { applyStandardTags } from '../lib/tags.js';

const app = new App();
const envName = (app.node.tryGetContext('env') as string | undefined) ?? 'dev';
const config = loadConfig(envName);

const edge = new EdgeStack(app, `GbpEdge-${envName}`, {
  env: { account: config.account, region: 'us-east-1' },
  crossRegionReferences: true,
  config,
});
const service = new ServiceStack(app, `GbpService-${envName}`, {
  env: { account: config.account, region: 'ap-southeast-2' },
  crossRegionReferences: true,
  config,
  certificate: edge.certificate,
  webAclArn: edge.webAclArn,
});
service.addStackDependency(edge);

applyStandardTags(app, config, { edge, service });
Validations.of(app).addPlugins(new AwsSolutionsChecks(app, { verbose: true }));
