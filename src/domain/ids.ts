import { createHash, randomBytes } from 'node:crypto';
import { ulid } from 'ulid';

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// Rejection sampling avoids modulo bias (62 does not divide 256).
function base62(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 248 && out.length < length) out += BASE62[byte % 62];
    }
  }
  return out;
}

export const newBusinessId = (): string => `biz_${ulid()}`;
export const newPublicKey = (): string => `pk_${base62(24)}`;
export const newApiKey = (): string => `sk_${base62(32)}`;
export const hashKey = (key: string): string => createHash('sha256').update(key).digest('hex');
