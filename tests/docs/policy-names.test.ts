import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

const files = [
  ...readdirSync(new URL('docs/runbooks/', root)).map((f) => `docs/runbooks/${f}`),
  'docs/consumers.md',
  'openapi/openapi.yaml',
  'CLAUDE.md',
];

/** Names from the shared-account layout that the account policy retired. */
const retired = [
  'omedia-saas-',
  'gbp-github-deploy',
  'reviews.app.omedia.co.nz',
  'reviews-api.omedia.co.nz',
  '074109576808',
  '477192333456',
  // GitHub sends the immutable subject (owner and repo ids); the name-only form no longer matches.
  'repo:omidta/omedialab-gbp:',
];

describe('docs follow the account policy', () => {
  it.each(files)('%s has no retired names', (file) => {
    expect(existsSync(new URL(file, root))).toBe(true);
    const text = read(file);
    for (const name of retired) expect(text, `${file} mentions ${name}`).not.toContain(name);
  });

  it('CLAUDE.md names the GBP accounts and the policy repo', () => {
    const text = read('CLAUDE.md');
    for (const s of ['omedia-gbp-dev', 'omedia-gbp-prd', '186101267631', '657338239244', 'omidta/omedia-aws'])
      expect(text).toContain(s);
  });
});
