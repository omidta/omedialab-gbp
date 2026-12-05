import type { CSSProperties } from 'react';
import type { Layout, SpotlightSettings } from '../core/settings.js';
import { baseStyle, panelStyle } from './base.js';
import { FULL_BOX_MAX_WIDTH } from './FullBox.js';
import { ReviewBadge } from './ReviewBadge.js';
import { ReviewButtons } from './ReviewButtons.js';

// Shown in the Framer editor canvas and Preview window. Draws the chosen layout with neutral
// placeholder data, so buyers see their colours, font and corners without loading Google, and no
// made-up rating can be mistaken for their own.

export const PREVIEW_LABEL = 'Placeholder: your real name and rating appear on the published site';
const PLACEHOLDER_STAR = '#B8C2C2';

const HELP: Record<string, string> = {
  'Add your Google API key': 'https://console.cloud.google.com/google/maps-apis/credentials',
  'Add your place ID': 'https://developers.google.com/maps/documentation/places/web-service/place-id',
  'This place ID looks wrong': 'https://developers.google.com/maps/documentation/places/web-service/place-id',
};

interface Props {
  s: SpotlightSettings;
  layout: Layout;
  notes: string[];
}

export function Preview({ s, layout, notes }: Props) {
  return (
    <div style={{ ...baseStyle(s), display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {notes.length > 0 && <SetupNotes notes={notes} />}
      <Drawing s={s} layout={layout} />
      <div style={{ fontSize: '12px', opacity: 0.7 }}>{PREVIEW_LABEL}</div>
    </div>
  );
}

function SetupNotes({ notes }: { notes: string[] }) {
  return (
    <div
      style={{
        border: '1px dashed #5B6666',
        borderRadius: '8px',
        padding: '10px 12px',
        fontSize: '13px',
        lineHeight: 1.5,
        background: '#F5F7F7',
        color: '#1E2828',
      }}
    >
      <strong>Review Spotlight setup</strong>
      <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
        {notes.map((n) => (
          <li key={n}>
            {n}
            {HELP[n] && (
              <>
                {' · '}
                <a href={HELP[n]} target="_blank" rel="noopener" style={{ color: '#006969' }}>
                  how
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Drawing({ s, layout }: { s: SpotlightSettings; layout: Layout }) {
  const box: CSSProperties = { ...panelStyle(s), padding: '20px 22px', boxSizing: 'border-box' };
  const panel = { 'data-rs-panel': s.panel };
  const buttons = s.showButtons ? <ReviewButtons s={s} /> : null;

  switch (layout) {
    case 'buttons':
      return <ReviewButtons s={s} />;
    case 'badge':
      return <ReviewBadge s={s} />;
    case 'map':
      return (
        <div
          {...panel}
          style={{
            ...box,
            height: `${s.mapHeight}px`,
            background: '#E8ECEC',
            position: 'relative',
            padding: 0,
          }}
        >
          <div style={{ position: 'absolute', left: 14, top: 14, background: '#FFFFFF', borderRadius: 6, padding: 12 }}>
            <Name size={15} />
            <Rating />
          </div>
        </div>
      );
    case 'compactCard':
      return (
        <div {...panel} style={{ ...box, display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <Name size={22} />
            <Rating />
            <Meta />
            <Attribution />
          </div>
          {buttons}
        </div>
      );
    case 'compactStrip':
      return (
        <div {...panel} style={{ ...box, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
          <div style={{ flex: '1 1 320px' }}>
            <Name size={18} />
            <Rating />
            <Attribution />
          </div>
          {buttons && <div style={{ flex: '0 1 400px' }}>{buttons}</div>}
        </div>
      );
    case 'minimalStrip':
      return (
        <div
          {...panel}
          style={{
            ...box,
            padding: '12px 14px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'stretch',
            justifyContent: 'space-between',
            gap: '8px 12px',
          }}
        >
          <div style={{ flex: '1 1 260px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            {s.logo?.src && (
              <img src={s.logo.src} alt={s.logo.alt ?? ''} style={{ height: 40, width: 'auto', maxWidth: 88, objectFit: 'contain' }} />
            )}
            <div>
              <Name size={17} />
              <Rating />
              <Attribution />
            </div>
          </div>
          {s.showButtons && (
            <div style={{ flex: '0 1 auto', display: 'flex' }}>
              <ReviewButtons s={s} inline />
            </div>
          )}
        </div>
      );
    case 'fullBox':
      return (
        <div
          {...panel}
          style={{ ...box, maxWidth: `${FULL_BOX_MAX_WIDTH}px`, display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div>
            <Name size={22} />
            <Rating />
            <Meta />
            {[1, 2].map((i) => (
              <div key={i} style={{ borderTop: `1px solid ${s.borderColor}`, marginTop: 14, paddingTop: 14 }}>
                <div style={{ fontWeight: 500 }}>Reviewer name</div>
                <Stars />
                <div style={{ fontSize: 14, opacity: 0.8 }}>Review text from Google appears here.</div>
              </div>
            ))}
            <Attribution />
          </div>
          {buttons}
        </div>
      );
  }
}

function Name({ size }: { size: number }) {
  return <div style={{ fontSize: size, fontWeight: 500 }}>Your business</div>;
}

function Stars() {
  return (
    <span style={{ color: PLACEHOLDER_STAR, letterSpacing: 1 }} aria-label="Placeholder stars">
      ★★★★★
    </span>
  );
}

function Rating() {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 15, margin: '4px 0' }}>
      <Stars />
      <span style={{ opacity: 0.75 }}>Rating from Google</span>
    </div>
  );
}

function Meta() {
  return <div style={{ fontSize: 14, opacity: 0.75 }}>Category · Area</div>;
}

function Attribution() {
  return <div style={{ fontFamily: 'Roboto, Arial, sans-serif', fontSize: 12, color: '#5E5E5E', marginTop: 10 }}>Google Maps</div>;
}
