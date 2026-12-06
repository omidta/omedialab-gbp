import type { ReactNode } from 'react';
import { CONTENT_CONFIG, PLACE_DETAILS_COMPACT, PLACE_REQUEST } from '../core/elements.js';
import { baseStyle, innerGmpStyle, panelStyle } from './base.js';
import { GoogleG } from './GoogleG.js';
import { ReviewButtons } from './ReviewButtons.js';
import type { LayoutProps } from './types.js';
import { useGmpError } from './useGmpError.js';

const Compact = PLACE_DETAILS_COMPACT;
const Request = PLACE_REQUEST;
const Config = CONTENT_CONFIG;

/** Says where the reviews come from: Google's G, then "Reviews from Google". */
export function SourceLine() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '12px', whiteSpace: 'nowrap' }}>
      <GoogleG size={14} />
      <span style={{ opacity: 0.7 }}>Reviews from Google</span>
    </span>
  );
}

interface StripProps extends LayoutProps {
  /**
   * Google's box has no natural width, and Google puts its "open in Maps" icon at the box's right edge.
   * A set width keeps that icon beside the name and attribution instead of across the panel.
   */
  boxWidth: number;
  /** The Google content elements to ask for. Google always adds the name and its "Google Maps" attribution. */
  children: ReactNode;
}

/**
 * The slim strip both strip layouts share: an optional logo (in place of Google's photo), Google's compact
 * box asked for only the given content, then the two buttons stacked on the right. The row wraps on narrow
 * screens, keeping everything inside the same panel.
 */
export function Strip({ s, onError, boxWidth, children }: StripProps) {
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
        // Stretch: the stacked buttons are centred on the full height of Google's box. On a wrapped row
        // they sit on their own line.
        alignItems: 'stretch',
        justifyContent: 'space-between',
        gap: '12px',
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
          style={{ ...innerGmpStyle(s), flex: '0 1 auto', width: `${boxWidth}px`, maxWidth: '100%', minWidth: 0 }}
        >
          <Request place={s.placeId} />
          <Config>{children}</Config>
        </Compact>
      </div>
      <div style={{ flex: '0 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '6px' }}>
        <SourceLine />
        {s.showButtons && <ReviewButtons s={s} stacked />}
      </div>
    </div>
  );
}
