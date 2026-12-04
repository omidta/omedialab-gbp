import { Tags, type Stack } from 'aws-cdk-lib';
import * as resourcegroups from 'aws-cdk-lib/aws-resourcegroups';
import type { IConstruct } from 'constructs';
import type { EnvConfig } from './config.js';

export const APP_TAG = 'gbp-reviews';
export const REPO = 'omidta/omedialab-gbp';

/**
 * The tag standard for every resource this repo creates. Keys are lower-case and fixed:
 * - app:        what it belongs to (cost reports, Resource Groups, IAM conditions)
 * - env:        dev or prod
 * - owner:      who to ask
 * - managed-by: cdk, so nobody edits it by hand
 * - repo:       where its code lives
 * - component:  edge (us-east-1) or service (ap-southeast-2)
 */
export function applyStandardTags(
  scope: IConstruct,
  config: EnvConfig,
  stacks: { edge: Stack; service: Stack },
): void {
  Tags.of(scope).add('app', APP_TAG);
  Tags.of(scope).add('env', config.envName);
  Tags.of(scope).add('owner', config.owner ?? 'omedia');
  Tags.of(scope).add('managed-by', 'cdk');
  Tags.of(scope).add('repo', REPO);
  Tags.of(stacks.edge).add('component', 'edge');
  Tags.of(stacks.service).add('component', 'service');
}

/**
 * One Resource Group per environment per region, built from the tags above, so the console's
 * Resource Groups / Tag Editor view shows exactly this app's resources. Groups are regional.
 */
export function addResourceGroup(stack: Stack, config: EnvConfig): void {
  new resourcegroups.CfnGroup(stack, 'ResourceGroup', {
    name: `${APP_TAG}-${config.envName}`,
    description: `All ${APP_TAG} resources in ${config.envName} in ${stack.region}`,
    resourceQuery: {
      type: 'TAG_FILTERS_1_0',
      query: {
        resourceTypeFilters: ['AWS::AllSupported'],
        tagFilters: [
          { key: 'app', values: [APP_TAG] },
          { key: 'env', values: [config.envName] },
        ],
      },
    },
  });
}
