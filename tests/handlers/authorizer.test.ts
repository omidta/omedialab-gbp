import type { APIGatewayRequestAuthorizerEventV2 } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import { createAuthorizer } from '../../src/handlers/authorizer.js';
import { hashKey } from '../../src/domain/ids.js';

const ev = (headers: Record<string, string>) =>
  ({ type: 'REQUEST', headers }) as unknown as APIGatewayRequestAuthorizerEventV2;

describe('authorizer', () => {
  const getConsumerByKeyHash = vi.fn(async (hash: string) =>
    hash === hashKey('sk_good')
      ? { consumerId: 'c1', name: 'app', scopes: ['businesses:read', 'places:search'] as const, returnUrls: [] }
      : null,
  );
  const handler = createAuthorizer({ getConsumerByKeyHash: getConsumerByKeyHash as never });

  it('denies a missing key without a lookup', async () => {
    expect(await handler(ev({}))).toEqual({ isAuthorized: false });
    expect(getConsumerByKeyHash).not.toHaveBeenCalled();
  });

  it('denies an unknown key', async () => {
    expect(await handler(ev({ 'x-api-key': 'sk_bad' }))).toEqual({ isAuthorized: false });
  });

  it('allows a known key and passes consumerId and space-joined scopes in the context', async () => {
    expect(await handler(ev({ 'x-api-key': 'sk_good' }))).toEqual({
      isAuthorized: true,
      context: { consumerId: 'c1', scopes: 'businesses:read places:search' },
    });
  });

  it('looks up by the SHA-256 hash, never the plaintext', async () => {
    await handler(ev({ 'x-api-key': 'sk_good' }));
    expect(getConsumerByKeyHash).toHaveBeenLastCalledWith(hashKey('sk_good'));
  });
});
