import type { CSSProperties } from 'react';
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
