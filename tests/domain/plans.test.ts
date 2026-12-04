import { describe, expect, it } from 'vitest';
import { getPlan, isPlanName, UnknownPlanError } from '../../src/domain/plans.js';

describe('getPlan', () => {
  it.each([
    ['free', 5, 50, 200],
    ['pro', 5, 50, 3000],
    ['growth', 5, 200, 10000],
    ['agency', 5, 200, 10000],
  ] as const)('%s limits', (name, places, bp, calls) => {
    expect(getPlan(name)).toEqual({
      name,
      placesMaxReviews: places,
      bpMaxReviews: bp,
      monthlyPlacesCalls: calls,
    });
  });

  it('throws UnknownPlanError for an unknown plan', () => {
    expect(() => getPlan('gold')).toThrow(UnknownPlanError);
  });

  it('isPlanName narrows known names only', () => {
    expect(isPlanName('pro')).toBe(true);
    expect(isPlanName('gold')).toBe(false);
    expect(isPlanName(42)).toBe(false);
  });
});
