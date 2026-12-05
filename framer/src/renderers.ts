import type { ComponentType } from 'react';
import type { Layout } from './core/settings.js';
import { MapEmbed } from './layouts/MapEmbed.js';
import { ReviewBadge } from './layouts/ReviewBadge.js';
import { ReviewButtons } from './layouts/ReviewButtons.js';
import type { LayoutProps } from './layouts/types.js';

export type Renderers = Partial<Record<Layout, ComponentType<LayoutProps>>> & {
  buttons: ComponentType<LayoutProps>;
};

/** Free: map, buttons and badge only, so the Free build carries no Google UI Kit code. */
export const FREE_RENDERERS: Renderers = { map: MapEmbed, buttons: ReviewButtons, badge: ReviewBadge };
