import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyResponse } from '../../src/domain/normalize.js';
import type { Business } from '../../src/domain/types.js';
import { GoogleUnavailableError } from '../../src/google/places.js';
import { createInternalHandler, type InternalDeps } from '../../src/handlers/internalApi.js';
import { internalEvent, type AuthCtx } from '../helpers/events.js';

const PLACE = 'ChIJabcdefghij1';
const profileApp: AuthCtx = { consumerId: 'profile', scopes: 'businesses:create businesses:read places:search' };
const billing: AuthCtx = { consumerId: 'billing', scopes: 'businesses:billing businesses:read' };
const admin: AuthCtx = { consumerId: 'root', scopes: 'admin' };

function makeApp() {
  const store = new Map<string, Business>();
  const ext = new Map<string, string>();
  let seq = 0;
  const businesses = {
    createBusiness: vi.fn(async (i: { consumerId: string; externalId: string; placeId: string; plan: Business['plan'] }) => {
      const k = `${i.consumerId}#${i.externalId}`;
      const existing = ext.get(k);
      if (existing) return { business: store.get(existing)!, created: false };
      const b: Business = {
        businessId: `biz_${++seq}`,
        publicKey: `pk_${seq}`,
        consumerId: i.consumerId,
        externalId: i.externalId,
        placeId: i.placeId,
        plan: i.plan,
        status: 'active',
        sourcePreference: 'auto',
        createdAt: 't',
        updatedAt: 't',
      };
      store.set(b.businessId, b);
      ext.set(k, b.businessId);
      return { business: b, created: true };
    }),
    getBusiness: vi.fn(async (id: string) => store.get(id) ?? null),
    getByExternalId: vi.fn(async (c: string, e: string) => {
      const id = ext.get(`${c}#${e}`);
      return id ? store.get(id)! : null;
    }),
    updateBusiness: vi.fn(async (id: string, patch: Partial<Business>) => {
      const b = { ...store.get(id)!, ...patch };
      store.set(id, b);
      return b;
    }),
    deleteBusiness: vi.fn(async (id: string) => void store.delete(id)),
    rotatePublicKey: vi.fn(async () => 'pk_rotated'),
  };
  const usage = {
    getGlobalCount: vi.fn().mockResolvedValue(0),
    tryConsumeSearch: vi.fn().mockResolvedValue(true),
    getBusinessUsage: vi.fn().mockResolvedValue(7),
    incrementGlobal: vi.fn().mockResolvedValue(undefined),
  };
  const places = {
    searchText: vi.fn().mockResolvedValue([{ placeId: 'p1', name: 'N', address: 'A' }]),
  };
  const getReviews = vi.fn(async (b: Business) => emptyResponse('suspended', b.placeId, new Date()));
  const deps = { businesses, usage, places, getReviews, searchDailyLimit: 500, dailyPlacesCap: 1000 } as unknown as InternalDeps;
  return { handler: createInternalHandler(deps), businesses, usage, places, getReviews, store };
}

const bodyOf = (r: { body?: string }) => JSON.parse(r.body ?? 'null');
const call = async (h: ReturnType<typeof makeApp>['handler'], ...a: Parameters<typeof internalEvent>) =>
  (await h(internalEvent(...a))) as { statusCode: number; body?: string; headers?: Record<string, string> };

let app: ReturnType<typeof makeApp>;
beforeEach(() => {
  app = makeApp();
});

async function seed(auth = profileApp, extra: Record<string, unknown> = {}) {
  const r = await call(app.handler, 'POST', '/v1/businesses', {
    auth,
    body: { placeId: PLACE, externalId: 'page-1', ...extra },
  });
  return bodyOf(r) as Business;
}

describe('routing and errors', () => {
  it('unknown route → 404 not_found in the standard error shape', async () => {
    const r = await call(app.handler, 'GET', '/v1/nope', { auth: admin });
    expect(r.statusCode).toBe(404);
    expect(bodyOf(r)).toEqual({ error: { code: 'not_found', message: expect.any(String) } });
  });

  it('missing authorizer context → 401', async () => {
    const r = await call(app.handler, 'GET', '/v1/businesses/biz_1', { auth: null });
    expect(r.statusCode).toBe(401);
    expect(bodyOf(r).error.code).toBe('unauthorized');
  });

  it('responses are not cacheable and are JSON', async () => {
    const r = await call(app.handler, 'GET', '/v1/nope', { auth: admin });
    expect(r.headers).toMatchObject({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  });

  it('an unexpected error becomes 500 internal_error without leaking the message', async () => {
    app.businesses.getBusiness.mockRejectedValue(new Error('boom secret'));
    const r = await call(app.handler, 'GET', '/v1/businesses/biz_1', { auth: admin });
    expect(r.statusCode).toBe(500);
    expect(bodyOf(r)).toEqual({ error: { code: 'internal_error', message: 'Internal error' } });
  });
});

describe('GET /v1/places/search', () => {
  it('returns candidates, counts globally, and uses the daily limit', async () => {
    const r = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp, query: { q: 'plumber', near: 'Auckland' } });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r)).toEqual({ results: [{ placeId: 'p1', name: 'N', address: 'A' }] });
    expect(app.places.searchText).toHaveBeenCalledWith('plumber', 'Auckland');
    expect(app.usage.tryConsumeSearch).toHaveBeenCalledWith('profile', 500, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(app.usage.incrementGlobal).toHaveBeenCalledTimes(1);
  });

  it('wrong scope → 403 forbidden', async () => {
    const r = await call(app.handler, 'GET', '/v1/places/search', { auth: billing, query: { q: 'plumber' } });
    expect(r.statusCode).toBe(403);
    expect(bodyOf(r).error.code).toBe('forbidden');
  });

  it('q shorter than 2 or longer than 120 → 400 invalid_request', async () => {
    for (const q of ['a', 'x'.repeat(121)]) {
      const r = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp, query: { q } });
      expect(r.statusCode).toBe(400);
      expect(bodyOf(r).error.code).toBe('invalid_request');
    }
    const missing = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp });
    expect(missing.statusCode).toBe(400);
  });

  it('over the daily limit → 429 search_limit and Google is not called', async () => {
    app.usage.tryConsumeSearch.mockResolvedValue(false);
    const r = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp, query: { q: 'plumber' } });
    expect(r.statusCode).toBe(429);
    expect(bodyOf(r).error.code).toBe('search_limit');
    expect(app.places.searchText).not.toHaveBeenCalled();
  });

  it('when the global daily cap is already reached → 503 and Google is not called', async () => {
    app.usage.getGlobalCount.mockResolvedValue(1000);
    const r = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp, query: { q: 'plumber' } });
    expect(r.statusCode).toBe(503);
    expect(bodyOf(r).error.code).toBe('upstream_unavailable');
    expect(app.places.searchText).not.toHaveBeenCalled();
  });

  it('Google outage → 502 upstream_unavailable', async () => {
    app.places.searchText.mockRejectedValue(new GoogleUnavailableError('HTTP 503'));
    const r = await call(app.handler, 'GET', '/v1/places/search', { auth: profileApp, query: { q: 'plumber' } });
    expect(r.statusCode).toBe(502);
    expect(bodyOf(r).error.code).toBe('upstream_unavailable');
  });
});

describe('POST /v1/businesses', () => {
  it('creates on the free plan by default → 201', async () => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: profileApp, body: { placeId: PLACE, externalId: 'page-1' } });
    expect(r.statusCode).toBe(201);
    expect(bodyOf(r)).toMatchObject({ businessId: 'biz_1', plan: 'free', consumerId: 'profile', placeId: PLACE });
  });

  it('wrong scope → 403 forbidden', async () => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: billing, body: { placeId: PLACE, externalId: 'x' } });
    expect(r.statusCode).toBe(403);
    expect(bodyOf(r).error.code).toBe('forbidden');
  });

  it('the profile-app key posting plan:pro → 403 plan_forbidden and nothing is created', async () => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: profileApp, body: { placeId: PLACE, externalId: 'x', plan: 'pro' } });
    expect(r.statusCode).toBe(403);
    expect(bodyOf(r).error.code).toBe('plan_forbidden');
    expect(app.businesses.createBusiness).not.toHaveBeenCalled();
  });

  it('a billing key may create on a paid plan', async () => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: { consumerId: 'billing', scopes: 'businesses:create businesses:billing' }, body: { placeId: PLACE, externalId: 'x', plan: 'pro' } });
    expect(r.statusCode).toBe(201);
    expect(bodyOf(r).plan).toBe('pro');
  });

  it.each([
    ['short placeId', { placeId: 'short', externalId: 'x' }],
    ['bad chars in placeId', { placeId: 'ChIJ abcdef!!!', externalId: 'x' }],
    ['empty externalId', { placeId: PLACE, externalId: '' }],
    ['externalId too long', { placeId: PLACE, externalId: 'e'.repeat(129) }],
    ['unknown plan', { placeId: PLACE, externalId: 'x', plan: 'gold' }],
    ['unknown field', { placeId: PLACE, externalId: 'x', extra: 1 }],
  ])('%s → 400 invalid_request', async (_n, body) => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: profileApp, body });
    expect(r.statusCode).toBe(400);
    expect(bodyOf(r).error.code).toBe('invalid_request');
  });

  it('malformed JSON → 400 invalid_request', async () => {
    const r = await call(app.handler, 'POST', '/v1/businesses', { auth: profileApp, rawBody: '{nope' });
    expect(r.statusCode).toBe(400);
    expect(bodyOf(r).error.code).toBe('invalid_request');
  });

  it('a retried POST returns 200 with the existing business, and a billed plan is not reset (Review Focus 4)', async () => {
    const first = await seed(profileApp);
    expect(first.plan).toBe('free');
    const patch = await call(app.handler, 'PATCH', `/v1/businesses/${first.businessId}`, { auth: billing, body: { plan: 'pro' } });
    expect(patch.statusCode).toBe(200);

    const retry = await call(app.handler, 'POST', '/v1/businesses', { auth: profileApp, body: { placeId: PLACE, externalId: 'page-1' } });
    expect(retry.statusCode).toBe(200);
    expect(bodyOf(retry)).toMatchObject({ businessId: first.businessId, plan: 'pro' });
  });
});

describe('GET /v1/businesses?externalId=', () => {
  it('finds within the caller’s own consumer', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', '/v1/businesses', { auth: profileApp, query: { externalId: 'page-1' } });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r).businessId).toBe(b.businessId);
  });

  it('is not visible to another consumer → 404', async () => {
    await seed();
    const other = { consumerId: 'other', scopes: 'businesses:read' };
    const r = await call(app.handler, 'GET', '/v1/businesses', { auth: other, query: { externalId: 'page-1' } });
    expect(r.statusCode).toBe(404);
  });

  it('the billing key can look up another consumer’s business with consumerId', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', '/v1/businesses', { auth: billing, query: { externalId: 'page-1', consumerId: 'profile' } });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r).businessId).toBe(b.businessId);
  });

  it('a plain consumer cannot use consumerId to reach another tenant → 404', async () => {
    await seed();
    const other = { consumerId: 'other', scopes: 'businesses:read' };
    const r = await call(app.handler, 'GET', '/v1/businesses', { auth: other, query: { externalId: 'page-1', consumerId: 'profile' } });
    expect(r.statusCode).toBe(404);
  });

  it('missing externalId → 400; wrong scope → 403', async () => {
    expect((await call(app.handler, 'GET', '/v1/businesses', { auth: profileApp })).statusCode).toBe(400);
    expect((await call(app.handler, 'GET', '/v1/businesses', { auth: { consumerId: 'c', scopes: 'places:search' }, query: { externalId: 'x' } })).statusCode).toBe(403);
  });
});

describe('GET /v1/businesses/{id}', () => {
  it('returns the business with usage for the current month', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', `/v1/businesses/${b.businessId}`, { auth: profileApp });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r)).toMatchObject({
      businessId: b.businessId,
      usage: { month: expect.stringMatching(/^\d{4}-\d{2}$/), placesCalls: 7, limit: 200 },
    });
  });

  it('another consumer’s business → 404, not 403', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', `/v1/businesses/${b.businessId}`, { auth: { consumerId: 'other', scopes: 'businesses:read' } });
    expect(r.statusCode).toBe(404);
  });

  it('admin and billing may read across consumers; unknown id → 404; wrong scope → 403', async () => {
    const b = await seed();
    expect((await call(app.handler, 'GET', `/v1/businesses/${b.businessId}`, { auth: admin })).statusCode).toBe(200);
    expect((await call(app.handler, 'GET', `/v1/businesses/${b.businessId}`, { auth: billing })).statusCode).toBe(200);
    expect((await call(app.handler, 'GET', '/v1/businesses/biz_none', { auth: admin })).statusCode).toBe(404);
    expect((await call(app.handler, 'GET', `/v1/businesses/${b.businessId}`, { auth: { consumerId: 'profile', scopes: 'places:search' } })).statusCode).toBe(403);
  });
});

describe('PATCH /v1/businesses/{id}', () => {
  it('billing may change plan and status', async () => {
    const b = await seed();
    const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: billing, body: { plan: 'growth', status: 'suspended' } });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r)).toMatchObject({ plan: 'growth', status: 'suspended' });
  });

  it('the profile app cannot change plan or status → 403 forbidden', async () => {
    const b = await seed();
    for (const body of [{ plan: 'pro' }, { status: 'suspended' }]) {
      const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: profileApp, body });
      expect(r.statusCode).toBe(403);
      expect(bodyOf(r).error.code).toBe('forbidden');
    }
    expect(app.businesses.updateBusiness).not.toHaveBeenCalled();
  });

  it('a billing+create key may change only plan and status on ANOTHER consumer’s business', async () => {
    const b = await seed();
    const both = { consumerId: 'billing', scopes: 'businesses:billing businesses:create' };
    for (const body of [{ placeId: 'ChIJanotherPlace1' }, { allowedOrigins: ['https://evil.example'] }, { plan: 'pro', placeId: 'ChIJanotherPlace1' }]) {
      const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: both, body });
      expect(r.statusCode).toBe(403);
    }
    expect(app.businesses.updateBusiness).not.toHaveBeenCalled();
    const ok = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: both, body: { plan: 'pro' } });
    expect(ok.statusCode).toBe(200);
  });

  it('billing cannot change placeId or allowedOrigins (needs businesses:create)', async () => {
    const b = await seed();
    const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: billing, body: { placeId: 'ChIJanotherPlace1' } });
    expect(r.statusCode).toBe(403);
  });

  it('the owner can change placeId and allowedOrigins, and a new placeId clears needs_relink', async () => {
    const b = await seed();
    app.store.set(b.businessId, { ...b, status: 'needs_relink' });
    const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, {
      auth: profileApp,
      body: { placeId: 'ChIJanotherPlace1', allowedOrigins: ['https://example.com'] },
    });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r)).toMatchObject({ placeId: 'ChIJanotherPlace1', allowedOrigins: ['https://example.com'], status: 'active' });
  });

  it.each([
    ['empty body', {}],
    ['http origin', { allowedOrigins: ['http://example.com'] }],
    ['origin with a path', { allowedOrigins: ['https://example.com/path'] }],
    ['more than 10 origins', { allowedOrigins: Array.from({ length: 11 }, (_, i) => `https://a${i}.example.com`) }],
    ['bad status', { status: 'deleted' }],
  ])('%s → 400 invalid_request', async (_n, body) => {
    const b = await seed();
    const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: admin, body });
    expect(r.statusCode).toBe(400);
    expect(bodyOf(r).error.code).toBe('invalid_request');
  });

  it('another consumer without billing → 404', async () => {
    const b = await seed();
    const r = await call(app.handler, 'PATCH', `/v1/businesses/${b.businessId}`, { auth: { consumerId: 'other', scopes: 'businesses:create' }, body: { placeId: 'ChIJanotherPlace1' } });
    expect(r.statusCode).toBe(404);
  });
});

describe('DELETE /v1/businesses/{id}', () => {
  it('admin only → 204; others 403', async () => {
    const b = await seed();
    expect((await call(app.handler, 'DELETE', `/v1/businesses/${b.businessId}`, { auth: profileApp })).statusCode).toBe(403);
    const r = await call(app.handler, 'DELETE', `/v1/businesses/${b.businessId}`, { auth: admin });
    expect(r.statusCode).toBe(204);
    expect(app.businesses.deleteBusiness).toHaveBeenCalledWith(b.businessId);
  });
});

describe('POST /v1/businesses/{id}/rotate-public-key', () => {
  it('returns the new key for the owner; 404 for another consumer; 403 without scope', async () => {
    const b = await seed();
    const ok = await call(app.handler, 'POST', `/v1/businesses/${b.businessId}/rotate-public-key`, { auth: profileApp });
    expect(ok.statusCode).toBe(200);
    expect(bodyOf(ok)).toEqual({ publicKey: 'pk_rotated' });
    const other = await call(app.handler, 'POST', `/v1/businesses/${b.businessId}/rotate-public-key`, { auth: { consumerId: 'other', scopes: 'businesses:create' } });
    expect(other.statusCode).toBe(404);
    const noScope = await call(app.handler, 'POST', `/v1/businesses/${b.businessId}/rotate-public-key`, { auth: billing });
    expect(noScope.statusCode).toBe(403);
  });
});

describe('GET /v1/businesses/{id}/reviews', () => {
  it('returns the reviews service result for the owner', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', `/v1/businesses/${b.businessId}/reviews`, { auth: profileApp });
    expect(r.statusCode).toBe(200);
    expect(bodyOf(r)).toMatchObject({ status: 'suspended', source: 'places', reviews: [] });
    expect(app.getReviews).toHaveBeenCalledWith(expect.objectContaining({ businessId: b.businessId }));
    expect(r.headers?.['Cache-Control']).toBe('no-store');
  });

  it('another consumer → 404 and no Google call', async () => {
    const b = await seed();
    const r = await call(app.handler, 'GET', `/v1/businesses/${b.businessId}/reviews`, { auth: { consumerId: 'other', scopes: 'businesses:read' } });
    expect(r.statusCode).toBe(404);
    expect(app.getReviews).not.toHaveBeenCalled();
  });
});
