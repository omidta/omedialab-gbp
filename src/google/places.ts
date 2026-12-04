import type { PlacesDetails } from '../domain/normalize.js';
import { getAuthHeaders, type GoogleAuthConfig } from './token.js';

export type PlaceCandidate = { placeId: string; name: string; address: string };

export class PlaceNotFoundError extends Error {
  constructor() {
    super('Place not found');
    this.name = 'PlaceNotFoundError';
  }
}

export class GoogleUnavailableError extends Error {
  constructor(detail: string) {
    super(`Google Places unavailable: ${detail}`);
    this.name = 'GoogleUnavailableError';
  }
}

const BASE = 'https://places.googleapis.com/v1';
const DETAILS_MASK = 'id,displayName,rating,userRatingCount,reviews,googleMapsUri';
const SEARCH_MASK = 'places.id,places.displayName,places.formattedAddress';
const ATTEMPT_TIMEOUT_MS = 3000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const jitter = () => 100 + Math.random() * 400;
const retryable = (status: number) => status === 429 || status >= 500;

export class PlacesClient {
  constructor(
    private readonly auth: GoogleAuthConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  /**
   * One retry on 429, 5xx or a network error. Returns the Response for success and 404.
   * Error messages carry only status codes, never response bodies (Places content must not be logged).
   */
  private async send(url: string, init: RequestInit): Promise<Response> {
    let authHeaders: Record<string, string>;
    try {
      authHeaders = await getAuthHeaders(this.auth);
    } catch {
      // Token exchange or secret read failed: Google is effectively unavailable to us.
      throw new GoogleUnavailableError('authentication failed');
    }
    const headers = { ...init.headers, ...authHeaders };
    let lastDetail = 'unknown';
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await sleep(jitter());
      try {
        const res = await this.fetchFn(url, {
          ...init,
          headers,
          signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        });
        if (res.ok || res.status === 404) return res;
        lastDetail = `HTTP ${res.status}`;
        if (!retryable(res.status)) break;
      } catch {
        lastDetail = 'network error or timeout';
      }
    }
    throw new GoogleUnavailableError(lastDetail);
  }

  async getDetails(placeId: string): Promise<PlacesDetails> {
    const res = await this.send(`${BASE}/places/${encodeURIComponent(placeId)}`, {
      method: 'GET',
      headers: { 'X-Goog-FieldMask': DETAILS_MASK },
    });
    if (res.status === 404) throw new PlaceNotFoundError();
    return (await res.json()) as PlacesDetails;
  }

  async searchText(query: string, near?: string): Promise<PlaceCandidate[]> {
    const res = await this.send(`${BASE}/places:searchText`, {
      method: 'POST',
      headers: { 'X-Goog-FieldMask': SEARCH_MASK, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        textQuery: near ? `${query} near ${near}` : query,
        regionCode: 'NZ',
      }),
    });
    if (res.status === 404) throw new GoogleUnavailableError('HTTP 404');
    const body = (await res.json()) as {
      places?: Array<{ id: string; displayName?: { text?: string }; formattedAddress?: string }>;
    };
    return (body.places ?? []).map((p) => ({
      placeId: p.id,
      name: p.displayName?.text ?? '',
      address: p.formattedAddress ?? '',
    }));
  }
}
