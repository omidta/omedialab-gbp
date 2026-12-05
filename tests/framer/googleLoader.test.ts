// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_FAILURE_EVENT } from '../../framer/src/core/events.js';
import { KeyConflictError, LOAD_TIMEOUT_MS, loadPlaces, resetLoaderForTests } from '../../framer/src/core/googleLoader.js';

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
  delete (window as unknown as { gm_authFailure?: unknown }).gm_authFailure;
  vi.useRealTimers();
});

describe('loadPlaces', () => {
  it('loads the script once for two calls', () => {
    void loadPlaces('K');
    void loadPlaces('K');
    expect(scripts()).toHaveLength(1);
    const src = scripts()[0]!.src;
    expect(src).toContain('key=K');
    // quarterly (v66) throws inside Google's places.js before any request; weekly works.
    expect(src).toContain('v=weekly');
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

  it('rejects when Google never calls back', async () => {
    vi.useFakeTimers();
    const p = loadPlaces('K');
    const check = expect(p).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS + 1);
    await check;
  });

  it('a refused key (gm_authFailure) announces the failure, keeps an existing handler, and later loads reject', async () => {
    const existing = vi.fn();
    (window as unknown as { gm_authFailure: () => void }).gm_authFailure = existing;
    const heard = vi.fn();
    window.addEventListener(AUTH_FAILURE_EVENT, heard);
    const p = loadPlaces('K');
    googleCallsBack();
    await p;
    (window as unknown as { gm_authFailure: () => void }).gm_authFailure();
    window.removeEventListener(AUTH_FAILURE_EVENT, heard);
    expect(existing).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledTimes(1);
    await expect(loadPlaces('K')).rejects.toThrow(/refused/);
  });
});
