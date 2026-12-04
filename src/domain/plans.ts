import plansJson from '../../config/plans.json' with { type: 'json' };
import type { Plan, PlanName } from './types.js';

export class UnknownPlanError extends Error {
  constructor(name: string) {
    super(`Unknown plan: ${name}`);
    this.name = 'UnknownPlanError';
  }
}

const plans = plansJson as Record<PlanName, Omit<Plan, 'name'>>;

export function isPlanName(x: unknown): x is PlanName {
  return typeof x === 'string' && Object.hasOwn(plans, x);
}

export function getPlan(name: string): Plan {
  if (!isPlanName(name)) throw new UnknownPlanError(name);
  return { name, ...plans[name] };
}
