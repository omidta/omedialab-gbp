import { useCallback, useEffect, useState } from 'react';
import { AUTH_FAILURE_EVENT } from './core/events.js';
import { GOOGLE_LAYOUTS, normalizeSettings, planRender } from './core/settings.js';
import type { LicenceChecker, LicenceResult } from './core/licence.js';
import type { Layout, LicenceState, SpotlightSettings } from './core/settings.js';
import { Preview } from './layouts/Preview.js';
import type { Renderers } from './renderers.js';

interface Props {
  settings: Partial<SpotlightSettings>;
  isCanvas: boolean;
  allowed: readonly Layout[];
  renderers: Renderers;
  /** Loads Google's Places library. Only Pro passes it; Free has no Google layouts. */
  loadGoogle?: (apiKey: string) => Promise<void>;
  /** Checks the Pro licence key with Polar. Absent for Free, and for Pro until a Polar organisation is set. */
  checkLicence?: LicenceChecker;
}

export function ReviewSpotlight({ settings, isCanvas, allowed, renderers, loadGoogle, checkLicence }: Props) {
  const s = normalizeSettings(settings);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [licenceAnswer, setLicenceAnswer] = useState<{ key: string; result: LicenceResult } | null>(null);
  const licence = licenceState(s.licenceKey, checkLicence, licenceAnswer);
  const plan = planRender(s, { isCanvas, googleFailed: googleFailed || !loadGoogle, allowed, licence });

  // Ask Polar once per key; the checker caches the answer in the visitor's browser for a day.
  useEffect(() => {
    if (!checkLicence || !s.licenceKey) return;
    let active = true;
    const key = s.licenceKey;
    void checkLicence(key).then((result) => {
      if (active) setLicenceAnswer({ key, result });
    });
    return () => {
      active = false;
    };
  }, [checkLicence, s.licenceKey]);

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

/** Until Polar answers, and when it can't be reached, the key counts as fine (fail open). */
function licenceState(
  key: string,
  checkLicence: LicenceChecker | undefined,
  answer: { key: string; result: LicenceResult } | null,
): LicenceState {
  if (!checkLicence) return 'none';
  if (!key) return 'missing';
  return answer?.key === key && answer.result === 'invalid' ? 'invalid' : 'ok';
}
