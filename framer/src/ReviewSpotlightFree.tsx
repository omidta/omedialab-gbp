import { addPropertyControls, RenderTarget } from 'framer';
import { controlsFor } from './controls.js';
import { FREE_LAYOUTS } from './core/settings.js';
import type { SpotlightSettings } from './core/settings.js';
import { currentHostname, isEditorView } from './editorView.js';
import { FREE_RENDERERS } from './renderers.js';
import { ReviewSpotlight } from './ReviewSpotlight.js';

/**
 * Review Spotlight Free, for Google reviews. Map, review buttons and a rating badge. Pro adds Google’s compact boxes and full reviews box.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ReviewSpotlightFree(props: Partial<SpotlightSettings>) {
  const target = RenderTarget.current();
  const isCanvas = isEditorView(target === RenderTarget.canvas || target === RenderTarget.thumbnail, currentHostname());
  return (
    <ReviewSpotlight settings={props} isCanvas={isCanvas} allowed={FREE_LAYOUTS} renderers={FREE_RENDERERS} />
  );
}

addPropertyControls(ReviewSpotlightFree, controlsFor(FREE_LAYOUTS));
