import { OPEN_NOW_STATUS, PRICE, RATING, TYPE } from '../core/elements.js';
import { Strip } from './Strip.js';
import type { LayoutProps } from './types.js';

const Rating = RATING;
const Type = TYPE;
const Price = PRICE;
const OpenNow = OPEN_NOW_STATUS;

/** Wider than the minimal strip, so the type and opening-hours lines fit beside Google's Maps icon. */
const COMPACT_BOX_WIDTH = 300;

/**
 * The minimal strip with more from Google: rating, type, price and whether the place is open now.
 * No Google photo: the buyer's logo, when set, takes its place.
 */
export function CompactStrip({ s, onError }: LayoutProps) {
  return (
    <Strip s={s} onError={onError} boxWidth={COMPACT_BOX_WIDTH}>
      <Rating />
      <Type />
      <Price />
      <OpenNow />
    </Strip>
  );
}
