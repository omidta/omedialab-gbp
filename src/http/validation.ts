import { z } from 'zod';
import { HttpError } from './response.js';

export const placeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{10,300}$/, 'invalid placeId');
export const externalIdSchema = z.string().min(1).max(128);
export const planSchema = z.enum(['free', 'pro', 'growth', 'agency']);

const httpsOrigin = z.string().refine((v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.origin === v;
  } catch {
    return false;
  }
}, 'must be an https origin such as https://example.com');

export const createBusinessSchema = z.strictObject({
  placeId: placeIdSchema,
  externalId: externalIdSchema,
  plan: planSchema.optional(),
});

export const patchBusinessSchema = z
  .strictObject({
    plan: planSchema.optional(),
    status: z.enum(['active', 'suspended', 'needs_relink']).optional(),
    placeId: placeIdSchema.optional(),
    allowedOrigins: z.array(httpsOrigin).max(10).optional(),
  })
  .refine((o) => Object.values(o).some((v) => v !== undefined), 'at least one field is required');

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  near: z.string().trim().min(1).max(120).optional(),
});

export const lookupQuerySchema = z.object({
  externalId: externalIdSchema,
  consumerId: z.string().min(1).max(128).optional(),
});

/** Validates input and throws HttpError(400, invalid_request) listing field paths, not values. */
export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const res = schema.safeParse(input);
  if (res.success) return res.data;
  const detail = res.error.issues
    .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
    .join('; ');
  throw new HttpError(400, 'invalid_request', detail);
}

export function parseJsonBody(body: string | undefined, isBase64Encoded?: boolean): unknown {
  if (body === undefined || body === '') throw new HttpError(400, 'invalid_request', 'body: JSON body required');
  const text = isBase64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body;
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'invalid_request', 'body: invalid JSON');
  }
}
