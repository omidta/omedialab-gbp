import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { Business, NormalizedReviews } from '../domain/types.js';
import { reviewLink } from '../domain/reviewLink.js';
import { checkAllowedOrigin, corsHeaders, verifyOriginSecret } from '../http/publicGuards.js';
import { error, json } from '../http/response.js';

export interface PublicDeps {
  getByPublicKey(publicKey: string): Promise<Business | null>;
  getReviews(b: Business): Promise<NormalizedReviews>;
  getOriginSecret(): Promise<string>;
  logError?(err: Error): void;
  /** One line per request: ids and statuses only, never review content. */
  logRequest?(entry: {
    businessId: string | undefined;
    route: string | undefined;
    httpStatus: number;
    reviewStatus: string | undefined;
  }): void;
}

export const PUBLIC_ROUTES = [
  'GET /v1/public/{publicKey}/reviews',
  'GET /v1/public/{publicKey}/review-link',
] as const;

const ROUTE_RE = /^\/v1\/public\/([^/]+)\/(reviews|review-link)\/?$/;
const PUBLIC_KEY_RE = /^pk_[A-Za-z0-9]{24}$/;
const OPEN_CORS = { 'Access-Control-Allow-Origin': '*' };
/**
 * Lets one visitor's browser reuse ok reviews for 5 minutes while they move between pages.
 * `private` keeps it out of CloudFront and any shared cache; other statuses stay no-store.
 */
const BROWSER_CACHE = { 'Cache-Control': 'private, max-age=300' };

export function createPublicHandler(deps: PublicDeps) {
  type Trace = { businessId?: string; route?: string; reviewStatus?: string };
  const inner = async (
    event: APIGatewayProxyEventV2,
    trace: Trace,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    // 1. Only CloudFront (which injects the secret) may reach this API. Checked before anything else,
    //    so a direct hit learns nothing and costs nothing.
    if (!verifyOriginSecret(event.headers, await deps.getOriginSecret())) {
      return error(403, 'forbidden', 'Forbidden');
    }

    const match = ROUTE_RE.exec(event.rawPath);
    if (!match || event.requestContext.http.method !== 'GET') {
      return error(404, 'not_found', 'Not found', OPEN_CORS);
    }
    const [, publicKey, route] = match as unknown as [string, string, 'reviews' | 'review-link'];

    trace.route = route;
    const business = PUBLIC_KEY_RE.test(publicKey) ? await deps.getByPublicKey(publicKey) : null;
    if (!business) return error(404, 'not_found', 'Not found', OPEN_CORS);

    trace.businessId = business.businessId;
    const origin = checkAllowedOrigin(event.headers, business);
    if (!origin.ok) return error(origin.status, origin.code, 'Origin not allowed');
    const cors = corsHeaders(origin);

    if (route === 'review-link') return json(200, { url: reviewLink(business.placeId) }, cors);
    const reviews = await deps.getReviews(business);
    trace.reviewStatus = reviews.status;
    return json(200, reviews, reviews.status === 'ok' ? { ...cors, ...BROWSER_CACHE } : cors);
  };

  // Any failure (including an unreadable origin secret) fails closed with a generic 500.
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    const trace: Trace = {};
    let res: APIGatewayProxyStructuredResultV2;
    try {
      res = await inner(event, trace);
    } catch (err) {
      deps.logError?.(err instanceof Error ? err : new Error(String(err)));
      res = error(500, 'internal_error', 'Internal error');
    }
    deps.logRequest?.({
      businessId: trace.businessId,
      route: trace.route,
      httpStatus: res.statusCode ?? 200,
      reviewStatus: trace.reviewStatus,
    });
    return res;
  };
}

// ---- Lambda entry point (real dependencies, built lazily on first invocation) ----
type Handler = ReturnType<typeof createPublicHandler>;
let app: Promise<Handler> | undefined;

async function build(): Promise<Handler> {
  const [businesses, usage, { getReviewsForBusiness }, runtime] = await Promise.all([
    import('../data/businesses.js'),
    import('../data/usage.js'),
    import('../services/reviews.js'),
    import('../runtime.js'),
  ]);
  const places = await runtime.getPlacesClient();
  const secretArn = process.env.ORIGIN_VERIFY_SECRET_ARN;
  if (!secretArn) throw new Error('Missing environment variable ORIGIN_VERIFY_SECRET_ARN');
  return createPublicHandler({
    getByPublicKey: businesses.getByPublicKey,
    getOriginSecret: () => runtime.readSecret(secretArn),
    logError: (err) => runtime.logger.error('unhandled error', err),
    logRequest: (entry) => runtime.logger.info('public request', entry),
    getReviews: (b) =>
      getReviewsForBusiness(b, {
        places,
        usage,
        businesses,
        dailyPlacesCap: runtime.dailyPlacesCap(),
        metrics: runtime.metrics,
      }),
  });
}

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
  app ??= build().catch((err: unknown) => {
    app = undefined; // do not cache a failed cold start
    throw err;
  });
  try {
    return await (await app)(event);
  } finally {
    (await import('../runtime.js')).flushMetrics();
  }
};
