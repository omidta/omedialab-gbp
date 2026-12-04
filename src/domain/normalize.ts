import { reviewLink } from './reviewLink.js';
import type { NormalizedReview, NormalizedReviews, ReviewStatus } from './types.js';

interface LocalizedText {
  text?: string;
  languageCode?: string;
}

/** The subset of the Places API (New) Place type covered by the field mask. */
export interface PlacesDetails {
  id: string;
  displayName?: LocalizedText;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesReview[];
}

export interface PlacesReview {
  name?: string;
  relativePublishTimeDescription?: string;
  rating?: number;
  text?: LocalizedText;
  originalText?: LocalizedText;
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  publishTime?: string;
  flagContentUri?: string;
  googleMapsUri?: string;
}

const ATTRIBUTION = {
  provider: 'Google',
  ordering: 'Most relevant reviews, as provided by Google',
} as const;

function normalizeReview(r: PlacesReview, index: number): NormalizedReview {
  const a = r.authorAttribution;
  return {
    id: r.name ?? `${r.publishTime ?? 'unknown'}#${index}`,
    author: {
      name: a?.displayName ?? '',
      photoUrl: a?.photoUri ?? null,
      profileUrl: a?.uri ?? null,
    },
    rating: r.rating ?? 0,
    text: r.text?.text ?? '',
    originalText: r.originalText?.text ?? '',
    language: r.originalText?.languageCode ?? null,
    publishedAt: r.publishTime ?? null,
    relativeTime: r.relativePublishTimeDescription ?? null,
    reviewUrl: r.googleMapsUri ?? null,
    flagUrl: r.flagContentUri ?? null,
  };
}

export function placesToNormalized(
  details: PlacesDetails,
  placeId: string,
  now: Date,
): NormalizedReviews {
  return {
    status: 'ok',
    source: 'places',
    business: {
      name: details.displayName?.text ?? '',
      rating: details.rating ?? null,
      ratingCount: details.userRatingCount ?? 0,
      mapsUrl: details.googleMapsUri ?? '',
    },
    reviews: (details.reviews ?? []).map(normalizeReview),
    attribution: { ...ATTRIBUTION },
    reviewLink: reviewLink(placeId),
    fetchedAt: now.toISOString(),
  };
}

export function emptyResponse(
  status: Exclude<ReviewStatus, 'ok'>,
  placeId: string,
  now: Date,
): NormalizedReviews {
  return {
    status,
    source: 'places',
    business: null,
    reviews: [],
    attribution: { ...ATTRIBUTION },
    reviewLink: reviewLink(placeId),
    fetchedAt: now.toISOString(),
  };
}
