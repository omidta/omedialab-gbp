import { describe, expect, it, vi } from 'vitest';
import { hashKey } from '../../src/domain/ids.js';
import { createConsumer, parseScopes, revokeKey } from '../../scripts/create-consumer.js';

describe('create-consumer', () => {
  it('stores only the hash of the key it returns', async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const { apiKey, consumerId } = await createConsumer({ name: 'admin', scopes: ['admin'] }, put);
    expect(apiKey).toMatch(/^sk_[A-Za-z0-9]{32}$/);
    const stored = put.mock.calls[0]![0];
    expect(stored).toMatchObject({ consumerId, name: 'admin', keyHash: hashKey(apiKey), scopes: ['admin'] });
    expect(JSON.stringify(stored)).not.toContain(apiKey);
  });

  it('keeps the consumerId when minting a replacement key, so businesses are not orphaned', async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const { consumerId } = await createConsumer({ name: 'profile', scopes: ['businesses:read'], consumerId: 'con_EXISTING' }, put);
    expect(consumerId).toBe('con_EXISTING');
    expect(put.mock.calls[0]![0]).toMatchObject({ consumerId: 'con_EXISTING' });
  });

  it('revokes a key by deleting its hash', async () => {
    const del = vi.fn().mockResolvedValue(undefined);
    await revokeKey('sk_leaked', del);
    expect(del).toHaveBeenCalledWith(hashKey('sk_leaked'));
  });

  it('parses comma or space separated scopes and rejects unknown ones', () => {
    expect(parseScopes('businesses:read, places:search')).toEqual(['businesses:read', 'places:search']);
    expect(() => parseScopes('root')).toThrow(/root/);
    expect(() => parseScopes('')).toThrow();
  });
});
