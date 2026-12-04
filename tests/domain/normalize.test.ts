import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { emptyResponse, placesToNormalized, type PlacesDetails } from '../../src/domain/normalize.js';
import { reviewLink } from '../../src/domain/reviewLink.js';

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/places-details.json', import.meta.url), 'utf8'),
) as PlacesDetails;
const schema = JSON.parse(
  readFileSync(new URL('../../schema/reviews-response.schema.json', import.meta.url), 'utf8'),
);
const now = new Date('2026-12-03T10:00:00.000Z');
const placeId = fixture.id;

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats.default(ajv);
const validate = ajv.compile(schema);

describe('placesToNormalized', () => {
  const out = placesToNormalized(fixture, placeId, now);

  it('maps all reviews in the order Google gave them', () => {
    expect(out.status).toBe('ok');
    expect(out.source).toBe('places');
    expect(out.reviews.map((r) => r.author.name)).toEqual([
      'Aroha Ngata',
      'Jean Dupont',
      'A Google User',
    ]);
  });

  it('maps author, text, language, time and link fields', () => {
    expect(out.reviews[0]).toEqual({
      id: 'places/ChIJN1t_tDeuEmsRUsoyG83frY4/reviews/ChdDSUhNMG9nS0VJQ0FnSUN',
      author: {
        name: 'Aroha Ngata',
        photoUrl: 'https://lh3.googleusercontent.com/a-/photo1=s128-c0x00000000-cc-rp-mo',
        profileUrl: 'https://www.google.com/maps/contrib/100000000000000000001/reviews',
      },
      rating: 5,
      text: 'Fast, tidy and fair price. Highly recommend.',
      originalText: 'Fast, tidy and fair price. Highly recommend.',
      language: 'en',
      publishedAt: '2026-11-02T08:15:30.123456Z',
      relativeTime: 'a month ago',
      reviewUrl: 'https://www.google.com/maps/reviews/data=!4m6!14m5!1m4!2m3!1sabc1',
      flagUrl: 'https://www.google.com/local/review/rap/report?postId=abc1',
    });
  });

  it('keeps the translated text and the original text separate for a non-English review', () => {
    expect(out.reviews[1]?.text).toBe('Very good service, would use again.');
    expect(out.reviews[1]?.originalText).toBe('Très bon service, je recommande.');
    expect(out.reviews[1]?.language).toBe('fr');
  });

  it('uses "" and null for a review missing text, photo and flag link', () => {
    expect(out.reviews[2]).toMatchObject({
      text: '',
      originalText: '',
      language: null,
      author: { photoUrl: null },
      flagUrl: null,
    });
  });

  it('maps the business block', () => {
    expect(out.business).toEqual({
      name: 'Harbour Plumbing Ltd',
      rating: 4.7,
      ratingCount: 132,
      mapsUrl: 'https://maps.google.com/?cid=1234567890123456789',
    });
  });

  it('sets attribution, review link and fetchedAt', () => {
    expect(out.attribution).toEqual({
      provider: 'Google',
      ordering: 'Most relevant reviews, as provided by Google',
    });
    expect(out.reviewLink).toBe(`https://search.google.com/local/writereview?placeid=${placeId}`);
    expect(out.fetchedAt).toBe('2026-12-03T10:00:00.000Z');
  });

  it('returns ok with no reviews when Google returns none', () => {
    const { reviews: _omit, ...rest } = fixture;
    void _omit;
    const res = placesToNormalized(rest, placeId, now);
    expect(res.status).toBe('ok');
    expect(res.reviews).toEqual([]);
  });

  it('does not crash on a rating-only review with no author attribution', () => {
    const res = placesToNormalized(
      { ...fixture, reviews: [{ rating: 4 }], rating: undefined, userRatingCount: undefined },
      placeId,
      now,
    );
    expect(res.reviews[0]).toMatchObject({
      rating: 4,
      text: '',
      author: { name: '', photoUrl: null, profileUrl: null },
      publishedAt: null,
      reviewUrl: null,
    });
    expect(res.business).toMatchObject({ rating: null, ratingCount: 0 });
    expect(validate(res)).toBe(true);
  });

  it('validates against the response schema', () => {
    expect(validate(out), JSON.stringify(validate.errors)).toBe(true);
  });
});

describe('emptyResponse', () => {
  it.each(['quota_exceeded', 'unavailable', 'suspended'] as const)('%s', (status) => {
    const out = emptyResponse(status, placeId, now);
    expect(out).toMatchObject({ status, source: 'places', business: null, reviews: [] });
    expect(out.reviewLink).toBe(reviewLink(placeId));
    expect(validate(out), JSON.stringify(validate.errors)).toBe(true);
  });
});

describe('reviewLink', () => {
  it('builds the write-review URL', () => {
    expect(reviewLink('ChIJ123')).toBe('https://search.google.com/local/writereview?placeid=ChIJ123');
  });
});

describe('schema', () => {
  it('rejects an unknown status and extra review properties', () => {
    const ok = placesToNormalized(fixture, placeId, now);
    expect(validate({ ...ok, status: 'banana' })).toBe(false);
    const extra = { ...ok, reviews: [{ ...ok.reviews[0], extra: 1 }] };
    expect(validate(extra)).toBe(false);
  });
});
