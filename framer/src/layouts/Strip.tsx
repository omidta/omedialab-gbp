import type { CSSProperties, ReactNode } from 'react';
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

/** A side cell of the strip: grows from nothing, as much as the other side, never below its content. */
export const SIDE_CELL: CSSProperties = { flex: '1 1 0px', display: 'flex' };

/**
 * Once the strip is too narrow for one row (each part on its own line), the buttons line up on the left
 * with the logo and Google's box instead of sitting alone on the right.
 */
const NARROW_CSS = '@container (max-width: 560px){.rs-strip-end{align-items:flex-start !important}}';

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
 * The strip both strip layouts share: an optional logo on the left (in place of Google's photo), Google's
 * compact box asked for only the given content in the centre, then the two buttons stacked on the right.
 * The row wraps on narrow screens, keeping everything inside the same panel.
 */
export function Strip({ s, onError, boxWidth, children }: StripProps) {
  const ref = useGmpError(onError);
  const logo = s.logo?.src;
  return (
    <>
      <style>{NARROW_CSS}</style>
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
          gap: '12px',
          padding: '8px 12px 8px 16px',
          overflow: 'hidden',
          containerType: 'inline-size',
        }}
      >
        {/* The two side cells share the spare room equally, so Google's box stays centred, logo or not. */}
        <div style={{ ...SIDE_CELL, justifyContent: 'flex-start', alignItems: 'center' }}>
          {logo && (
            <img
              src={logo}
              srcSet={s.logo?.srcSet}
              alt={s.logo?.alt ?? ''}
              style={{ height: '40px', width: 'auto', maxWidth: '88px', objectFit: 'contain', flex: 'none' }}
            />
          )}
        </div>
        <Compact
          ref={ref}
          data-google-element=""
          orientation="horizontal"
          style={{ ...innerGmpStyle(s), flex: '0 1 auto', width: `${boxWidth}px`, maxWidth: '100%', minWidth: 0 }}
        >
          <Request place={s.placeId} />
          <Config>{children}</Config>
        </Compact>
        <div
          className="rs-strip-end"
          style={{ ...SIDE_CELL, flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', gap: '6px' }}
        >
          <SourceLine />
          {s.showButtons && <ReviewButtons s={s} stacked />}
        </div>
      </div>
    </>
  );
}
