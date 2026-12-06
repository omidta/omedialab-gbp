// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { registeredControls, setRenderTarget } from 'framer';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../framer/src/core/googleLoader.js', () => ({
  loadPlaces: vi.fn(async () => {}),
  KeyConflictError: class extends Error {},
}));

const { loadPlaces } = await import('../../framer/src/core/googleLoader.js');
const { default: ReviewSpotlightFree } = await import('../../framer/src/ReviewSpotlightFree.js');
const { default: ReviewSpotlightPro } = await import('../../framer/src/ReviewSpotlightPro.js');

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

afterEach(() => {
  cleanup();
  vi.mocked(loadPlaces).mockClear();
  setRenderTarget('PREVIEW');
});

function layoutOptions(component: unknown): unknown {
  const controls = registeredControls.get(component) as Record<string, { options?: unknown }>;
  return controls.layout?.options;
}

describe('Framer entries', () => {
  it('Free entry offers map, buttons and the badge in its layout control', () => {
    expect(layoutOptions(ReviewSpotlightFree)).toEqual(['map', 'buttons', 'badge']);
  });

  it('both tiers have rating and count controls shown only for the badge', () => {
    for (const C of [ReviewSpotlightFree, ReviewSpotlightPro]) {
      const controls = registeredControls.get(C) as Record<string, { type: string; max?: number; hidden: (p: object) => boolean }>;
      expect(controls.badgeRating!.max).toBe(5);
      for (const k of ['badgeRating', 'badgeCount']) {
        expect(controls[k]!.type).toBe('number');
        expect(controls[k]!.hidden({ layout: 'badge' })).toBe(false);
        expect(controls[k]!.hidden({ layout: 'buttons' })).toBe(true);
      }
    }
  });

  it('both tiers have a Buttons switch for the badge, off by default, shown only for the badge', () => {
    for (const C of [ReviewSpotlightFree, ReviewSpotlightPro]) {
      const c = (registeredControls.get(C) as Record<string, { type: string; title: string; defaultValue: unknown; hidden: (p: object) => boolean }>).badgeButtons!;
      expect(c.type).toBe('boolean');
      expect(c.title).toBe('Buttons');
      expect(c.defaultValue).toBe(false);
      expect(c.hidden({ layout: 'badge' })).toBe(false);
      expect(c.hidden({ layout: 'map' })).toBe(true);
    }
  });

  it('Free renders the one-line badge strip, rating and both buttons, when the switch is on', () => {
    const { container } = render(<ReviewSpotlightFree placeId={PLACE} layout="badge" badgeRating={4.9} badgeCount={87} badgeButtons />);
    expect(container.querySelectorAll('a')).toHaveLength(3);
    expect(loadPlaces).not.toHaveBeenCalled();
  });

  it('Pro entry offers all seven layouts', () => {
    expect(layoutOptions(ReviewSpotlightPro)).toEqual([
      'map', 'buttons', 'badge', 'compactCard', 'compactStrip', 'minimalStrip', 'fullBox',
    ]);
  });

  it('Free renders the badge on the live site without a key and without loading Google', () => {
    const { container } = render(<ReviewSpotlightFree placeId={PLACE} layout="badge" badgeRating={4.9} badgeCount={87} />);
    expect(container.querySelector('a')!.getAttribute('aria-label')).toBe('Rated 4.9 out of 5 from 87 reviews on Google');
    expect(loadPlaces).not.toHaveBeenCalled();
  });

  it('Pro has a Logo image control shown only for the two strips; Free has none', () => {
    const logo = registeredControls.get(ReviewSpotlightPro)!.logo as { type: string; hidden: (p: object) => boolean };
    expect(logo.type).toBe('responsiveimage');
    expect(logo.hidden({ layout: 'minimalStrip' })).toBe(false);
    expect(logo.hidden({ layout: 'compactStrip' })).toBe(false);
    expect(logo.hidden({ layout: 'compactCard' })).toBe(true);
    expect(logo.hidden({})).toBe(true);
    expect(registeredControls.get(ReviewSpotlightFree)).not.toHaveProperty('logo');
  });

  it('Free has no showButtons control; Pro does', () => {
    expect(registeredControls.get(ReviewSpotlightFree)).not.toHaveProperty('showButtons');
    expect(registeredControls.get(ReviewSpotlightPro)).toHaveProperty('showButtons');
  });

  it('thumbnail counts as canvas', () => {
    setRenderTarget('THUMBNAIL');
    const { container } = render(<ReviewSpotlightPro apiKey="K" placeId={PLACE} layout="fullBox" />);
    expect(container.textContent).toContain('Placeholder: your real name and rating appear on the published site');
    expect(loadPlaces).not.toHaveBeenCalled();
  });

  it('canvas renders the preview and makes no Google load', () => {
    setRenderTarget('CANVAS');
    const { container } = render(<ReviewSpotlightPro apiKey="K" placeId={PLACE} layout="compactCard" />);
    expect(container.textContent).toContain('Placeholder');
    expect(loadPlaces).not.toHaveBeenCalled();
  });

  it('preview mode off framercanvas.com (the published site) behaves like the live site', async () => {
    setRenderTarget('PREVIEW');
    const { container } = render(<ReviewSpotlightPro apiKey="K" placeId={PLACE} layout="fullBox" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(loadPlaces).toHaveBeenCalledWith('K');
    expect(container.querySelector('gmp-place-details')).not.toBeNull();
  });

  it('Free given a Pro layout renders buttons on the live site', () => {
    const { container } = render(
      <ReviewSpotlightFree apiKey="K" placeId={PLACE} layout={'fullBox' as 'map'} />,
    );
    expect(container.querySelector('gmp-place-details')).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(2);
  });
});

describe('panel control', () => {
  it('both tiers offer Floating or Flat, Floating by default, hidden for the plain buttons', () => {
    for (const C of [ReviewSpotlightFree, ReviewSpotlightPro]) {
      const c = registeredControls.get(C)!.panel as {
        type: string;
        options: string[];
        optionTitles: string[];
        defaultValue: string;
        hidden: (p: object) => boolean;
      };
      expect(c.type).toBe('enum');
      expect(c.options).toEqual(['floating', 'flat']);
      expect(c.optionTitles).toEqual(['Floating', 'Flat']);
      expect(c.defaultValue).toBe('floating');
      expect(c.hidden({ layout: 'buttons' })).toBe(true);
      expect(c.hidden({})).toBe(true);
      expect(c.hidden({ layout: 'badge' })).toBe(false);
    }
  });
});

describe('licence key control', () => {
  it('Pro has a Licence key control; Free has none', () => {
    const control = registeredControls.get(ReviewSpotlightPro)!.licenceKey as { type: string; title: string };
    expect(control.type).toBe('string');
    expect(control.title).toBe('Licence key');
    expect(registeredControls.get(ReviewSpotlightFree)).not.toHaveProperty('licenceKey');
  });
});
