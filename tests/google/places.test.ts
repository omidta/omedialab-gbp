import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GoogleUnavailableError,
  PlaceNotFoundError,
  PlacesClient,
} from '../../src/google/places.js';

const auth = { mode: 'apiKey' as const, apiKey: 'key-abc' };
const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('PlacesClient.getDetails', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends the exact URL, method, field mask and auth headers', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(200, { id: 'ChIJ123' }));
    const res = await new PlacesClient(auth, fetchFn).getDetails('ChIJ123');
    expect(res).toEqual({ id: 'ChIJ123' });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places/ChIJ123');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({
      'X-Goog-FieldMask': 'id,displayName,rating,userRatingCount,reviews,googleMapsUri',
      'X-Goog-Api-Key': 'key-abc',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('retries once after a 429 with a 100-500ms jittered delay, then succeeds', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(json(429))
      .mockResolvedValueOnce(json(200, { id: 'ChIJ123' }));
    const p = new PlacesClient(auth, fetchFn).getDetails('ChIJ123');
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(99);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(401);
    await expect(p).resolves.toEqual({ id: 'ChIJ123' });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('throws GoogleUnavailableError after two 503s', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(503));
    const p = new PlacesClient(auth, fetchFn).getDetails('ChIJ123');
    const assertion = expect(p).rejects.toBeInstanceOf(GoogleUnavailableError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('throws PlaceNotFoundError on 404 without retrying', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(404, { error: { status: 'NOT_FOUND' } }));
    await expect(new PlacesClient(auth, fetchFn).getDetails('gone')).rejects.toBeInstanceOf(
      PlaceNotFoundError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('treats a network error as retryable then unavailable', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const p = new PlacesClient(auth, fetchFn).getDetails('ChIJ123');
    const assertion = expect(p).rejects.toBeInstanceOf(GoogleUnavailableError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('does not retry a non-retryable 403 and does not leak the body in the error', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(403, { error: { message: 'secret detail' } }));
    const err = await new PlacesClient(auth, fetchFn).getDetails('x').catch((e: Error) => e);
    expect(err).toBeInstanceOf(GoogleUnavailableError);
    expect((err as Error).message).not.toContain('secret detail');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('PlacesClient auth failures', () => {
  afterEach(() => vi.useRealTimers());

  it('a failing token or secret read becomes GoogleUnavailableError, not a raw error', async () => {
    const fetchFn = vi.fn();
    const client = new PlacesClient(
      { mode: 'apiKey', apiKey: async () => { throw new Error('token exchange failed'); } },
      fetchFn,
    );
    const err = await client.getDetails('ChIJ123').catch((e: Error) => e);
    expect(err).toBeInstanceOf(GoogleUnavailableError);
    expect((err as Error).message).not.toContain('token exchange failed');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('PlacesClient.searchText', () => {
  it('posts the query with the field mask and NZ region and maps candidates', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      json(200, {
        places: [
          { id: 'p1', displayName: { text: "O'Media Lab" }, formattedAddress: '1 Queen St, Auckland' },
          { id: 'p2', displayName: { text: 'Other' } },
        ],
      }),
    );
    const out = await new PlacesClient(auth, fetchFn).searchText("O'Media Lab", 'Auckland');
    expect(out).toEqual([
      { placeId: 'p1', name: "O'Media Lab", address: '1 Queen St, Auckland' },
      { placeId: 'p2', name: 'Other', address: '' },
    ]);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body)).toEqual({
      textQuery: "O'Media Lab near Auckland",
      regionCode: 'NZ',
    });
  });

  it('omits "near" when not given and returns [] for an empty result', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(200, {}));
    const out = await new PlacesClient(auth, fetchFn).searchText('plumber');
    expect(out).toEqual([]);
    expect(JSON.parse(fetchFn.mock.calls[0]![1].body).textQuery).toBe('plumber');
  });
});
