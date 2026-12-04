import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlacesDetails } from '../../src/domain/normalize.js';
import type { Business } from '../../src/domain/types.js';
import { GoogleUnavailableError, PlaceNotFoundError } from '../../src/google/places.js';
import { getReviewsForBusiness, type ReviewsDeps } from '../../src/services/reviews.js';

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/places-details.json', import.meta.url), 'utf8'),
) as PlacesDetails;

const now = new Date('2026-12-03T10:00:00.000Z');
const biz: Business = {
  businessId: 'biz_1',
  publicKey: 'pk_x',
  consumerId: 'c1',
  externalId: 'e1',
  placeId: fixture.id,
  plan: 'free',
  status: 'active',
  sourcePreference: 'auto',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function makeDeps(overrides: Partial<ReviewsDeps> = {}) {
  const usage = {
    getGlobalCount: vi.fn().mockResolvedValue(0),
    tryConsumeBusinessCall: vi.fn().mockResolvedValue(true),
    refundBusinessCall: vi.fn().mockResolvedValue(undefined),
    incrementGlobal: vi.fn().mockResolvedValue(undefined),
  };
  const places = { getDetails: vi.fn().mockResolvedValue(fixture) };
  const businesses = { updateBusiness: vi.fn().mockResolvedValue(undefined) };
  const metrics = { addMetric: vi.fn() };
  const deps = {
    places,
    usage,
    businesses,
    metrics,
    dailyPlacesCap: 1000,
    ...overrides,
  } as unknown as ReviewsDeps;
  return { deps, usage, places, businesses, metrics };
}

describe('getReviewsForBusiness', () => {
  let m: ReturnType<typeof makeDeps>;
  beforeEach(() => {
    m = makeDeps();
  });

  it('1. suspended: returns suspended and touches no counter or Google', async () => {
    const out = await getReviewsForBusiness({ ...biz, status: 'suspended' }, m.deps, now);
    expect(out).toMatchObject({ status: 'suspended', reviews: [], business: null });
    expect(m.places.getDetails).not.toHaveBeenCalled();
    for (const fn of Object.values(m.usage)) expect(fn).not.toHaveBeenCalled();
  });

  it('2. needs_relink: returns unavailable without calling Google or counting', async () => {
    const out = await getReviewsForBusiness({ ...biz, status: 'needs_relink' }, m.deps, now);
    expect(out.status).toBe('unavailable');
    expect(m.places.getDetails).not.toHaveBeenCalled();
    expect(m.usage.tryConsumeBusinessCall).not.toHaveBeenCalled();
  });

  it('3. global daily cap reached: unavailable, emits GlobalCapReached, no quota use, no Google', async () => {
    m.usage.getGlobalCount.mockResolvedValue(1000);
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('unavailable');
    expect(m.usage.getGlobalCount).toHaveBeenCalledWith('2026-12-03');
    expect(m.metrics.addMetric).toHaveBeenCalledWith('GlobalCapReached', expect.anything(), 1);
    expect(m.usage.tryConsumeBusinessCall).not.toHaveBeenCalled();
    expect(m.places.getDetails).not.toHaveBeenCalled();
  });

  it('4. quota exhausted: quota_exceeded with no Google call and no global increment (Review Focus 1)', async () => {
    m.usage.tryConsumeBusinessCall.mockResolvedValue(false);
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('quota_exceeded');
    expect(out.reviewLink).toContain(fixture.id);
    expect(m.usage.tryConsumeBusinessCall).toHaveBeenCalledWith('biz_1', 200, '2026-12');
    expect(m.places.getDetails).not.toHaveBeenCalled();
    expect(m.usage.incrementGlobal).not.toHaveBeenCalled();
    expect(m.usage.refundBusinessCall).not.toHaveBeenCalled();
  });

  it('emits QuotaExceeded when the quota is exhausted', async () => {
    m.usage.tryConsumeBusinessCall.mockResolvedValue(false);
    await getReviewsForBusiness(biz, m.deps, now);
    expect(m.metrics.addMetric).toHaveBeenCalledWith('QuotaExceeded', expect.anything(), 1);
  });

  it('emits PlaceNeedsRelink when Google says the place is gone', async () => {
    m.places.getDetails.mockRejectedValue(new PlaceNotFoundError());
    await getReviewsForBusiness(biz, m.deps, now);
    expect(m.metrics.addMetric).toHaveBeenCalledWith('PlaceNeedsRelink', expect.anything(), 1);
  });

  it('5. success: calls Google, counts globally, returns ok capped to the plan max', async () => {
    const many = { ...fixture, reviews: Array.from({ length: 8 }, (_, i) => ({ ...fixture.reviews![0]!, name: `r${i}` })) };
    m.places.getDetails.mockResolvedValue(many);
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('ok');
    expect(out.reviews).toHaveLength(5);
    expect(out.reviews.map((r) => r.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(m.places.getDetails).toHaveBeenCalledWith(fixture.id);
    expect(m.usage.incrementGlobal).toHaveBeenCalledWith('2026-12-03');
    expect(m.usage.refundBusinessCall).not.toHaveBeenCalled();
  });

  it('uses the business plan quota', async () => {
    await getReviewsForBusiness({ ...biz, plan: 'growth' }, m.deps, now);
    expect(m.usage.tryConsumeBusinessCall).toHaveBeenCalledWith('biz_1', 10000, '2026-12');
  });

  it('6. place NOT_FOUND: refunds once, flags needs_relink, returns unavailable (Review Focus 3)', async () => {
    m.places.getDetails.mockRejectedValue(new PlaceNotFoundError());
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('unavailable');
    expect(m.usage.refundBusinessCall).toHaveBeenCalledTimes(1);
    expect(m.usage.refundBusinessCall).toHaveBeenCalledWith('biz_1', '2026-12');
    expect(m.businesses.updateBusiness).toHaveBeenCalledWith('biz_1', { status: 'needs_relink' });
  });

  it('7. Google unavailable: refunds once and returns unavailable without flagging the business', async () => {
    m.places.getDetails.mockRejectedValue(new GoogleUnavailableError('HTTP 503'));
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('unavailable');
    expect(m.usage.refundBusinessCall).toHaveBeenCalledTimes(1);
    expect(m.businesses.updateBusiness).not.toHaveBeenCalled();
  });

  it('8. place id changed: updates the stored placeId and links to the new id (Review Focus 3)', async () => {
    m.places.getDetails.mockResolvedValue({ ...fixture, id: 'ChIJnewPlaceId000' });
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('ok');
    expect(m.businesses.updateBusiness).toHaveBeenCalledWith('biz_1', { placeId: 'ChIJnewPlaceId000' });
    expect(out.reviewLink).toContain('ChIJnewPlaceId000');
  });

  it('does not update the placeId when unchanged', async () => {
    await getReviewsForBusiness(biz, m.deps, now);
    expect(m.businesses.updateBusiness).not.toHaveBeenCalled();
  });

  it('an unexpected error refunds the call and is rethrown', async () => {
    m.places.getDetails.mockRejectedValue(new Error('token exchange failed'));
    await expect(getReviewsForBusiness(biz, m.deps, now)).rejects.toThrow('token exchange failed');
    expect(m.usage.refundBusinessCall).toHaveBeenCalledTimes(1);
  });

  it('a failing global counter does not lose a good response', async () => {
    m.usage.incrementGlobal.mockRejectedValue(new Error('ddb throttled'));
    const out = await getReviewsForBusiness(biz, m.deps, now);
    expect(out.status).toBe('ok');
  });

  it('works without a metrics sink', async () => {
    const { deps, usage } = makeDeps({ metrics: undefined });
    usage.getGlobalCount.mockResolvedValue(5000);
    const out = await getReviewsForBusiness(biz, deps, now);
    expect(out.status).toBe('unavailable');
  });
});
