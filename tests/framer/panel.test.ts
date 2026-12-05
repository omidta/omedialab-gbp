import { describe, expect, it } from 'vitest';
import { normalizeSettings } from '../../framer/src/core/settings.js';
import { FLOATING_SHADOW, innerGmpStyle, panelStyle, translucent } from '../../framer/src/layouts/base.js';

const s = normalizeSettings({ surfaceColor: '#FFFFFF', borderColor: '#DDE2E2', radius: 10 });

describe('translucent', () => {
  it('turns hex and rgb colours into rgba with the given opacity', () => {
    expect(translucent('#FFFFFF', 0.8)).toBe('rgba(255, 255, 255, 0.8)');
    expect(translucent('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(translucent('rgb(0, 128, 128)', 0.25)).toBe('rgba(0, 128, 128, 0.25)');
    expect(translucent('rgba(0, 128, 128, 0.5)', 0.5)).toBe('rgba(0, 128, 128, 0.25)');
  });

  it('falls back to color-mix for colours it cannot read, such as Framer colour tokens', () => {
    expect(translucent('var(--token-abc, rgb(1, 2, 3))', 0.8)).toBe(
      'color-mix(in srgb, var(--token-abc, rgb(1, 2, 3)) 80%, transparent)',
    );
  });
});

describe('panelStyle', () => {
  it('floating: see-through surface, background blur, soft layered shadow', () => {
    const p = panelStyle({ ...s, panel: 'floating' });
    expect(p.background).toBe('rgba(255, 255, 255, 0.78)');
    expect(p.backdropFilter).toBe('blur(16px) saturate(160%)');
    expect(p.WebkitBackdropFilter).toBe('blur(16px) saturate(160%)');
    expect(p.boxShadow).toBe(FLOATING_SHADOW);
    expect(p.border).toBe('1px solid rgba(221, 226, 226, 0.6)');
    expect(p.borderRadius).toBe('10px');
  });

  it('flat: solid surface and border, no blur or shadow', () => {
    const p = panelStyle({ ...s, panel: 'flat' });
    expect(p.background).toBe('#FFFFFF');
    expect(p.border).toBe('1px solid #DDE2E2');
    expect(p.borderRadius).toBe('10px');
    expect(p.boxShadow).toBeUndefined();
    expect(p.backdropFilter).toBeUndefined();
  });
});

describe('innerGmpStyle colour scheme', () => {
  // Google draws its "Google Maps" attribution white in a dark scheme. A visitor whose browser is in dark
  // mode would get a white label on a light panel, so the scheme follows the panel, not the browser.
  it('is light on a light surface and dark on a dark one, whatever the browser prefers', () => {
    expect(innerGmpStyle({ ...s, surfaceColor: '#FFFFFF' }).colorScheme).toBe('light');
    expect(innerGmpStyle({ ...s, surfaceColor: '#F5F7F7' }).colorScheme).toBe('light');
    expect(innerGmpStyle({ ...s, surfaceColor: '#1E2828' }).colorScheme).toBe('dark');
    expect(innerGmpStyle({ ...s, surfaceColor: 'rgb(10, 20, 30)' }).colorScheme).toBe('dark');
  });

  it('reads the fallback colour of a Framer token, and assumes light when there is none', () => {
    expect(innerGmpStyle({ ...s, surfaceColor: 'var(--token-abc, rgb(18, 18, 18))' }).colorScheme).toBe('dark');
    expect(innerGmpStyle({ ...s, surfaceColor: 'var(--token-abc, #FAFAFA)' }).colorScheme).toBe('light');
    expect(innerGmpStyle({ ...s, surfaceColor: 'var(--token-abc)' }).colorScheme).toBe('light');
  });
});
