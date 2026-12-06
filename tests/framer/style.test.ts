import { describe, expect, it } from 'vitest';
import { normalizeSettings } from '../../framer/src/core/settings.js';
import { gmpStyle } from '../../framer/src/core/style.js';

describe('gmpStyle', () => {
  it('gmpStyle maps colours, font, border and radius', () => {
    const s = normalizeSettings({
      primaryColor: '#111111',
      surfaceColor: '#222222',
      textColor: '#333333',
      borderColor: '#444444',
      radius: 8,
      font: { fontFamily: '"Fira Sans", sans-serif', fontWeight: 400 },
    });
    expect(gmpStyle(s)).toEqual({
      '--gmp-mat-color-primary': '#111111',
      '--gmp-mat-color-surface': '#222222',
      '--gmp-mat-color-on-surface': '#333333',
      '--gmp-mat-font-family': '"Fira Sans", sans-serif',
      border: '1px solid #444444',
      borderRadius: '8px',
    });
  });

  it('gmpStyle leaves out the font variable when no font is set', () => {
    expect(gmpStyle(normalizeSettings({}))).not.toHaveProperty('--gmp-mat-font-family');
  });
});
