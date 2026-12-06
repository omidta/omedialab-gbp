import { useEffect, useRef } from 'react';
import { ERROR_EVENT, LOAD_EVENT } from '../core/elements.js';

/**
 * How long a Google box may stay empty before the component gives up and shows the buttons.
 * Google does not always send gmp-error: a script version that throws, or a blocked request, can
 * leave the box empty and silent. Longer than the loader's own 10-second timeout.
 */
export const RENDER_TIMEOUT_MS = 12_000;

/** Reports failure on the element the returned ref is attached to: Google's error event, or no load event in time. */
export function useGmpError(onError?: () => void) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !onError) return;
    const fail = () => onError();
    const timer = setTimeout(fail, RENDER_TIMEOUT_MS);
    const loaded = () => clearTimeout(timer);
    el.addEventListener(ERROR_EVENT, fail);
    el.addEventListener(LOAD_EVENT, loaded);
    return () => {
      clearTimeout(timer);
      el.removeEventListener(ERROR_EVENT, fail);
      el.removeEventListener(LOAD_EVENT, loaded);
    };
  }, [onError]);
  return ref;
}
