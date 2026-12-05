// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_FAILURE_EVENT } from '../../framer/src/core/events.js';
import { KeyConflictError } from '../../framer/src/core/googleLoader.js';
import { PRO_LAYOUTS } from '../../framer/src/core/settings.js';
import { PRO_RENDERERS } from '../../framer/src/renderersPro.js';
import { ReviewSpotlight } from '../../framer/src/ReviewSpotlight.js';

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';
const settings = { apiKey: 'K', placeId: PLACE, layout: 'fullBox' as const };

afterEach(cleanup);

async function renderLive(loadGoogle: (key: string) => Promise<void>) {
  const view = render(
    <ReviewSpotlight
      settings={settings}
      isCanvas={false}
      allowed={PRO_LAYOUTS}
      renderers={PRO_RENDERERS}
      loadGoogle={loadGoogle}
    />,
  );
  await act(async () => {
    await Promise.resolve();
  });
  return view;
}

const google = (c: HTMLElement) => c.querySelector('gmp-place-details');
const linkCount = (c: HTMLElement) => c.querySelectorAll('a').length;

describe('ReviewSpotlight root', () => {
  it('root renders the preview in the canvas and never calls loadPlaces', () => {
    const loadGoogle = vi.fn(async () => {});
    const { container } = render(
      <ReviewSpotlight
        settings={settings}
        isCanvas
        allowed={PRO_LAYOUTS}
        renderers={PRO_RENDERERS}
        loadGoogle={loadGoogle}
      />,
    );
    expect(container.textContent).toContain('Placeholder: your real name and rating appear on the published site');
    expect(google(container)).toBeNull();
    expect(loadGoogle).not.toHaveBeenCalled();
  });

  it('root on the live site renders the Google layout after loadPlaces resolves', async () => {
    const loadGoogle = vi.fn(async () => {});
    const { container } = await renderLive(loadGoogle);
    expect(loadGoogle).toHaveBeenCalledWith('K');
    expect(google(container)).not.toBeNull();
    expect(container.textContent).not.toContain('Preview');
  });

  it('falls back to buttons when loadPlaces rejects', async () => {
    const { container } = await renderLive(async () => {
      throw new Error('refused');
    });
    expect(google(container)).toBeNull();
    expect(linkCount(container)).toBe(2);
  });

  it('falls back to buttons when the element fires gmp-error', async () => {
    const { container } = await renderLive(async () => {});
    act(() => {
      google(container)!.dispatchEvent(new Event('gmp-error'));
    });
    expect(google(container)).toBeNull();
    expect(linkCount(container)).toBe(2);
  });

  it('falls back to buttons when Google reports a refused key', async () => {
    const { container } = await renderLive(async () => {});
    expect(google(container)).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event(AUTH_FAILURE_EVENT));
    });
    expect(google(container)).toBeNull();
    expect(linkCount(container)).toBe(2);
  });

  it('KeyConflictError falls back to buttons', async () => {
    const { container } = await renderLive(async () => {
      throw new KeyConflictError();
    });
    expect(google(container)).toBeNull();
    expect(linkCount(container)).toBe(2);
  });

  it('a live page without a place ID renders nothing', () => {
    const { container } = render(
      <ReviewSpotlight settings={{ apiKey: 'K' }} isCanvas={false} allowed={PRO_LAYOUTS} renderers={PRO_RENDERERS} />,
    );
    expect(container.innerHTML).toBe('');
  });
});

describe('ReviewSpotlight licence check', () => {
  async function renderWithLicence(
    checkLicence: (key: string) => Promise<'valid' | 'invalid' | 'unknown'>,
    licenceKey = 'RSPRO-1',
  ) {
    const loadGoogle = vi.fn(async () => {});
    const view = render(
      <ReviewSpotlight
        settings={{ ...settings, licenceKey }}
        isCanvas={false}
        allowed={PRO_LAYOUTS}
        renderers={PRO_RENDERERS}
        loadGoogle={loadGoogle}
        checkLicence={checkLicence}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    return { ...view, loadGoogle };
  }

  it('a valid key shows the Google layout', async () => {
    const checkLicence = vi.fn(async () => 'valid' as const);
    const { container } = await renderWithLicence(checkLicence);
    expect(checkLicence).toHaveBeenCalledWith('RSPRO-1');
    expect(google(container)).not.toBeNull();
  });

  it('a key Polar rejects shows the review buttons instead', async () => {
    const { container } = await renderWithLicence(async () => 'invalid');
    expect(google(container)).toBeNull();
    expect(linkCount(container)).toBe(2);
  });

  it('when Polar can’t be reached, the check fails open', async () => {
    const { container } = await renderWithLicence(async () => 'unknown');
    expect(google(container)).not.toBeNull();
  });

  it('shows the Google layout while the check is still running, with no flash of buttons', async () => {
    const { container, loadGoogle } = await renderWithLicence(() => new Promise(() => {}));
    expect(google(container)).not.toBeNull();
    expect(loadGoogle).toHaveBeenCalled();
  });

  it('no key shows the buttons without asking Polar', async () => {
    const checkLicence = vi.fn(async () => 'valid' as const);
    const { container } = await renderWithLicence(checkLicence, '');
    expect(checkLicence).not.toHaveBeenCalled();
    expect(google(container)).toBeNull();
  });

  it('the canvas notes a rejected key', async () => {
    const view = render(
      <ReviewSpotlight
        settings={{ ...settings, licenceKey: 'BAD' }}
        isCanvas
        allowed={PRO_LAYOUTS}
        renderers={PRO_RENDERERS}
        checkLicence={async () => 'invalid'}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(view.container.textContent).toContain('This licence key isn’t valid');
  });
});
