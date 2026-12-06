import type { SpotlightSettings } from '../core/settings.js';

export interface LayoutProps {
  s: SpotlightSettings;
  /** Called when Google's element reports an error (Google layouts only). */
  onError?: () => void;
}
