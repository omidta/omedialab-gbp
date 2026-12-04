import type * as usageModule from '../data/usage.js';
import type * as businessesModule from '../data/businesses.js';
import { emptyResponse, placesToNormalized } from '../domain/normalize.js';
import { getPlan } from '../domain/plans.js';
import type { Business, NormalizedReviews } from '../domain/types.js';
import { PlaceNotFoundError, GoogleUnavailableError, type PlacesClient } from '../google/places.js';

/** Structural subset of Powertools Metrics, so tests and callers need not depend on it. */
export interface MetricsSink {
  addMetric(name: string, unit: string, value: number): void;
}

export interface ReviewsDeps {
  places: Pick<PlacesClient, 'getDetails'>;
  usage: Pick<
    typeof usageModule,
    'getGlobalCount' | 'tryConsumeBusinessCall' | 'refundBusinessCall' | 'incrementGlobal'
  >;
  businesses: Pick<typeof businessesModule, 'updateBusiness'>;
  dailyPlacesCap: number;
  metrics?: MetricsSink;
}

const COUNT = 'Count';

export async function getReviewsForBusiness(
  b: Business,
  deps: ReviewsDeps,
  now = new Date(),
): Promise<NormalizedReviews> {
  const iso = now.toISOString();
  const day = iso.slice(0, 10);
  const month = iso.slice(0, 7);

  if (b.status === 'suspended') return emptyResponse('suspended', b.placeId, now);
  if (b.status === 'needs_relink') return emptyResponse('unavailable', b.placeId, now);

  if ((await deps.usage.getGlobalCount(day)) >= deps.dailyPlacesCap) {
    deps.metrics?.addMetric('GlobalCapReached', COUNT, 1);
    return emptyResponse('unavailable', b.placeId, now);
  }

  const plan = getPlan(b.plan);
  if (!(await deps.usage.tryConsumeBusinessCall(b.businessId, plan.monthlyPlacesCalls, month))) {
    deps.metrics?.addMetric('QuotaExceeded', COUNT, 1);
    return emptyResponse('quota_exceeded', b.placeId, now);
  }

  let details;
  try {
    details = await deps.places.getDetails(b.placeId);
  } catch (err) {
    await deps.usage.refundBusinessCall(b.businessId, month);
    if (err instanceof PlaceNotFoundError) {
      deps.metrics?.addMetric('PlaceNeedsRelink', COUNT, 1);
      await deps.businesses.updateBusiness(b.businessId, { status: 'needs_relink' });
      return emptyResponse('unavailable', b.placeId, now);
    }
    if (err instanceof GoogleUnavailableError) {
      deps.metrics?.addMetric('GoogleUnavailable', COUNT, 1);
      return emptyResponse('unavailable', b.placeId, now);
    }
    throw err;
  }

  // The Google call happened, so it counts toward the global cap. A counter failure must not
  // lose a good response.
  try {
    await deps.usage.incrementGlobal(day);
  } catch {
    deps.metrics?.addMetric('GlobalCounterFailed', COUNT, 1);
  }

  // Google place IDs can change; follow the new one. Best effort: the next call retries it.
  if (details.id && details.id !== b.placeId) {
    try {
      await deps.businesses.updateBusiness(b.businessId, { placeId: details.id });
    } catch {
      deps.metrics?.addMetric('PlaceIdUpdateFailed', COUNT, 1);
    }
  }

  const out = placesToNormalized(details, details.id || b.placeId, now);
  out.reviews = out.reviews.slice(0, plan.placesMaxReviews);
  return out;
}
