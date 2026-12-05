// Loads Google's Maps JavaScript API once per page, then the Places library.
// Several Review Spotlight components on one page share this load; the first key wins.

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

export function loadPlaces(apiKey: string): Promise<void> {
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
  if (!w.google?.maps?.importLibrary) await addScript(w, apiKey);
  const importLibrary = w.google?.maps?.importLibrary;
  if (!importLibrary) throw new Error('Google Maps did not start');
  await importLibrary('places');
}

function addScript(w: GoogleWindow, apiKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const callback = `__reviewSpotlightReady${++counter}`;
    w[callback] = () => {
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
      delete w[callback];
      script.remove();
      reject(new Error('Google Maps script failed to load'));
    });
    document.head.appendChild(script);
  });
}

export function resetLoaderForTests(): void {
  pending = undefined;
  loadedKey = undefined;
}
