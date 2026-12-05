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
  it('Free entry offers only map and buttons in its layout control', () => {
    expect(layoutOptions(ReviewSpotlightFree)).toEqual(['map', 'buttons']);
  });

  it('Pro entry offers all six layouts', () => {
    expect(layoutOptions(ReviewSpotlightPro)).toEqual([
      'map', 'buttons', 'compactCard', 'compactStrip', 'minimalStrip', 'fullBox',
    ]);
  });

  it('Pro has a Logo image control shown only for the minimal strip; Free has none', () => {
    const logo = registeredControls.get(ReviewSpotlightPro)!.logo as { type: string; hidden: (p: object) => boolean };
    expect(logo.type).toBe('responsiveimage');
    expect(logo.hidden({ layout: 'minimalStrip' })).toBe(false);
    expect(logo.hidden({ layout: 'compactStrip' })).toBe(true);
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
