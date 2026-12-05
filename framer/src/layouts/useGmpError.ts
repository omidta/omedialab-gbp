import { useEffect, useRef } from 'react';
import { ERROR_EVENT } from '../core/elements.js';

/** Listens for Google's error event on the element the returned ref is attached to. */
export function useGmpError(onError?: () => void) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !onError) return;
    const handler = () => onError();
    el.addEventListener(ERROR_EVENT, handler);
    return () => el.removeEventListener(ERROR_EVENT, handler);
  }, [onError]);
  return ref;
}
