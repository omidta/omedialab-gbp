import { RATING } from '../core/elements.js';
import { Strip } from './Strip.js';
import type { LayoutProps } from './types.js';

const Rating = RATING;

/** Narrow enough for the name and rating to sit beside Google's Maps icon. */
const MINIMAL_BOX_WIDTH = 260;

/**
 * One slim panel: an optional logo, Google's compact box asked for the rating only (Google still draws the
 * name and its "Google Maps" attribution, which its terms require), then the buttons.
 */
export function MinimalStrip({ s, onError }: LayoutProps) {
  return (
    <Strip s={s} onError={onError} boxWidth={MINIMAL_BOX_WIDTH}>
      <Rating />
    </Strip>
  );
}
