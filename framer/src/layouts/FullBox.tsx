import { ALL_CONTENT, PLACE_DETAILS, PLACE_REQUEST } from '../core/elements.js';
import { baseStyle, innerGmpStyle, panelStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Details = PLACE_DETAILS;
const Request = PLACE_REQUEST;
const All = ALL_CONTENT;

/** Widest the full box gets, and the height its reviews scroll inside: a sidebar-sized card, not a page. */
export const FULL_BOX_MAX_WIDTH = 400;
export const FULL_BOX_MAX_HEIGHT = 560;

/** Google's full Place Details box, reviews included, then the buttons, in one panel. */
export function FullBox({ s, onError }: LayoutProps) {
  const ref = useGmpError(onError);
  return (
    <div
      data-rs-panel={s.panel}
      style={{
        ...baseStyle(s),
        ...panelStyle(s),
        maxWidth: `${FULL_BOX_MAX_WIDTH}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        padding: '12px',
      }}
    >
      <Details
        ref={ref}
        data-google-element=""
        style={{ ...innerGmpStyle(s), maxHeight: `${FULL_BOX_MAX_HEIGHT}px`, overflowY: 'auto' }}
      >
        <Request place={s.placeId} />
        <All />
      </Details>
      {s.showButtons && <ReviewButtons s={s} />}
    </div>
  );
}
