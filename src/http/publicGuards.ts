import { createHash, timingSafeEqual } from 'node:crypto';
import type { Business } from '../domain/types.js';

type Headers = Record<string, string | undefined>;

const digest = (v: string) => createHash('sha256').update(v).digest();

/**
 * True only when the request carried the CloudFront-injected secret. Both sides are hashed first
 * so the comparison is constant-time even when the lengths differ.
 */
export function verifyOriginSecret(headers: Headers, expected: string): boolean {
  const given = headers['x-origin-verify'];
  if (!given || !expected) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

export type OriginCheck =
  | { ok: true; allowOrigin: string; varyOrigin: boolean }
  | { ok: false; status: 403; code: 'origin_not_allowed' };

/** A business with no allowedOrigins is open to any site; otherwise the Origin header must match. */
export function checkAllowedOrigin(headers: Headers, business: Pick<Business, 'allowedOrigins'>): OriginCheck {
  const allowed = business.allowedOrigins ?? [];
  if (allowed.length === 0) return { ok: true, allowOrigin: '*', varyOrigin: false };
  const origin = headers.origin;
  if (!origin || !allowed.includes(origin)) return { ok: false, status: 403, code: 'origin_not_allowed' };
  return { ok: true, allowOrigin: origin, varyOrigin: true };
}

export function corsHeaders(check: { allowOrigin: string; varyOrigin: boolean }): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': check.allowOrigin,
    ...(check.varyOrigin ? { Vary: 'Origin' } : {}),
  };
}
