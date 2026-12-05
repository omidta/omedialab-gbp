// Framer reports its Preview window and the published site as the same render target (preview),
// so the host tells them apart: Framer serves Preview from *.framercanvas.com, never a published site.
const EDITOR_PREVIEW_HOST = /(^|\.)framercanvas\.com$/i;

/**
 * True in the editor canvas and thumbnails (`onCanvas`) and in Framer’s Preview window:
 * the places that show the placeholder instead of loading Google.
 */
export function isEditorView(onCanvas: boolean, hostname: string): boolean {
  return onCanvas || EDITOR_PREVIEW_HOST.test(hostname);
}

/** The current hostname, or '' where there is no window (server rendering). */
export function currentHostname(): string {
  return typeof window === 'undefined' ? '' : window.location.hostname;
}
