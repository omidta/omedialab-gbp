import type { CSSProperties } from 'react';
import { reviewsUrl, writeReviewUrl } from '../core/links.js';
import type { LayoutProps } from './types.js';

const FOCUS_CSS = '.rs-link:focus-visible{outline:2px solid var(--rs-focus);outline-offset:2px}';

/**
 * "See all reviews" and "Leave a review": plain links to Google, so they cost nothing.
 * `inline` sizes each button to its label so the pair stays in one row beside other content.
 */
export function ReviewButtons({ s, inline = false }: LayoutProps & { inline?: boolean }) {
  const radius = `${Math.min(s.radius, 8)}px`;
  const common: CSSProperties = {
    flex: inline ? '1 1 auto' : '1 1 180px',
    ...(inline ? { whiteSpace: 'nowrap' } : {}),
    minHeight: '44px',
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: inline ? '10px 14px' : '12px 18px',
    borderRadius: radius,
    fontWeight: 500,
    fontSize: '15px',
    textDecoration: 'none',
    border: `1px solid ${s.primaryColor}`,
  };
  return (
    <div
      style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', ['--rs-focus' as string]: s.primaryColor } as CSSProperties}
    >
      <style>{FOCUS_CSS}</style>
      <a
        className="rs-link"
        href={reviewsUrl(s.placeId)}
        target="_blank"
        rel="noopener"
        style={{ ...common, background: s.primaryColor, color: '#FFFFFF' }}
      >
        {s.seeAllLabel} ↗
      </a>
      <a
        className="rs-link"
        href={writeReviewUrl(s.placeId)}
        target="_blank"
        rel="noopener"
        style={{ ...common, background: s.surfaceColor, color: s.primaryColor }}
      >
        {s.leaveLabel}
      </a>
    </div>
  );
}
