import type { CSSProperties } from 'react';
import { gmpStyle } from '../core/style.js';
import type { SpotlightSettings } from '../core/settings.js';

/** Font and text colour every layout's outer box shares. */
export function baseStyle(s: SpotlightSettings): CSSProperties {
  return {
    boxSizing: 'border-box',
    width: '100%',
    color: s.textColor,
    fontFamily: 'inherit',
    ...(s.font as CSSProperties | undefined),
  };
}

/** Soft, neutral, layered: lifts the panel off the page without a hard edge. */
export const FLOATING_SHADOW =
  '0 1px 2px rgba(16, 24, 24, 0.06), 0 8px 24px rgba(16, 24, 24, 0.10), 0 24px 56px rgba(16, 24, 24, 0.08)';
const BLUR = 'blur(16px) saturate(160%)';

/** The colour at the given opacity. Hex and rgb() are converted; anything else (Framer tokens) uses color-mix. */
export function translucent(color: string, alpha: number): string {
  const c = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (hex) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((x) => x + x).join('') : hex[1]!;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
  if (rgb) {
    const a = rgb[4] === undefined ? alpha : Math.round(Number(rgb[4]) * alpha * 1000) / 1000;
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  }
  return `color-mix(in srgb, ${c} ${Math.round(alpha * 100)}%, transparent)`;
}

/** The panel every layout but the plain buttons sits in. */
export function panelStyle(s: SpotlightSettings): CSSProperties {
  const radius = `${s.radius}px`;
  if (s.panel === 'flat') {
    return { background: s.surfaceColor, border: `1px solid ${s.borderColor}`, borderRadius: radius };
  }
  return {
    background: translucent(s.surfaceColor, 0.78),
    backdropFilter: BLUR,
    WebkitBackdropFilter: BLUR,
    border: `1px solid ${translucent(s.borderColor, 0.6)}`,
    borderRadius: radius,
    boxShadow: FLOATING_SHADOW,
  };
}

/** The red, green and blue of the first hex or rgb() colour in the value (so a token's fallback counts), or null. */
function readRgb(color: string): [number, number, number] | null {
  const hex = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(color);
  if (hex) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((x) => x + x).join('') : hex[1]!;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(color);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

/**
 * The colour scheme Google should draw in. Google colours its required "Google Maps" attribution for the
 * scheme, so it must follow the panel's surface, not the visitor's browser: a dark-mode browser would
 * otherwise get a white label on a light panel. A colour it can't read counts as light.
 */
export function surfaceScheme(surface: string): 'light' | 'dark' {
  const c = readRgb(surface);
  if (!c) return 'light';
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18 ? 'dark' : 'light';
}

/** Google's styling hooks for a box inside the panel: no border of its own, and see-through when floating. */
export function innerGmpStyle(s: SpotlightSettings): CSSProperties {
  return {
    ...(gmpStyle(s) as CSSProperties),
    colorScheme: surfaceScheme(s.surfaceColor),
    border: 'none',
    ...(s.panel === 'floating' ? { ['--gmp-mat-color-surface' as string]: 'transparent' } : {}),
  } as CSSProperties;
}
