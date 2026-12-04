import { describe, expect, it, vi } from 'vitest';
import { hashKey } from '../../src/domain/ids.js';
import { createConsumer, parseScopes } from '../../scripts/create-consumer.js';

describe('create-consumer', () => {
  it('stores only the hash of the key it returns', async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const { apiKey, consumerId } = await createConsumer({ name: 'admin', scopes: ['admin'] }, put);
    expect(apiKey).toMatch(/^sk_[A-Za-z0-9]{32}$/);
    const stored = put.mock.calls[0]![0];
    expect(stored).toMatchObject({ consumerId, name: 'admin', keyHash: hashKey(apiKey), scopes: ['admin'] });
    expect(JSON.stringify(stored)).not.toContain(apiKey);
  });

  it('parses comma or space separated scopes and rejects unknown ones', () => {
    expect(parseScopes('businesses:read, places:search')).toEqual(['businesses:read', 'places:search']);
    expect(() => parseScopes('root')).toThrow(/root/);
    expect(() => parseScopes('')).toThrow();
  });
});
