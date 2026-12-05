import { CONTENT_CONFIG, PLACE_DETAILS_COMPACT, PLACE_REQUEST, RATING } from '../core/elements.js';
import { baseStyle, innerGmpStyle, panelStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Compact = PLACE_DETAILS_COMPACT;
const Request = PLACE_REQUEST;
const Config = CONTENT_CONFIG;
const Rating = RATING;

/**
 * Google's box has no natural width, and Google puts its "open in Maps" icon at the box's right edge.
 * A set width keeps that icon beside the name and attribution instead of across the panel.
 */
const MINIMAL_BOX_WIDTH = 260;

/**
 * One slim panel: an optional logo, Google's compact box asked for the rating only (Google still
 * draws the name and its "Google Maps" attribution, which its terms require), then the buttons.
 * The row wraps on narrow screens, keeping everything inside the same panel.
 */
export function MinimalStrip({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  const logo = s.logo?.src;
  return (
    <div
      data-rs-panel={s.panel}
      style={{
        ...baseStyle(s),
        ...panelStyle(s),
        display: 'flex',
        flexWrap: 'wrap',
        // Stretch: the buttons share the top and bottom edges of Google's box. On a wrapped row they
        // sit on their own line and keep their normal height.
        alignItems: 'stretch',
        justifyContent: 'space-between',
        gap: '8px 12px',
        padding: logo ? '8px 12px 8px 16px' : '8px 12px 8px 4px',
        overflow: 'hidden',
      }}
    >
      <div style={{ flex: '0 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
        {logo && (
          <img
            src={logo}
            srcSet={s.logo?.srcSet}
            alt={s.logo?.alt ?? ''}
            style={{ height: '40px', width: 'auto', maxWidth: '88px', objectFit: 'contain', flex: 'none' }}
          />
        )}
        <Compact
          ref={ref}
          data-google-element=""
          orientation="horizontal"
          style={{ ...innerGmpStyle(s), flex: '0 1 auto', width: `${MINIMAL_BOX_WIDTH}px`, maxWidth: '100%', minWidth: 0 }}
        >
          <Request place={s.placeId} />
          <Config>
            <Rating />
          </Config>
        </Compact>
      </div>
      {s.showButtons && (
        <div style={{ flex: '0 1 auto', minWidth: 0, display: 'flex' }}>
          <ReviewButtons s={s} inline />
        </div>
      )}
    </div>
  );
}
