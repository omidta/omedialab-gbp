import type { ComponentType } from 'react';
import type { Layout } from './core/settings.js';
import { CompactCard } from './layouts/CompactCard.js';
import { CompactStrip } from './layouts/CompactStrip.js';
import { FullBox } from './layouts/FullBox.js';
import { MapEmbed } from './layouts/MapEmbed.js';
import { ReviewButtons } from './layouts/ReviewButtons.js';
import type { LayoutProps } from './layouts/types.js';

export type Renderers = Partial<Record<Layout, ComponentType<LayoutProps>>> & {
  buttons: ComponentType<LayoutProps>;
};

/** Free: map and buttons only, so the Free build carries no Google UI Kit code. */
export const FREE_RENDERERS: Renderers = { map: MapEmbed, buttons: ReviewButtons };

export const PRO_RENDERERS: Renderers = {
  map: MapEmbed,
  buttons: ReviewButtons,
  compactCard: CompactCard,
  compactStrip: CompactStrip,
  fullBox: FullBox,
};
