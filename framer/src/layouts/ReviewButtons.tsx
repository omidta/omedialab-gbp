import type { CSSProperties } from 'react';
import { reviewsUrl, writeReviewUrl } from '../core/links.js';
import type { LayoutProps } from './types.js';

const FOCUS_CSS = '.rs-link:focus-visible{outline:2px solid var(--rs-focus);outline-offset:2px}';

/** Both buttons open Google in a new tab; the arrow says so without being read out. */
const NEW_TAB = <span aria-hidden="true" style={{ marginLeft: '6px', fontSize: '0.9em' }}>↗</span>;

/**
 * "Leave a review" and "See all reviews": plain links to Google, so they cost nothing.
 * Leaving a review is the action the component exists for, so it leads, filled; reading them is the
 * quieter second choice, outlined. Google's rating above them is what builds the trust.
 * `stacked` puts the pair in a column at their normal 44px height, both as wide as the longer label:
 * about as tall as Google's compact box, so it sits beside it in a slim strip.
 * `inline` puts the pair side by side, each as wide as its label, beside other content on one line; when
 * the pair wraps onto its own line it fills that line.
 */
export function ReviewButtons({ s, stacked = false, inline = false }: LayoutProps & { stacked?: boolean; inline?: boolean }) {
  const radius = `${Math.min(s.radius, 8)}px`;
  const sized = stacked || inline;
  const common: CSSProperties = {
    flex: stacked ? 'none' : inline ? '1 0 auto' : '1 1 180px',
    ...(sized ? { whiteSpace: 'nowrap' } : {}),
    minHeight: '44px',
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: sized ? '10px 16px' : '12px 18px',
    borderRadius: radius,
    fontWeight: 500,
    fontSize: '15px',
    textDecoration: 'none',
    border: `1px solid ${s.primaryColor}`,
  };
  return (
    <div
      style={
        {
          display: 'flex',
          ...(stacked
            ? { flexDirection: 'column', justifyContent: 'center', gap: '8px' }
            : { flexWrap: 'wrap', gap: inline ? '8px' : '10px' }),
          // Inline: label-sized beside other content (which should take the spare room), full width once wrapped.
          ...(inline ? { flex: '1 1 auto', minWidth: 0 } : {}),
          ['--rs-focus' as string]: s.primaryColor,
        } as CSSProperties
      }
    >
      <style>{FOCUS_CSS}</style>
      <a
        className="rs-link"
        href={writeReviewUrl(s.placeId)}
        target="_blank"
        rel="noopener"
        style={{ ...common, background: s.primaryColor, color: '#FFFFFF' }}
      >
        {s.leaveLabel}
        {NEW_TAB}
      </a>
      <a
        className="rs-link"
        href={reviewsUrl(s.placeId)}
        target="_blank"
        rel="noopener"
        style={{ ...common, background: 'transparent', color: s.primaryColor }}
      >
        {s.seeAllLabel}
        {NEW_TAB}
      </a>
    </div>
  );
}
