export type PlanName = 'free' | 'pro' | 'growth' | 'agency';
export type ReviewStatus = 'ok' | 'quota_exceeded' | 'unavailable' | 'suspended';

export interface Plan {
  name: PlanName;
  placesMaxReviews: number;
  bpMaxReviews: number;
  monthlyPlacesCalls: number;
}

export type BusinessStatus = 'active' | 'suspended' | 'needs_relink';

export interface Business {
  businessId: string;
  publicKey: string;
  consumerId: string;
  externalId: string;
  placeId: string;
  plan: PlanName;
  status: BusinessStatus;
  allowedOrigins?: string[];
  sourcePreference: 'auto';
  createdAt: string;
  updatedAt: string;
}

export interface NormalizedReview {
  id: string;
  author: { name: string; photoUrl: string | null; profileUrl: string | null };
  rating: number;
  text: string;
  originalText: string;
  language: string | null;
  publishedAt: string | null;
  relativeTime: string | null;
  reviewUrl: string | null;
  flagUrl: string | null;
}

export interface NormalizedReviews {
  status: ReviewStatus;
  source: 'places';
  business: {
    name: string;
    rating: number | null;
    ratingCount: number;
    mapsUrl: string;
  } | null;
  reviews: NormalizedReview[];
  attribution: { provider: 'Google'; ordering: string };
  reviewLink: string;
  fetchedAt: string;
}
