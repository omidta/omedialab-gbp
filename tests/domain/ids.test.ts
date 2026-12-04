import { describe, expect, it } from 'vitest';
import { hashKey, newApiKey, newBusinessId, newPublicKey } from '../../src/domain/ids.js';

describe('ids', () => {
  it('newPublicKey matches pk_ + 24 base62', () => {
    expect(newPublicKey()).toMatch(/^pk_[A-Za-z0-9]{24}$/);
  });

  it('newApiKey matches sk_ + 32 base62 and is unique', () => {
    const a = newApiKey();
    expect(a).toMatch(/^sk_[A-Za-z0-9]{32}$/);
    expect(newApiKey()).not.toBe(a);
  });

  it('newBusinessId is biz_ + ULID', () => {
    expect(newBusinessId()).toMatch(/^biz_[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('hashKey is SHA-256 hex', () => {
    expect(hashKey('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
