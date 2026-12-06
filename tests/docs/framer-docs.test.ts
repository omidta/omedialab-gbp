import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const guide = readFileSync('docs/framer/setup-guide.md', 'utf8');
const listing = readFileSync('docs/framer/listing.md', 'utf8');

// O'Media Lab brand: words never used in copy.
const BANNED = [
  'magic', 'AI-powered', 'unleash', 'boundless', 'limitless', 'cutting-edge', 'world-class',
  'synergy', 'revolutionary', 'next-level', 'guaranteed', 'supercharge',
];

/** Each phrase must appear after the one before it (an intro may mention a later step earlier). */
function expectInOrder(text: string, phrases: string[]): void {
  let from = 0;
  for (const p of phrases) {
    const i = text.indexOf(p, from);
    expect(i, `"${p}" missing or out of order`).toBeGreaterThanOrEqual(0);
    from = i + p.length;
  }
}

describe('Review Spotlight buyer docs', () => {
  it('the setup guide walks through the steps in order', () => {
    expectInOrder(guide, [
      'Google Cloud project',
      'billing',
      'Maps JavaScript API',
      'Places API (New)',
      'Maps Embed API',
      'Restrict the key',
      'place ID',
      'Paste',
    ]);
  });

  it('the guide states the free allowance and the editor preview', () => {
    expect(guide).toContain('10,000');
    expect(guide).toMatch(/preview/i);
  });

  it('the listing has no strips, describes the compact card, and says the Google Maps attribution stays', () => {
    expect(listing).not.toMatch(/strip/i);
    expect(listing).toMatch(/\*\*Compact card:\*\*[^\n]*stars[^\n]*buttons/i);
    expect(listing).toMatch(/“Google Maps” (logo|attribution) stay/);
  });

  it('the guide makes Places UI Kit a required API for Pro, not an optional one', () => {
    expect(guide).toMatch(/\*\*Places UI Kit API\*\*: required/);
    expect(guide).not.toMatch(/if it[’']s listed/);
  });

  it('the guide describes the neutral placeholder and that Framer’s Preview shows it too', () => {
    expect(guide).not.toMatch(/87 reviews|4\.9 stars|Business name/);
    expect(guide).toContain('Your business');
    expect(guide).toMatch(/Preview window[^.]*placeholder/i);
  });

  it('the listing says "for Google reviews" and never names the product "Google Reviews"', () => {
    expect(listing).toContain('for Google reviews');
    expect(listing).not.toMatch(/Google Reviews/);
    expect(listing).toContain('Review Spotlight Free');
    expect(listing).toContain('Review Spotlight Pro');
  });

  it('both docs avoid the banned words and write O’Media Lab with the typographic apostrophe', () => {
    for (const doc of [guide, listing]) {
      for (const w of BANNED) expect(doc.toLowerCase()).not.toContain(w.toLowerCase());
      expect(doc).not.toContain("O'Media Lab");
    }
  });

  it('the listing does not promise buttons under the Free map (one instance shows one layout)', () => {
    expect(listing).not.toMatch(/map on your Framer site, with buttons/i);
    expect(listing).not.toMatch(/map layout with buttons/i);
    expect(listing).toMatch(/one layout per instance/i);
  });
});
