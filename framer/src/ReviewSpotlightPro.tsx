import { addPropertyControls, RenderTarget } from 'framer';
import { controlsFor } from './controls.js';
import { loadPlaces } from './core/googleLoader.js';
import { checkLicence } from './core/licence.js';
import { PRO_LAYOUTS } from './core/settings.js';
import type { SpotlightSettings } from './core/settings.js';
import { currentHostname, isEditorView } from './editorView.js';
import { PRO_RENDERERS } from './renderersPro.js';
import { ReviewSpotlight } from './ReviewSpotlight.js';

/**
 * Review Spotlight Pro, for Google reviews. Everything in Free, plus Google’s compact card, strips and full reviews box. Needs a licence key.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ReviewSpotlightPro(props: Partial<SpotlightSettings>) {
  const target = RenderTarget.current();
  const isCanvas = isEditorView(target === RenderTarget.canvas || target === RenderTarget.thumbnail, currentHostname());
  return (
    <ReviewSpotlight
      settings={props}
      isCanvas={isCanvas}
      allowed={PRO_LAYOUTS}
      renderers={PRO_RENDERERS}
      loadGoogle={loadPlaces}
      checkLicence={checkLicence}
    />
  );
}

addPropertyControls(ReviewSpotlightPro, controlsFor(PRO_LAYOUTS));
