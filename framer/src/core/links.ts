const enc = encodeURIComponent;

/** Google's page listing every review for the place. */
export function reviewsUrl(placeId: string): string {
  return `https://search.google.com/local/reviews?placeid=${enc(placeId)}`;
}

/** Google's "write a review" dialog for the place. */
export function writeReviewUrl(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${enc(placeId)}`;
}

/** Maps Embed API (free, unlimited) in place mode. */
export function embedUrl(apiKey: string, placeId: string): string {
  return `https://www.google.com/maps/embed/v1/place?key=${enc(apiKey)}&q=place_id:${enc(placeId)}`;
}
