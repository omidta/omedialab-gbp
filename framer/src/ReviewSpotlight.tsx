import { useCallback, useEffect, useState } from 'react';
import { AUTH_FAILURE_EVENT } from './core/events.js';
import { GOOGLE_LAYOUTS, normalizeSettings, planRender } from './core/settings.js';
import type { Layout, SpotlightSettings } from './core/settings.js';
import { Preview } from './layouts/Preview.js';
import type { Renderers } from './renderers.js';

interface Props {
  settings: Partial<SpotlightSettings>;
  isCanvas: boolean;
  allowed: readonly Layout[];
  renderers: Renderers;
  /** Loads Google's Places library. Only Pro passes it; Free has no Google layouts. */
  loadGoogle?: (apiKey: string) => Promise<void>;
}

export function ReviewSpotlight({ settings, isCanvas, allowed, renderers, loadGoogle }: Props) {
  const s = normalizeSettings(settings);
  const [googleFailed, setGoogleFailed] = useState(false);
  const plan = planRender(s, { isCanvas, googleFailed: googleFailed || !loadGoogle, allowed });
  const wantsGoogle = plan.kind === 'live' && GOOGLE_LAYOUTS.includes(plan.layout);

  useEffect(() => {
    if (!wantsGoogle || !loadGoogle) return;
    let active = true;
    loadGoogle(s.apiKey).catch(() => {
      if (active) setGoogleFailed(true);
    });
    return () => {
      active = false;
    };
  }, [wantsGoogle, loadGoogle, s.apiKey]);

  // Google refused the key after loading (gm_authFailure): its boxes would stay blank, so show buttons.
  useEffect(() => {
    if (!wantsGoogle) return;
    const handler = () => setGoogleFailed(true);
    window.addEventListener(AUTH_FAILURE_EVENT, handler);
    return () => window.removeEventListener(AUTH_FAILURE_EVENT, handler);
  }, [wantsGoogle]);

  // A new key or place ID gets a fresh try.
  useEffect(() => setGoogleFailed(false), [s.apiKey, s.placeId]);

  const onError = useCallback(() => setGoogleFailed(true), []);

  if (plan.kind === 'nothing') return null;
  if (plan.kind === 'preview') return <Preview s={s} layout={plan.layout} notes={plan.notes} />;
  const Layout = renderers[plan.layout] ?? renderers.buttons;
  return <Layout s={s} onError={onError} />;
}
