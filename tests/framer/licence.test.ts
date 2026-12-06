import { describe, expect, it, vi } from 'vitest';
import {
  LICENCE_CACHE_MS,
  POLAR_VALIDATE_URL,
  makeLicenceChecker,
  validateLicence,
} from '../../framer/src/core/licence.js';

const ORG = '11111111-2222-3333-4444-555555555555';
const DAY = 24 * 60 * 60 * 1000;

function reply(status: number, body: unknown = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('validateLicence', () => {
  it("posts the key and organisation ID to Polar's public validate endpoint", async () => {
    const fetchImpl = reply(200, { status: 'granted', expires_at: null });
    await validateLicence('RSPRO-ABC', ORG, fetchImpl, 0);
    expect(POLAR_VALIDATE_URL).toBe('https://api.polar.sh/v1/customer-portal/license-keys/validate');
    expect(fetchImpl).toHaveBeenCalledWith(POLAR_VALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'RSPRO-ABC', organization_id: ORG }),
    });
  });

  it('a granted key with no expiry is valid', async () => {
    expect(await validateLicence('K', ORG, reply(200, { status: 'granted', expires_at: null }), 0)).toBe('valid');
  });

  it('a granted key past its expiry is invalid', async () => {
    const body = { status: 'granted', expires_at: '2026-01-01T00:00:00Z' };
    expect(await validateLicence('K', ORG, reply(200, body), Date.parse('2026-06-01'))).toBe('invalid');
  });

  it('not found (unknown, revoked, refunded or disabled) and malformed keys are invalid', async () => {
    expect(await validateLicence('K', ORG, reply(404), 0)).toBe('invalid');
    expect(await validateLicence('K', ORG, reply(422), 0)).toBe('invalid');
  });

  it('server errors and network failures are unknown, so the check fails open', async () => {
    expect(await validateLicence('K', ORG, reply(500), 0)).toBe('unknown');
    expect(await validateLicence('K', ORG, reply(429), 0)).toBe('unknown');
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await validateLicence('K', ORG, offline, 0)).toBe('unknown');
  });
});

describe('makeLicenceChecker', () => {
  it('returns no checker until the Polar organisation ID is set', () => {
    expect(makeLicenceChecker('', { fetchImpl: reply(200) })).toBeUndefined();
  });

  it('an empty key is invalid without asking Polar', async () => {
    const fetchImpl = reply(200, { status: 'granted', expires_at: null });
    const check = makeLicenceChecker(ORG, {
      fetchImpl,
      storage: memoryStorage(),
      now: () => 0,
    })!;
    expect(await check('  ')).toBe('invalid');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('caches a valid result for a day in the visitor’s browser, then asks again', async () => {
    let t = 1_000;
    const fetchImpl = reply(200, { status: 'granted', expires_at: null });
    const check = makeLicenceChecker(ORG, {
      fetchImpl,
      storage: memoryStorage(),
      now: () => t,
    })!;
    expect(LICENCE_CACHE_MS).toBe(DAY);
    expect(await check('K')).toBe('valid');
    t += DAY - 1;
    expect(await check('K')).toBe('valid');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    t += 2;
    await check('K');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('caches an invalid result too, but never an unknown one', async () => {
    const storage = memoryStorage();
    const invalid = reply(404);
    const checkInvalid = makeLicenceChecker(ORG, {
      fetchImpl: invalid,
      storage,
      now: () => 0,
    })!;
    await checkInvalid('BAD');
    await checkInvalid('BAD');
    expect(invalid).toHaveBeenCalledTimes(1);

    const down = reply(503);
    const checkDown = makeLicenceChecker(ORG, {
      fetchImpl: down,
      storage,
      now: () => 0,
    })!;
    expect(await checkDown('K2')).toBe('unknown');
    await checkDown('K2');
    expect(down).toHaveBeenCalledTimes(2);
  });

  it('keeps working when browser storage is blocked', async () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const check = makeLicenceChecker(ORG, {
      fetchImpl: reply(200, { status: 'granted', expires_at: null }),
      storage: blocked,
      now: () => 0,
    })!;
    expect(await check('K')).toBe('valid');
  });

  it('ignores a corrupted cache entry', async () => {
    const storage = memoryStorage();
    storage.setItem('rs-licence:K', '{not json');
    const fetchImpl = reply(200, { status: 'granted', expires_at: null });
    const check = makeLicenceChecker(ORG, {
      fetchImpl,
      storage,
      now: () => 0,
    })!;
    expect(await check('K')).toBe('valid');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
