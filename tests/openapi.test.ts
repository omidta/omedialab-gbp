import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { INTERNAL_ROUTES } from '../src/handlers/internalApi.js';
import { PUBLIC_ROUTES } from '../src/handlers/publicApi.js';

const spec = parse(readFileSync(new URL('../openapi/openapi.yaml', import.meta.url), 'utf8')) as {
  openapi: string;
  paths: Record<string, Record<string, unknown>>;
};

const HTTP = ['get', 'post', 'put', 'patch', 'delete'];
const documented = (filter: (path: string) => boolean) =>
  Object.entries(spec.paths)
    .filter(([path]) => filter(path))
    .flatMap(([path, ops]) => Object.keys(ops).filter((m) => HTTP.includes(m)).map((m) => `${m.toUpperCase()} ${path}`))
    .sort();

describe('openapi.yaml', () => {
  it('is OpenAPI 3.1', () => {
    expect(spec.openapi).toMatch(/^3\.1/);
  });

  it('documents exactly the routes in the router tables, and nothing else', () => {
    expect(documented(() => true)).toEqual([...INTERNAL_ROUTES, ...PUBLIC_ROUTES].sort());
  });
});
