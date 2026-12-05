import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyResponse, placesToNormalized } from '../../src/domain/normalize.js';
import type { Business } from '../../src/domain/types.js';
import { createPublicHandler, type PublicDeps } from '../../src/handlers/publicApi.js';

const SECRET = 'origin-secret-value';
const PK = 'pk_abcdefghijklmnopqrstuvwx';

const biz: Business = {
  businessId: 'biz_1',
  publicKey: PK,
  consumerId: 'c1',
  externalId: 'e1',
  placeId: 'ChIJabcdefghij1',
  plan: 'free',
  status: 'active',
  sourcePreference: 'auto',
  createdAt: 't',
  updatedAt: 't',
};

function ev(
  path: string,
  headers: Record<string, string> = { 'x-origin-verify': SECRET },
  method = 'GET',
): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: '',
    headers,
    isBase64Encoded: false,
    requestContext: { http: { method, path, sourceIp: '1.1.1.1' } },
  } as unknown as APIGatewayProxyEventV2;
}

function makeApp(business: Business | null = biz) {
  const getByPublicKey = vi.fn(async () => business);
  const getReviews = vi.fn(async (b: Business) =>
    placesToNormalized({ id: b.placeId, displayName: { text: 'N' }, googleMapsUri: 'https://m' }, b.placeId, new Date()),
  );
  const getOriginSecret = vi.fn(async () => SECRET);
  const logRequest = vi.fn();
  const deps: PublicDeps = { getByPublicKey, getReviews, getOriginSecret, logRequest };
  return { handler: createPublicHandler(deps), getByPublicKey, getReviews, getOriginSecret, logRequest };
}

type Res = { statusCode: number; body?: string; headers?: Record<string, string> };
const run = async (h: ReturnType<typeof makeApp>['handler'], e: APIGatewayProxyEventV2) => (await h(e)) as Res;
const body = (r: Res) => JSON.parse(r.body ?? 'null');

let app: ReturnType<typeof makeApp>;
beforeEach(() => {
  app = makeApp();
});

describe('origin-verify secret (Review Focus 5)', () => {
  it.each([
    ['missing header', {}],
    ['wrong secret', { 'x-origin-verify': 'nope' }],
    ['wrong secret of a different length', { 'x-origin-verify': 'x'.repeat(200) }],
    ['empty secret', { 'x-origin-verify': '' }],
  ])('%s → 403 forbidden with no lookup, no reviews call', async (_n, headers) => {
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`, headers));
    expect(r.statusCode).toBe(403);
    expect(body(r).error.code).toBe('forbidden');
    expect(app.getByPublicKey).not.toHaveBeenCalled();
    expect(app.getReviews).not.toHaveBeenCalled();
  });

  it('the review-link route is guarded too', async () => {
    const r = await run(app.handler, ev(`/v1/public/${PK}/review-link`, {}));
    expect(r.statusCode).toBe(403);
  });

  it('fails closed with 500 when the secret cannot be read', async () => {
    app.getOriginSecret.mockRejectedValue(new Error('no access'));
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(500);
    expect(app.getReviews).not.toHaveBeenCalled();
  });
});

describe('allowedOrigins (Review Focus 5)', () => {
  const restricted = { ...biz, allowedOrigins: ['https://shop.example.com'] };

  it('a disallowed Origin → 403 origin_not_allowed, no reviews call', async () => {
    app = makeApp(restricted);
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`, { 'x-origin-verify': SECRET, origin: 'https://evil.example' }));
    expect(r.statusCode).toBe(403);
    expect(body(r).error.code).toBe('origin_not_allowed');
    expect(app.getReviews).not.toHaveBeenCalled();
  });

  it('a missing Origin when allowedOrigins is set → 403 origin_not_allowed', async () => {
    app = makeApp(restricted);
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(403);
    expect(body(r).error.code).toBe('origin_not_allowed');
  });

  it('an allowed Origin → 200, echoed in Access-Control-Allow-Origin with Vary: Origin', async () => {
    app = makeApp(restricted);
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`, { 'x-origin-verify': SECRET, origin: 'https://shop.example.com' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers).toMatchObject({ 'Access-Control-Allow-Origin': 'https://shop.example.com', Vary: 'Origin' });
  });

  it('no allowedOrigins → any Origin allowed with ACAO *', async () => {
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`, { 'x-origin-verify': SECRET, origin: 'https://anything.example' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers?.['Access-Control-Allow-Origin']).toBe('*');
  });

  it('an empty allowedOrigins list means unrestricted', async () => {
    app = makeApp({ ...biz, allowedOrigins: [] });
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(200);
  });
});

describe('GET /v1/public/{publicKey}/reviews', () => {
  it('unknown key → 404 not_found', async () => {
    app = makeApp(null);
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(404);
    expect(body(r).error.code).toBe('not_found');
    expect(app.getReviews).not.toHaveBeenCalled();
  });

  it('a malformed key → 404 without a database lookup', async () => {
    const r = await run(app.handler, ev('/v1/public/not-a-key/reviews'));
    expect(r.statusCode).toBe(404);
    expect(app.getByPublicKey).not.toHaveBeenCalled();
  });

  it('a suspended business → 200 with status suspended', async () => {
    app.getReviews.mockImplementation(async (b) => emptyResponse('suspended', b.placeId, new Date()));
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(200);
    expect(body(r)).toMatchObject({ status: 'suspended', reviews: [], reviewLink: expect.stringContaining(biz.placeId) });
  });

  it('non-ok reviews are not cached, so the widget recovers on the next view', async () => {
    app.getReviews.mockImplementation(async (b) => emptyResponse('quota_exceeded', b.placeId, new Date()));
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.headers).toMatchObject({ 'Cache-Control': 'no-store' });
  });

  it("ok reviews may be kept 5 minutes by the visitor's browser only (private), never by CloudFront", async () => {
    const r = await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(r.statusCode).toBe(200);
    expect(body(r).status).toBe('ok');
    expect(r.headers).toMatchObject({ 'Cache-Control': 'private, max-age=300', 'Content-Type': 'application/json' });
    expect(app.getReviews).toHaveBeenCalledWith(expect.objectContaining({ businessId: 'biz_1' }));
  });

  it('unknown route → 404; wrong method → 404', async () => {
    expect((await run(app.handler, ev(`/v1/public/${PK}/other`))).statusCode).toBe(404);
    expect((await run(app.handler, ev(`/v1/public/${PK}/reviews`, { 'x-origin-verify': SECRET }, 'POST'))).statusCode).toBe(404);
  });
});

describe('request logging', () => {
  it('logs business id, route and result status, never review content', async () => {
    app.getReviews.mockImplementation(async (b) => emptyResponse('quota_exceeded', b.placeId, new Date()));
    await run(app.handler, ev(`/v1/public/${PK}/reviews`));
    expect(app.logRequest).toHaveBeenCalledWith({ businessId: 'biz_1', route: 'reviews', httpStatus: 200, reviewStatus: 'quota_exceeded' });
    for (const call of app.logRequest.mock.calls) expect(JSON.stringify(call)).not.toMatch(/author|text/);
  });

  it('logs rejected requests without a business id', async () => {
    await run(app.handler, ev(`/v1/public/${PK}/reviews`, {}));
    expect(app.logRequest).toHaveBeenCalledWith(expect.objectContaining({ httpStatus: 403, businessId: undefined }));
  });
});

describe('GET /v1/public/{publicKey}/review-link', () => {
  it('returns the write-review URL without calling the reviews service', async () => {
    const r = await run(app.handler, ev(`/v1/public/${PK}/review-link`));
    expect(r.statusCode).toBe(200);
    expect(body(r)).toEqual({ url: `https://search.google.com/local/writereview?placeid=${biz.placeId}` });
    expect(app.getReviews).not.toHaveBeenCalled();
  });

  it('unknown key → 404', async () => {
    app = makeApp(null);
    expect((await run(app.handler, ev(`/v1/public/${PK}/review-link`))).statusCode).toBe(404);
  });
});
