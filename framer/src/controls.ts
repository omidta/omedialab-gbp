import { ControlType } from 'framer';
import { DEFAULTS, GOOGLE_LAYOUTS } from './core/settings.js';
import type { Layout } from './core/settings.js';

const LAYOUT_TITLES: Record<Layout, string> = {
  map: 'Map',
  buttons: 'Buttons',
  badge: 'Rating badge (no API)',
  compactCard: 'Compact card',
  compactStrip: 'Compact strip',
  minimalStrip: 'Minimal strip',
  fullBox: 'Full box',
};

const KEY_HELP =
  'A browser key restricted to your domain. [Create one](https://console.cloud.google.com/google/maps-apis/credentials)';
const PLACE_HELP =
  'Find it with [Google’s Place ID Finder](https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder)';

type Props = { layout?: Layout };

/** Framer property controls for a component offering the given layouts. */
export function controlsFor(allowed: readonly Layout[]): Record<string, unknown> {
  const controls: Record<string, unknown> = {
    apiKey: { type: ControlType.String, title: 'Google API key', placeholder: 'AIza…', description: KEY_HELP },
    placeId: { type: ControlType.String, title: 'Place ID', placeholder: 'ChIJ…', description: PLACE_HELP },
    layout: {
      type: ControlType.Enum,
      title: 'Layout',
      options: [...allowed],
      optionTitles: allowed.map((l) => LAYOUT_TITLES[l]),
      defaultValue: DEFAULTS.layout,
    },
    primaryColor: { type: ControlType.Color, title: 'Primary', defaultValue: DEFAULTS.primaryColor },
    textColor: { type: ControlType.Color, title: 'Text', defaultValue: DEFAULTS.textColor },
    surfaceColor: { type: ControlType.Color, title: 'Surface', defaultValue: DEFAULTS.surfaceColor },
    borderColor: { type: ControlType.Color, title: 'Border', defaultValue: DEFAULTS.borderColor },
    font: { type: ControlType.Font, title: 'Font', controls: 'extended' },
    radius: { type: ControlType.Number, title: 'Radius', min: 0, max: 40, unit: 'px', defaultValue: DEFAULTS.radius },
    seeAllLabel: { type: ControlType.String, title: 'See-all label', defaultValue: DEFAULTS.seeAllLabel },
    leaveLabel: { type: ControlType.String, title: 'Review label', defaultValue: DEFAULTS.leaveLabel },
    panel: {
      type: ControlType.Enum,
      title: 'Panel',
      options: ['floating', 'flat'],
      optionTitles: ['Floating', 'Flat'],
      displaySegmentedControl: true,
      defaultValue: DEFAULTS.panel,
      description: 'Floating: frosted, see-through, with a soft shadow. Flat: solid surface and border.',
      hidden: (p: Props) => (p.layout ?? DEFAULTS.layout) === 'buttons',
    },
  };
  if (allowed.some((l) => GOOGLE_LAYOUTS.includes(l))) {
    controls.licenceKey = {
      type: ControlType.String,
      title: 'Licence key',
      placeholder: 'RSPRO-…',
      description: 'From your purchase confirmation email. One licence covers one website.',
    };
    controls.showButtons = {
      type: ControlType.Boolean,
      title: 'Buttons',
      defaultValue: DEFAULTS.showButtons,
      hidden: (p: Props) => !GOOGLE_LAYOUTS.includes(p.layout ?? DEFAULTS.layout),
    };
  }
  if (allowed.includes('minimalStrip')) {
    controls.logo = {
      type: ControlType.ResponsiveImage,
      title: 'Logo',
      description: 'Optional. Shows beside Google’s box in the two strips, in place of Google’s photo; the “Google Maps” logo stays.',
      hidden: (p: Props) => !['minimalStrip', 'compactStrip'].includes(p.layout ?? DEFAULTS.layout),
    };
  }
  const notBadge = (p: Props) => (p.layout ?? DEFAULTS.layout) !== 'badge';
  controls.badgeRating = {
    type: ControlType.Number,
    title: 'Rating',
    min: 0,
    max: 5,
    step: 0.1,
    displayStepper: true,
    defaultValue: DEFAULTS.badgeRating,
    description: 'Copy it from your Google listing, and update it when it changes.',
    hidden: notBadge,
  };
  controls.badgeCount = {
    type: ControlType.Number,
    title: 'Reviews',
    min: 0,
    step: 1,
    displayStepper: true,
    defaultValue: DEFAULTS.badgeCount,
    hidden: notBadge,
  };
  controls.badgeButtons = {
    type: ControlType.Boolean,
    title: 'Buttons',
    defaultValue: DEFAULTS.badgeButtons,
    description: 'Adds “Leave a review” and “See all reviews” beside the rating, in one line.',
    hidden: notBadge,
  };
  controls.mapHeight = {
    type: ControlType.Number,
    title: 'Map height',
    min: 160,
    max: 800,
    unit: 'px',
    defaultValue: DEFAULTS.mapHeight,
    hidden: (p: Props) => (p.layout ?? DEFAULTS.layout) !== 'map',
  };
  return controls;
}
