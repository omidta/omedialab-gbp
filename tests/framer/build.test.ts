import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const FILES = ['framer/dist/ReviewSpotlightFree.tsx', 'framer/dist/ReviewSpotlightPro.tsx'];
const read = (f: string) => readFileSync(f, 'utf8');

beforeAll(() => {
  execFileSync('node', ['framer/build.mjs'], { stdio: 'pipe' });
}, 60_000);

describe('framer build', () => {
  it('both files exist and import only react, react/jsx-runtime and framer', () => {
    for (const f of FILES) {
      expect(existsSync(f)).toBe(true);
      const specifiers = [...read(f).matchAll(/^import\s[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
      expect(specifiers.length).toBeGreaterThan(0);
      for (const spec of specifiers) expect(['react', 'react/jsx-runtime', 'framer']).toContain(spec);
      expect(read(f)).not.toMatch(/\brequire\(/);
    }
  });

  it('the Free build contains no gmp-place-details', () => {
    expect(read(FILES[0]!)).not.toContain('gmp-place-details');
    expect(read(FILES[0]!)).not.toContain('maps.googleapis.com/maps/api/js');
    expect(read(FILES[1]!)).toContain('gmp-place-details');
  });

  it('no built file contains an API key', () => {
    for (const f of FILES) expect(read(f)).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
  });

  it('each build has a default export', () => {
    for (const f of FILES) expect(read(f)).toMatch(/export\s*\{[^}]*\bas default\b[^}]*\}|export default /);
  });

  it('each build names the product and "for Google reviews" in its header', () => {
    expect(read(FILES[0]!)).toMatch(/^\/\/ @ts-nocheck\n\/\/ Review Spotlight Free .*for Google reviews/);
    expect(read(FILES[1]!)).toMatch(/^\/\/ @ts-nocheck\n\/\/ Review Spotlight Pro .*for Google reviews/);
  });

  it('writes LF line endings even when the sources are checked out with CRLF', () => {
    for (const f of FILES) expect(read(f)).not.toContain('\r');
  });

  it('keeps JSX syntax, which Framer needs to detect a code component', () => {
    expect(read(FILES[0]!)).toContain('<ReviewSpotlight');
    expect(read(FILES[1]!)).toContain('<ReviewSpotlight');
    for (const f of FILES) expect(read(f)).not.toContain('react/jsx-runtime');
  });
});
