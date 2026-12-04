import { Validations } from 'aws-cdk-lib';
import type { IConstruct } from 'constructs';

/** Acknowledges cdk-nag findings on a construct (and its children). Every entry needs a written reason. */
export function acknowledge(construct: IConstruct, rules: Array<{ id: string; reason: string }>): void {
  for (const rule of rules) Validations.of(construct).acknowledge(rule);
}
