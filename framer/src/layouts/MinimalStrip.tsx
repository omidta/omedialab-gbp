import type { CSSProperties } from 'react';
import { CONTENT_CONFIG, PLACE_DETAILS_COMPACT, PLACE_REQUEST, RATING } from '../core/elements.js';
import { gmpStyle } from '../core/style.js';
import { baseStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Compact = PLACE_DETAILS_COMPACT;
const Request = PLACE_REQUEST;
const Config = CONTENT_CONFIG;
const Rating = RATING;

/**
 * Google's compact box asked for the rating only: Google still draws the name and its
 * "Google Maps" attribution, which its terms require. An optional logo sits beside it, inside
 * one bordered card; the buttons follow in a row that wraps on narrow screens.
 */
export function MinimalStrip({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  const logo = s.logo?.src;
  const card: CSSProperties = {
    flex: '1 1 320px',
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    boxSizing: 'border-box',
    background: s.surfaceColor,
    border: `1px solid ${s.borderColor}`,
    borderRadius: `${s.radius}px`,
    overflow: 'hidden',
    paddingLeft: logo ? '16px' : 0,
  };
  return (
    <div style={{ ...baseStyle(s), display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
      <div style={card}>
        {logo && (
          <img
            src={logo}
            srcSet={s.logo?.srcSet}
            alt={s.logo?.alt ?? ''}
            style={{ height: '48px', width: 'auto', maxWidth: '96px', objectFit: 'contain', flex: 'none' }}
          />
        )}
        <Compact
          ref={ref}
          data-google-element=""
          orientation="horizontal"
          style={{ ...(gmpStyle(s) as CSSProperties), border: 'none', flex: '1 1 auto', minWidth: 0 }}
        >
          <Request place={s.placeId} />
          <Config>
            <Rating />
          </Config>
        </Compact>
      </div>
      {s.showButtons && (
        <div style={{ flex: '0 1 400px', minWidth: 0 }}>
          <ReviewButtons s={s} />
        </div>
      )}
    </div>
  );
}
