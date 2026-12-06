import type { CSSProperties } from 'react';
import { reviewsUrl, writeReviewUrl } from '../core/links.js';
import type { SpotlightSettings } from '../core/settings.js';
import { baseStyle, panelStyle } from './base.js';
import { GoogleG, GooglePill } from './GoogleG.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';

// No API: shows the rating and count the buyer typed in, and links to their Google reviews.
// Free to run; the numbers update only when the buyer updates them.

const FOCUS_CSS = '.rs-link:focus-visible{outline:2px solid var(--rs-focus);outline-offset:2px}';
const EMPTY_STAR = '#C9D1D1';
/** The gold of Google's own stars: the colour people already read as a rating. */
const STAR_GOLD = '#FBBC04';
const count = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'review' : 'reviews'}`;

/** The rating, stars and count on one line, without a panel of its own. */
const lineStyle = (s: SpotlightSettings) =>
  ({
    display: 'inline-flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px',
    minHeight: '44px',
    color: 'inherit',
    textDecoration: 'none',
    fontSize: '15px',
    ['--rs-focus' as string]: s.primaryColor,
  }) as CSSProperties;

/** The rating grows far faster than the buttons, so beside it they keep their label's size. */
const TAKE_SPARE_ROOM = '1000 1 auto';

/**
 * With the Buttons switch on: one slim panel, the rating on the left and "Leave a review" and
 * "See all reviews" on the right. The row wraps on narrow screens, keeping both in the same panel.
 */
function BadgeStrip({ s }: LayoutProps) {
  const rating = s.badgeRating.toFixed(1);
  return (
    <div
      data-rs-panel={s.panel}
      style={{
        ...baseStyle(s),
        ...panelStyle(s),
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '8px 8px 8px 16px',
      }}
    >
      <style>{FOCUS_CSS}</style>
      {s.badgeCount === 0 ? (
        <span style={{ ...lineStyle(s), flex: TAKE_SPARE_ROOM, gap: '8px' }}>
          <GoogleG />
          No Google reviews yet
        </span>
      ) : (
        <a
          className="rs-link"
          href={reviewsUrl(s.placeId)}
          target="_blank"
          rel="noopener"
          aria-label={`Rated ${rating} out of 5 from ${count(s.badgeCount)} on Google`}
          style={{ ...lineStyle(s), flex: TAKE_SPARE_ROOM }}
        >
          <span style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1 }}>{rating}</span>
          <Stars s={s} />
          <span style={{ opacity: 0.8 }}>{`${count(s.badgeCount)} on `}</span>
          <GooglePill />
        </a>
      )}
      <ReviewButtons s={s} inline />
    </div>
  );
}

export function ReviewBadge({ s }: LayoutProps) {
  if (s.badgeButtons) return <BadgeStrip s={s} />;
  const none = s.badgeCount === 0;
  const rating = s.badgeRating.toFixed(1);
  const style = {
    ...baseStyle(s),
    ...lineStyle(s),
    width: 'auto',
    padding: '10px 16px',
    ...panelStyle(s),
    color: s.textColor,
  } as CSSProperties;

  if (none) {
    return (
      <a className="rs-link" data-rs-panel={s.panel} href={writeReviewUrl(s.placeId)} target="_blank" rel="noopener" style={style}>
        <style>{FOCUS_CSS}</style>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <GoogleG />
          No Google reviews yet
        </span>
        <span style={{ color: s.primaryColor, fontWeight: 500 }}>Leave the first ↗</span>
      </a>
    );
  }
  return (
    <a
      className="rs-link"
      data-rs-panel={s.panel}
      href={reviewsUrl(s.placeId)}
      target="_blank"
      rel="noopener"
      aria-label={`Rated ${rating} out of 5 from ${count(s.badgeCount)} on Google`}
      style={style}
    >
      <style>{FOCUS_CSS}</style>
      <span style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1 }}>{rating}</span>
      <Stars s={s} />
      <span style={{ opacity: 0.8 }}>{`${count(s.badgeCount)} on `}</span>
      <GooglePill />
      <span aria-hidden="true">↗</span>
    </a>
  );
}

/** Five stars, filled to the rating: a coloured row clipped over a grey one. */
function Stars({ s }: { s: SpotlightSettings }) {
  return (
    <span aria-hidden="true" style={{ position: 'relative', display: 'inline-block', letterSpacing: '2px', lineHeight: 1 }}>
      <span style={{ color: EMPTY_STAR }}>★★★★★</span>
      <span
        data-stars-fill=""
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${(s.badgeRating / 5) * 100}%`,
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          color: STAR_GOLD,
        }}
      >
        ★★★★★
      </span>
    </span>
  );
}
