// Loads Google's Maps JavaScript API once per page, then the Places library.
// Several Review Spotlight components on one page share this load; the first key wins.
import { AUTH_FAILURE_EVENT } from './events.js';

/** How long to wait for Google's callback before giving up and showing buttons. */
export const LOAD_TIMEOUT_MS = 10_000;

export class KeyConflictError extends Error {
  constructor() {
    super('Another component on this page already loaded Google with a different API key');
    this.name = 'KeyConflictError';
  }
}

type GoogleWindow = Window & {
  google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } };
} & Record<string, unknown>;

let pending: Promise<void> | undefined;
let loadedKey: string | undefined;
let counter = 0;
let authFailed = false;
let hookInstalled = false;

export function loadPlaces(apiKey: string): Promise<void> {
  if (authFailed) return Promise.reject(new Error('Google refused the API key on this page'));
  if (pending) {
    return loadedKey === apiKey ? pending : Promise.reject(new KeyConflictError());
  }
  loadedKey = apiKey;
  pending = start(apiKey).catch((err: unknown) => {
    pending = undefined;
    loadedKey = undefined;
    throw err;
  });
  return pending;
}

async function start(apiKey: string): Promise<void> {
  const w = window as unknown as GoogleWindow;
  installAuthFailureHook(w);
  if (!w.google?.maps?.importLibrary) await addScript(w, apiKey);
  const importLibrary = w.google?.maps?.importLibrary;
  if (!importLibrary) throw new Error('Google Maps did not start');
  await importLibrary('places');
}

/**
 * Google reports a refused key (domain not allowed, API not enabled) by calling window.gm_authFailure,
 * not as a script error. Chain any handler the site already set, then tell every component.
 */
function installAuthFailureHook(w: GoogleWindow): void {
  if (hookInstalled) return;
  hookInstalled = true;
  const previous = w.gm_authFailure;
  w.gm_authFailure = () => {
    authFailed = true;
    if (typeof previous === 'function') previous();
    w.dispatchEvent(new Event(AUTH_FAILURE_EVENT));
  };
}

function addScript(w: GoogleWindow, apiKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const callback = `__reviewSpotlightReady${++counter}`;
    const timer = setTimeout(() => {
      delete w[callback];
      reject(new Error('Google Maps timed out'));
    }, LOAD_TIMEOUT_MS);
    w[callback] = () => {
      clearTimeout(timer);
      delete w[callback];
      resolve();
    };
    const params = new URLSearchParams({
      key: apiKey,
      v: 'quarterly',
      libraries: 'places',
      loading: 'async',
      callback,
    });
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.addEventListener('error', () => {
      clearTimeout(timer);
      delete w[callback];
      script.remove();
      reject(new Error('Google Maps script failed to load'));
    });
    document.head.appendChild(script);
  });
}

export function resetLoaderForTests(): void {
  authFailed = false;
  hookInstalled = false;
  pending = undefined;
  loadedKey = undefined;
}
