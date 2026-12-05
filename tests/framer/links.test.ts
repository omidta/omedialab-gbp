import { describe, expect, it } from 'vitest';
import { embedUrl, reviewsUrl, writeReviewUrl } from '../../framer/src/core/links.js';

describe('review links', () => {
  it('builds the see-all link', () =>
    expect(reviewsUrl('ChIJN1t_tDeuEmsRUsoyG83frY4')).toBe(
      'https://search.google.com/local/reviews?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4',
    ));
  it('builds the leave-a-review link', () =>
    expect(writeReviewUrl('ChIJabc')).toBe('https://search.google.com/local/writereview?placeid=ChIJabc'));
  it('builds the embed link with both values encoded', () =>
    expect(embedUrl('k&y', 'id/1')).toBe('https://www.google.com/maps/embed/v1/place?key=k%26y&q=place_id:id%2F1'));
});
