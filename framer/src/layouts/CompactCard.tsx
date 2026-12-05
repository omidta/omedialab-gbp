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

/** Google's compact box (name, stars, review count) with the two buttons under it. */
export function CompactCard({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  return (
    <div style={{ ...baseStyle(s), display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <Compact ref={ref} data-google-element="" orientation="vertical" style={gmpStyle(s) as CSSProperties}>
        <Request place={s.placeId} />
        <Standard />
      </Compact>
      {s.showButtons && <ReviewButtons s={s} />}
    </div>
  );
}
