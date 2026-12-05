import type { CSSProperties } from 'react';
import { PLACE_DETAILS_COMPACT, PLACE_REQUEST, STANDARD_CONTENT } from '../core/elements.js';
import { gmpStyle } from '../core/style.js';
import { baseStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Compact = PLACE_DETAILS_COMPACT;
const Request = PLACE_REQUEST;
const Standard = STANDARD_CONTENT;

/** The compact box and the buttons in one row that wraps on narrow screens. */
export function CompactStrip({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  return (
    <div style={{ ...baseStyle(s), display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
      <Compact
        ref={ref}
        data-google-element=""
        orientation="horizontal"
        style={{ ...(gmpStyle(s) as CSSProperties), flex: '1 1 320px', minWidth: 0 }}
      >
        <Request place={s.placeId} />
        <Standard />
      </Compact>
      {s.showButtons && (
        <div style={{ flex: '0 1 400px', minWidth: 0 }}>
          <ReviewButtons s={s} />
        </div>
      )}
    </div>
  );
}
