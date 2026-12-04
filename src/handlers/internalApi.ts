import type {
  APIGatewayProxyEventV2WithLambdaAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import type * as businessesModule from '../data/businesses.js';
import type * as usageModule from '../data/usage.js';
import { getPlan } from '../domain/plans.js';
import type { Business, NormalizedReviews } from '../domain/types.js';
import { GoogleUnavailableError, type PlacesClient } from '../google/places.js';
import { HttpError, json, noContent, toErrorResponse, error } from '../http/response.js';
import {
  createBusinessSchema,
  lookupQuerySchema,
  parseJsonBody,
  parseOrThrow,
  patchBusinessSchema,
  searchQuerySchema,
} from '../http/validation.js';
import type { AuthorizerContext } from './authorizer.js';

export interface InternalDeps {
  businesses: Pick<
    typeof businessesModule,
    | 'createBusiness'
    | 'getBusiness'
    | 'getByExternalId'
    | 'updateBusiness'
    | 'deleteBusiness'
    | 'rotatePublicKey'
  >;
  usage: Pick<
    typeof usageModule,
    'tryConsumeSearch' | 'getBusinessUsage' | 'incrementGlobal' | 'getGlobalCount'
  >;
  places: Pick<PlacesClient, 'searchText'>;
  getReviews: (b: Business) => Promise<NormalizedReviews>;
  searchDailyLimit: number;
  dailyPlacesCap: number;
  logger?: {
    info(msg: string, extra?: Record<string, unknown>): void;
    error(msg: string, err?: Error): void;
  };
}

type Event = APIGatewayProxyEventV2WithLambdaAuthorizer<AuthorizerContext>;
interface Call {
  event: Event;
  consumerId: string;
  scopes: Set<string>;
  params: Record<string, string>;
}
type RouteHandler = (c: Call) => Promise<APIGatewayProxyStructuredResultV2>;

/** Single source of truth for internal routes; the OpenAPI test checks the contract against it. */
export const INTERNAL_ROUTES = [
  'GET /v1/places/search',
  'POST /v1/businesses',
  'GET /v1/businesses',
  'GET /v1/businesses/{id}',
  'PATCH /v1/businesses/{id}',
  'DELETE /v1/businesses/{id}',
  'POST /v1/businesses/{id}/rotate-public-key',
  'GET /v1/businesses/{id}/reviews',
] as const;
type RouteKey = (typeof INTERNAL_ROUTES)[number];

const notFound = () => new HttpError(404, 'not_found', 'Not found');
const forbidden = () => new HttpError(403, 'forbidden', 'Missing required scope');

/** `admin` satisfies every scope requirement. */
const has = (c: Call, scope: string) => c.scopes.has('admin') || c.scopes.has(scope);
const need = (c: Call, ...anyOf: string[]) => {
  if (!anyOf.some((s) => has(c, s))) throw forbidden();
};
/** Billing and admin keys may reach businesses of other consumers (the billing website is its own consumer). */
const crossTenant = (c: Call) => has(c, 'businesses:billing');

const today = () => new Date().toISOString().slice(0, 10);
const thisMonth = () => new Date().toISOString().slice(0, 7);

function compile(route: string) {
  const [method, path] = route.split(' ') as [string, string];
  const names: string[] = [];
  const re = new RegExp(
    '^' + path.replace(/\{(\w+)\}/g, (_m, n: string) => (names.push(n), '([^/]+)')) + '/?$',
  );
  return { method, re, names };
}

export function createInternalHandler(deps: InternalDeps) {
  const { businesses, usage } = deps;

  async function loadOwned(c: Call, id: string, opts: { allowBilling?: boolean } = {}) {
    const b = await businesses.getBusiness(id);
    if (!b) throw notFound();
    const cross = c.scopes.has('admin') || (opts.allowBilling && crossTenant(c));
    if (b.consumerId !== c.consumerId && !cross) throw notFound();
    return b;
  }

  const handlers: Record<RouteKey, RouteHandler> = {
    'GET /v1/places/search': async (c) => {
      need(c, 'places:search');
      const q = parseOrThrow(searchQuerySchema, c.event.queryStringParameters ?? {});
      const day = today();
      // Searches draw on the same Google spend as reviews, so honour the same daily cap.
      if ((await usage.getGlobalCount(day)) >= deps.dailyPlacesCap) {
        throw new HttpError(503, 'upstream_unavailable', 'Place search is paused for today');
      }
      if (!(await usage.tryConsumeSearch(c.consumerId, deps.searchDailyLimit, day))) {
        throw new HttpError(429, 'search_limit', 'Daily place search limit reached');
      }
      let results;
      try {
        results = await deps.places.searchText(q.q, q.near);
      } catch (err) {
        if (err instanceof GoogleUnavailableError) {
          throw new HttpError(502, 'upstream_unavailable', 'Place search is temporarily unavailable');
        }
        throw err;
      }
      await usage.incrementGlobal(day).catch(() => undefined);
      return json(200, { results });
    },

    'POST /v1/businesses': async (c) => {
      need(c, 'businesses:create');
      const input = parseOrThrow(
        createBusinessSchema,
        parseJsonBody(c.event.body, c.event.isBase64Encoded),
      );
      const plan = input.plan ?? 'free';
      if (plan !== 'free' && !has(c, 'businesses:billing')) {
        throw new HttpError(403, 'plan_forbidden', 'This key can only create businesses on the free plan');
      }
      const { business, created } = await businesses.createBusiness({
        consumerId: c.consumerId,
        externalId: input.externalId,
        placeId: input.placeId,
        plan,
      });
      return json(created ? 201 : 200, business);
    },

    'GET /v1/businesses': async (c) => {
      need(c, 'businesses:read');
      const q = parseOrThrow(lookupQuerySchema, c.event.queryStringParameters ?? {});
      const owner = q.consumerId ?? c.consumerId;
      if (owner !== c.consumerId && !crossTenant(c)) throw notFound();
      const b = await businesses.getByExternalId(owner, q.externalId);
      if (!b) throw notFound();
      return json(200, b);
    },

    'GET /v1/businesses/{id}': async (c) => {
      need(c, 'businesses:read');
      const b = await loadOwned(c, c.params.id!, { allowBilling: true });
      const month = thisMonth();
      return json(200, {
        ...b,
        usage: {
          month,
          placesCalls: await usage.getBusinessUsage(b.businessId, month),
          limit: getPlan(b.plan).monthlyPlacesCalls,
        },
      });
    },

    'PATCH /v1/businesses/{id}': async (c) => {
      need(c, 'businesses:create', 'businesses:billing');
      const b = await loadOwned(c, c.params.id!, { allowBilling: true });
      const patch = parseOrThrow(
        patchBusinessSchema,
        parseJsonBody(c.event.body, c.event.isBase64Encoded),
      );
      if ((patch.plan !== undefined || patch.status !== undefined) && !has(c, 'businesses:billing')) {
        throw forbidden();
      }
      if (
        (patch.placeId !== undefined || patch.allowedOrigins !== undefined) &&
        !has(c, 'businesses:create')
      ) {
        throw forbidden();
      }
      // Billing may reach other consumers' businesses for plan and status only; repointing a
      // place or editing origins stays with the owner (or admin).
      const foreign = b.consumerId !== c.consumerId && !c.scopes.has('admin');
      if (foreign && (patch.placeId !== undefined || patch.allowedOrigins !== undefined)) {
        throw forbidden();
      }
      // A new placeId is the owner's way out of needs_relink.
      if (patch.placeId !== undefined && patch.status === undefined && b.status === 'needs_relink') {
        patch.status = 'active';
      }
      return json(200, await businesses.updateBusiness(b.businessId, patch));
    },

    'DELETE /v1/businesses/{id}': async (c) => {
      if (!c.scopes.has('admin')) throw forbidden();
      const b = await loadOwned(c, c.params.id!);
      await businesses.deleteBusiness(b.businessId);
      return noContent();
    },

    'POST /v1/businesses/{id}/rotate-public-key': async (c) => {
      need(c, 'businesses:create');
      const b = await loadOwned(c, c.params.id!);
      return json(200, { publicKey: await businesses.rotatePublicKey(b.businessId) });
    },

    'GET /v1/businesses/{id}/reviews': async (c) => {
      need(c, 'businesses:read');
      const b = await loadOwned(c, c.params.id!);
      return json(200, await deps.getReviews(b));
    },
  };

  const table = INTERNAL_ROUTES.map((key) => ({ key, ...compile(key) }));

  return async (event: Event): Promise<APIGatewayProxyStructuredResultV2> => {
    const method = event.requestContext.http.method;
    const path = event.rawPath;
    let status = 500;
    let consumerId: string | undefined;
    try {
      const route = table.find((r) => r.method === method && r.re.test(path));
      if (!route) throw notFound();
      const auth = event.requestContext.authorizer?.lambda;
      if (!auth?.consumerId) throw new HttpError(401, 'unauthorized', 'Missing credentials');
      consumerId = auth.consumerId;
      const match = route.re.exec(path)!;
      const params = Object.fromEntries(
        route.names.map((n, i) => [n, decodeURIComponent(match[i + 1]!)]),
      );
      const res = await handlers[route.key]({
        event,
        consumerId: auth.consumerId,
        scopes: new Set((auth.scopes ?? '').split(' ').filter(Boolean)),
        params,
      });
      status = res.statusCode ?? 200;
      return res;
    } catch (err) {
      if (err instanceof HttpError) {
        status = err.status;
        return toErrorResponse(err);
      }
      deps.logger?.error('unhandled error', err instanceof Error ? err : new Error(String(err)));
      return error(500, 'internal_error', 'Internal error');
    } finally {
      // Never log bodies or Places content: route, status and consumer only.
      deps.logger?.info('request', { method, path: path.replace(/biz_\w+/g, '{id}'), status, consumerId });
    }
  };
}

// ---- Lambda entry point (real dependencies, built lazily on first invocation) ----
type Handler = ReturnType<typeof createInternalHandler>;
let app: Promise<Handler> | undefined;

async function build(): Promise<Handler> {
  const [businesses, usage, { getReviewsForBusiness }, runtime] = await Promise.all([
    import('../data/businesses.js'),
    import('../data/usage.js'),
    import('../services/reviews.js'),
    import('../runtime.js'),
  ]);
  const places = await runtime.getPlacesClient();
  return createInternalHandler({
    businesses,
    usage,
    places,
    searchDailyLimit: Number(process.env.SEARCH_DAILY_LIMIT ?? 500),
    dailyPlacesCap: runtime.dailyPlacesCap(),
    logger: {
      info: (msg, extra) => runtime.logger.info(msg, extra ?? {}),
      error: (msg, err) => runtime.logger.error(msg, err ?? new Error(msg)),
    },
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

export const handler = async (event: Event): Promise<APIGatewayProxyStructuredResultV2> => {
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
