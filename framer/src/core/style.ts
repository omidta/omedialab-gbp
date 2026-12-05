import type { SpotlightSettings } from './settings.js';

/** Maps the settings onto the styling hooks Google's Places UI Kit elements support. */
export function gmpStyle(s: SpotlightSettings): Record<string, string> {
  const style: Record<string, string> = {
    '--gmp-mat-color-primary': s.primaryColor,
    '--gmp-mat-color-surface': s.surfaceColor,
    '--gmp-mat-color-on-surface': s.textColor,
  };
  const family = s.font?.fontFamily;
  if (typeof family === 'string' && family) style['--gmp-mat-font-family'] = family;
  style.border = `1px solid ${s.borderColor}`;
  style.borderRadius = `${s.radius}px`;
  return style;
}
