import { PLACE_DETAILS_COMPACT, PLACE_REQUEST, STANDARD_CONTENT } from '../core/elements.js';
import { baseStyle, innerGmpStyle, panelStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Compact = PLACE_DETAILS_COMPACT;
const Request = PLACE_REQUEST;
const Standard = STANDARD_CONTENT;

/** Google's compact box (name, stars, review count) with the two buttons under it, in one panel. */
export function CompactCard({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  return (
    <div
      data-rs-panel={s.panel}
      style={{ ...baseStyle(s), ...panelStyle(s), display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px' }}
    >
      <Compact ref={ref} data-google-element="" orientation="vertical" style={innerGmpStyle(s)}>
        <Request place={s.placeId} />
        <Standard />
      </Compact>
      {s.showButtons && <ReviewButtons s={s} />}
    </div>
  );
}
