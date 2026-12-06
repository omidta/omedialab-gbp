// Checks a Review Spotlight Pro licence key against Polar, from the visitor's browser.
// Polar's validate endpoint needs no token ("can be safely used on a public client").
// It confirms a key is genuine and not revoked, refunded, disabled or expired.
// It does not limit a key to one site; the licence terms do that.
// Any failure to reach Polar returns 'unknown', and callers treat that as licensed (fail open).

/** O’Media Lab's Polar organisation ID. Empty means no licence check runs. [NEED: from Polar Settings → General] */
export const POLAR_ORGANIZATION_ID = '';

export const POLAR_VALIDATE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys/validate';
export const LICENCE_CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_PREFIX = 'rs-licence:';

export type LicenceResult = 'valid' | 'invalid' | 'unknown';
export type LicenceChecker = (key: string) => Promise<LicenceResult>;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export async function validateLicence(
  key: string,
  organizationId: string,
  fetchImpl: Fetch,
  now: number,
): Promise<LicenceResult> {
  try {
    const res = await fetchImpl(POLAR_VALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, organization_id: organizationId }),
    });
    if (res.status === 404 || res.status === 422) return 'invalid';
    if (!res.ok) return 'unknown';
    const body = (await res.json()) as {
      status?: string;
      expires_at?: string | null;
    };
    if (body.status !== 'granted') return 'invalid';
    if (body.expires_at && Date.parse(body.expires_at) <= now) return 'invalid';
    return 'valid';
  } catch {
    return 'unknown';
  }
}

function readCache(storage: Storage | undefined, key: string, now: number): LicenceResult | null {
  try {
    const raw = storage?.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { result?: unknown; at?: unknown };
    const fresh = typeof entry.at === 'number' && now - entry.at < LICENCE_CACHE_MS;
    return fresh && (entry.result === 'valid' || entry.result === 'invalid') ? entry.result : null;
  } catch {
    return null;
  }
}

function writeCache(storage: Storage | undefined, key: string, result: LicenceResult, now: number): void {
  if (result === 'unknown') return;
  try {
    storage?.setItem(CACHE_PREFIX + key, JSON.stringify({ result, at: now }));
  } catch {
    // Storage blocked or full: the next page view asks Polar again.
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** A cached checker, or undefined while no Polar organisation ID is set (no check runs). */
export function makeLicenceChecker(
  organizationId: string,
  deps: { fetchImpl?: Fetch; storage?: Storage; now?: () => number } = {},
): LicenceChecker | undefined {
  if (!organizationId) return undefined;
  const fetchImpl = deps.fetchImpl ?? ((url, init) => fetch(url, init));
  const now = deps.now ?? Date.now;
  return async (rawKey) => {
    const key = rawKey.trim();
    if (!key) return 'invalid';
    const storage = deps.storage ?? browserStorage();
    const cached = readCache(storage, key, now());
    if (cached) return cached;
    const result = await validateLicence(key, organizationId, fetchImpl, now());
    writeCache(storage, key, result, now());
    return result;
  };
}

export const checkLicence = makeLicenceChecker(POLAR_ORGANIZATION_ID);
