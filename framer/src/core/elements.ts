// Google Places UI Kit element names, kept in one place because Google still changes them.
// Source: developers.google.com/maps/documentation/javascript/places-ui-kit/place-details (checked 2026-12-05).
export const PLACE_DETAILS = 'gmp-place-details';
export const PLACE_DETAILS_COMPACT = 'gmp-place-details-compact';
/** Child element that picks the place; its `place` attribute takes a place ID. */
export const PLACE_REQUEST = 'gmp-place-details-place-request';
/** Every section, reviews included. Used by the full box. */
export const ALL_CONTENT = 'gmp-place-all-content';
/** Google's standard set for the compact element: name, rating, type, price, open status, photo. */
export const STANDARD_CONTENT = 'gmp-place-standard-content';
/** Fired when Google refuses the request (key not allowed, API not enabled). Does not bubble. */
export const CONTENT_CONFIG = 'gmp-place-content-config';
export const RATING = 'gmp-place-rating';
export const TYPE = 'gmp-place-type';
export const PRICE = 'gmp-place-price';
export const OPEN_NOW_STATUS = 'gmp-place-open-now-status';
export const ERROR_EVENT = 'gmp-error';
export const LOAD_EVENT = 'gmp-load';
