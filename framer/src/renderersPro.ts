import { CompactCard } from './layouts/CompactCard.js';
import { FullBox } from './layouts/FullBox.js';
import { FREE_RENDERERS } from './renderers.js';
import type { Renderers } from './renderers.js';

/** Pro: the free layouts plus Google's Places UI Kit boxes. Imported only by the Pro entry. */
export const PRO_RENDERERS: Renderers = {
  ...FREE_RENDERERS,
  compactCard: CompactCard,
  fullBox: FullBox,
};
