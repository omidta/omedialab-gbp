import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getAccessToken = vi.fn();
const fromJSON = vi.fn();

vi.mock('google-auth-library', () => ({
  ExternalAccountClient: { fromJSON: (...args: unknown[]) => fromJSON(...args) },
}));

const { getAuthHeaders } = await import('../../src/google/token.js');

const T0 = new Date('2026-12-03T00:00:00Z').getTime();
const hour = 60 * 60 * 1000;

function wifConfig() {
  return { mode: 'wif' as const, credentialConfig: { type: 'external_account' }, quotaProject: 'proj-1' };
}

describe('getAuthHeaders', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    getAccessToken.mockReset();
    fromJSON.mockReset();
    let n = 0;
    getAccessToken.mockImplementation(async () => ({ token: `tok-${++n}` }));
    fromJSON.mockReturnValue({
      getAccessToken,
      get credentials() {
        return { expiry_date: Date.now() + hour };
      },
    });
  });
  afterEach(() => vi.useRealTimers());

  it('apiKey mode returns the key header only', async () => {
    expect(await getAuthHeaders({ mode: 'apiKey', apiKey: 'k123' })).toEqual({
      'X-Goog-Api-Key': 'k123',
    });
    expect(fromJSON).not.toHaveBeenCalled();
  });

  it('apiKey mode resolves a lazy key on every call so a rotated secret is picked up', async () => {
    const lazy = vi.fn().mockResolvedValueOnce('old-key').mockResolvedValueOnce('new-key');
    const cfg = { mode: 'apiKey' as const, apiKey: lazy };
    expect(await getAuthHeaders(cfg)).toEqual({ 'X-Goog-Api-Key': 'old-key' });
    expect(await getAuthHeaders(cfg)).toEqual({ 'X-Goog-Api-Key': 'new-key' });
  });

  it('wif mode returns a bearer token and the quota project', async () => {
    const cfg = wifConfig();
    expect(await getAuthHeaders(cfg)).toEqual({
      Authorization: 'Bearer tok-1',
      'X-Goog-User-Project': 'proj-1',
    });
    expect(fromJSON).toHaveBeenCalledWith(
      cfg.credentialConfig,
    );
  });

  it('fetches the token once for two calls within its lifetime', async () => {
    const cfg = wifConfig();
    await getAuthHeaders(cfg);
    vi.setSystemTime(T0 + 54 * 60 * 1000);
    const second = await getAuthHeaders(cfg);
    expect(getAccessToken).toHaveBeenCalledTimes(1);
    expect(second.Authorization).toBe('Bearer tok-1');
  });

  it('refetches once within 5 minutes of expiry', async () => {
    const cfg = wifConfig();
    await getAuthHeaders(cfg);
    vi.setSystemTime(T0 + 56 * 60 * 1000);
    const second = await getAuthHeaders(cfg);
    expect(getAccessToken).toHaveBeenCalledTimes(2);
    expect(second.Authorization).toBe('Bearer tok-2');
  });

  it('throws when the credential config yields no client', async () => {
    fromJSON.mockReturnValue(null);
    await expect(getAuthHeaders(wifConfig())).rejects.toThrow(/credential/i);
  });
});
