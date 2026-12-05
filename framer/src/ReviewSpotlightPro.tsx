import { addPropertyControls, RenderTarget } from 'framer';
import { controlsFor } from './controls.js';
import { loadPlaces } from './core/googleLoader.js';
import { PRO_LAYOUTS } from './core/settings.js';
import type { SpotlightSettings } from './core/settings.js';
import { currentHostname, isEditorView } from './editorView.js';
import { PRO_RENDERERS } from './renderersPro.js';
import { ReviewSpotlight } from './ReviewSpotlight.js';

/**
 * Review Spotlight Pro, for Google reviews. Map, review buttons, and Google’s compact card, strip and full reviews box.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ReviewSpotlightPro(props: Partial<SpotlightSettings>) {
  const target = RenderTarget.current();
  const isCanvas = isEditorView(target === RenderTarget.canvas || target === RenderTarget.thumbnail, currentHostname());
  return (
    <ReviewSpotlight settings={props} isCanvas={isCanvas} allowed={PRO_LAYOUTS} renderers={PRO_RENDERERS} loadGoogle={loadPlaces} />
  );
}

addPropertyControls(ReviewSpotlightPro, controlsFor(PRO_LAYOUTS));
