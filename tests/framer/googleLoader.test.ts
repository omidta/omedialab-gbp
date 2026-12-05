// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyConflictError, loadPlaces, resetLoaderForTests } from '../../framer/src/core/googleLoader.js';

const SCRIPT = 'script[src^="https://maps.googleapis.com/maps/api/js"]';

function scripts(): HTMLScriptElement[] {
  return [...document.querySelectorAll<HTMLScriptElement>(SCRIPT)];
}

/** Plays Google's part: defines google.maps.importLibrary and runs the callback named in the script URL. */
function googleCallsBack(importLibrary = vi.fn(async () => ({}))) {
  const src = new URL(scripts()[0]!.src);
  const name = src.searchParams.get('callback')!;
  (window as unknown as { google: unknown }).google = { maps: { importLibrary } };
  (window as unknown as Record<string, () => void>)[name]!();
  return importLibrary;
}

afterEach(() => {
  resetLoaderForTests();
  document.head.innerHTML = '';
  delete (window as unknown as { google?: unknown }).google;
});

describe('loadPlaces', () => {
  it('loads the script once for two calls', () => {
    void loadPlaces('K');
    void loadPlaces('K');
    expect(scripts()).toHaveLength(1);
    const src = scripts()[0]!.src;
    expect(src).toContain('key=K');
    expect(src).toContain('v=quarterly');
    expect(src).toContain('libraries=places');
  });

  it('a second, different key rejects with KeyConflictError', async () => {
    void loadPlaces('K');
    await expect(loadPlaces('OTHER')).rejects.toBeInstanceOf(KeyConflictError);
    expect(scripts()).toHaveLength(1);
  });

  it('a script error rejects', async () => {
    const p = loadPlaces('K');
    scripts()[0]!.dispatchEvent(new Event('error'));
    await expect(p).rejects.toThrow();
  });

  it('a failed load can be retried', async () => {
    const p = loadPlaces('K');
    scripts()[0]!.dispatchEvent(new Event('error'));
    await expect(p).rejects.toThrow();
    void loadPlaces('K');
    expect(scripts()).toHaveLength(1);
  });

  it('resolves after Google calls back', async () => {
    const p = loadPlaces('K');
    const importLibrary = googleCallsBack();
    await expect(p).resolves.toBeUndefined();
    expect(importLibrary).toHaveBeenCalledWith('places');
  });
});
