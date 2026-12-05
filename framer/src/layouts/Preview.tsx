import type { CSSProperties, ReactNode } from 'react';
import type { Layout, SpotlightSettings } from '../core/settings.js';
import { baseStyle } from './base.js';
import { ReviewButtons } from './ReviewButtons.js';

// Shown only in the Framer editor canvas. Draws the chosen layout with placeholder data,
// so buyers see their colours, font and corners without loading Google.

export const PREVIEW_LABEL = 'Preview: live Google data appears on the published site';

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
  const box: CSSProperties = {
    background: s.surfaceColor,
    border: `1px solid ${s.borderColor}`,
    borderRadius: `${s.radius}px`,
    padding: '20px 22px',
    boxSizing: 'border-box',
  };
  const buttons = s.showButtons ? <ReviewButtons s={s} /> : null;

  switch (layout) {
    case 'buttons':
      return <ReviewButtons s={s} />;
    case 'map':
      return (
        <div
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
            <Rating s={s} />
          </div>
        </div>
      );
    case 'compactCard':
      return (
        <Column>
          <div style={box}>
            <Name size={22} />
            <Rating s={s} />
            <Meta />
            <Attribution />
          </div>
          {buttons}
        </Column>
      );
    case 'compactStrip':
      return (
        <div style={{ ...box, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
          <div style={{ flex: '1 1 320px' }}>
            <Name size={18} />
            <Rating s={s} />
            <Attribution />
          </div>
          {buttons && <div style={{ flex: '0 1 400px' }}>{buttons}</div>}
        </div>
      );
    case 'fullBox':
      return (
        <Column>
          <div style={box}>
            <Name size={22} />
            <Rating s={s} />
            <Meta />
            {[1, 2].map((i) => (
              <div key={i} style={{ borderTop: `1px solid ${s.borderColor}`, marginTop: 14, paddingTop: 14 }}>
                <div style={{ fontWeight: 500 }}>Reviewer name</div>
                <Stars s={s} />
                <div style={{ fontSize: 14, opacity: 0.8 }}>Review text from Google appears here.</div>
              </div>
            ))}
            <Attribution />
          </div>
          {buttons}
        </Column>
      );
  }
}

function Column({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>{children}</div>;
}

function Name({ size }: { size: number }) {
  return <div style={{ fontSize: size, fontWeight: 500 }}>Business name</div>;
}

function Stars({ s }: { s: SpotlightSettings }) {
  return (
    <span style={{ color: s.primaryColor, letterSpacing: 1 }} aria-label="5 out of 5 stars">
      ★★★★★
    </span>
  );
}

function Rating({ s }: { s: SpotlightSettings }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 15, margin: '4px 0' }}>
      <span>4.9</span>
      <Stars s={s} />
      <span style={{ opacity: 0.75 }}>87 reviews</span>
    </div>
  );
}

function Meta() {
  return <div style={{ fontSize: 14, opacity: 0.75 }}>Category · Area</div>;
}

function Attribution() {
  return <div style={{ fontFamily: 'Roboto, Arial, sans-serif', fontSize: 12, color: '#5E5E5E', marginTop: 10 }}>Google Maps</div>;
}
