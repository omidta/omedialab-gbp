import type { CSSProperties } from 'react';
import { ALL_CONTENT, PLACE_DETAILS, PLACE_REQUEST } from '../core/elements.js';
import { gmpStyle } from '../core/style.js';
import { baseStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Details = PLACE_DETAILS;
const Request = PLACE_REQUEST;
const All = ALL_CONTENT;

/** Google's full Place Details box, reviews included, then the buttons. */
export function FullBox({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  return (
    <div style={{ ...baseStyle(s), display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <Details ref={ref} data-google-element="" style={gmpStyle(s) as CSSProperties}>
        <Request place={s.placeId} />
        <All />
      </Details>
      {s.showButtons && <ReviewButtons s={s} />}
    </div>
  );
}
