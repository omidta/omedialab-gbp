import { describe, expect, it, vi } from 'vitest';
import { googleAuthFromEnv } from '../src/runtime.js';

describe('googleAuthFromEnv', () => {
  it('apiKey mode reads the key from the secret named by PLACES_API_KEY_SECRET_ARN', async () => {
    const secret = vi.fn().mockResolvedValue('key-from-secret');
    const cfg = await googleAuthFromEnv(
      { GOOGLE_AUTH_MODE: 'apiKey', PLACES_API_KEY_SECRET_ARN: 'arn:secret' },
      secret,
    );
    expect(cfg.mode).toBe('apiKey');
    // The key is resolved per use (Powertools caches it for 5 minutes), never frozen at cold start.
    expect(secret).not.toHaveBeenCalled();
    const key = (cfg as { apiKey: () => Promise<string> }).apiKey;
    expect(await key()).toBe('key-from-secret');
    await key();
    expect(secret).toHaveBeenCalledTimes(2);
    expect(secret).toHaveBeenCalledWith('arn:secret');
  });

  it('wif mode parses the credential config and needs a quota project', async () => {
    const cfg = await googleAuthFromEnv(
      {
        GOOGLE_AUTH_MODE: 'wif',
        WIF_CREDENTIAL_CONFIG: '{"type":"external_account"}',
        GCP_QUOTA_PROJECT: 'proj',
      },
      vi.fn(),
    );
    expect(cfg).toEqual({
      mode: 'wif',
      credentialConfig: { type: 'external_account' },
      quotaProject: 'proj',
    });
    await expect(
      googleAuthFromEnv({ GOOGLE_AUTH_MODE: 'wif', WIF_CREDENTIAL_CONFIG: '{}' }, vi.fn()),
    ).rejects.toThrow(/GCP_QUOTA_PROJECT/);
  });

  it('rejects an unknown or missing mode', async () => {
    await expect(googleAuthFromEnv({}, vi.fn())).rejects.toThrow(/GOOGLE_AUTH_MODE/);
  });
});
