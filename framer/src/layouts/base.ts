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

/** Google's styling hooks for a box inside the panel: no border of its own, and see-through when floating. */
export function innerGmpStyle(s: SpotlightSettings): CSSProperties {
  return {
    ...(gmpStyle(s) as CSSProperties),
    border: 'none',
    ...(s.panel === 'floating' ? { ['--gmp-mat-color-surface' as string]: 'transparent' } : {}),
  } as CSSProperties;
}
