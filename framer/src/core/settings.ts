export type Layout = 'map' | 'buttons' | 'badge' | 'compactCard' | 'compactStrip' | 'minimalStrip' | 'fullBox';

export const FREE_LAYOUTS: readonly Layout[] = ['map', 'buttons', 'badge'];
export const GOOGLE_LAYOUTS: readonly Layout[] = ['compactCard', 'compactStrip', 'minimalStrip', 'fullBox'];

/** Framer's ResponsiveImage control value. */
export interface LogoImage {
  src?: string;
  srcSet?: string;
  alt?: string;
}
export const PRO_LAYOUTS: readonly Layout[] = [...FREE_LAYOUTS, ...GOOGLE_LAYOUTS];

/** floating: a frosted, see-through panel with a soft shadow. flat: solid surface and border. */
export type Panel = 'floating' | 'flat';

export interface SpotlightSettings {
  apiKey: string;
  placeId: string;
  layout: Layout;
  primaryColor: string;
  textColor: string;
  surfaceColor: string;
  borderColor: string;
  font?: Record<string, string | number>;
  radius: number;
  seeAllLabel: string;
  leaveLabel: string;
  showButtons: boolean;
  mapHeight: number;
  /** Optional logo beside Google's box in the minimal strip. */
  logo?: LogoImage;
  /** Badge layout: the rating and review count the buyer copies from their Google listing (no API). */
  badgeRating: number;
  badgeCount: number;
  /** Badge layout: show the two buttons beside the rating, in one slim panel. */
  badgeButtons: boolean;
  /** Pro: the Polar licence key from the buyer's purchase. */
  licenceKey: string;
  panel: Panel;
}

export const DEFAULTS: Omit<SpotlightSettings, 'apiKey' | 'placeId' | 'licenceKey'> = {
  layout: 'buttons',
  primaryColor: '#008080',
  textColor: '#1E2828',
  surfaceColor: '#FFFFFF',
  borderColor: '#DDE2E2',
  radius: 12,
  seeAllLabel: 'See all reviews',
  leaveLabel: 'Leave a review',
  showButtons: true,
  mapHeight: 320,
  badgeRating: 0,
  badgeCount: 0,
  badgeButtons: false,
  panel: 'floating',
};

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const label = (v: unknown, fallback: string): string => text(v) || fallback;

/** Fills defaults and cleans pasted values (spaces, new lines, cleared labels). */
export function normalizeSettings(input: Partial<SpotlightSettings>): SpotlightSettings {
  const merged = { ...DEFAULTS, ...dropUndefined(input) };
  return {
    ...merged,
    apiKey: text(input.apiKey),
    placeId: text(input.placeId),
    licenceKey: text(input.licenceKey),
    seeAllLabel: label(input.seeAllLabel, DEFAULTS.seeAllLabel),
    leaveLabel: label(input.leaveLabel, DEFAULTS.leaveLabel),
    badgeRating: Math.round(Math.min(5, Math.max(0, finite(input.badgeRating))) * 10) / 10,
    badgeCount: Math.max(0, Math.floor(finite(input.badgeCount))),
    badgeButtons: input.badgeButtons === true,
    panel: input.panel === 'flat' ? 'flat' : 'floating',
  };
}

/** Layouts that call Google with the buyer's key. Buttons and the badge are plain links. */
export function needsKey(layout: Layout): boolean {
  return layout === 'map' || GOOGLE_LAYOUTS.includes(layout);
}

function dropUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function isPlausiblePlaceId(id: string): boolean {
  return /^[A-Za-z0-9_-]{16,}$/.test(id);
}

/** none: no licence check (Free, or no Polar organisation set). ok: valid, unconfirmed or still checking. */
export type LicenceState = 'none' | 'ok' | 'missing' | 'invalid';

export type RenderPlan =
  | { kind: 'nothing' }
  | { kind: 'preview'; layout: Layout; notes: string[] }
  | { kind: 'live'; layout: Layout };

export function planRender(
  s: SpotlightSettings,
  ctx: { isCanvas: boolean; googleFailed: boolean; allowed: readonly Layout[]; licence?: LicenceState },
): RenderPlan {
  const layout: Layout = ctx.allowed.includes(s.layout) ? s.layout : 'buttons';
  const licence = ctx.licence ?? 'none';
  const google = GOOGLE_LAYOUTS.includes(layout);

  if (ctx.isCanvas) {
    const notes: string[] = [];
    if (!s.apiKey && needsKey(layout)) notes.push('Add your Google API key');
    if (!s.placeId) notes.push('Add your place ID');
    else if (!isPlausiblePlaceId(s.placeId)) notes.push('This place ID looks wrong');
    if (google && licence === 'missing') notes.push('Add your licence key');
    if (google && licence === 'invalid') notes.push('This licence key isn’t valid');
    return { kind: 'preview', layout, notes };
  }

  if (!s.placeId) return { kind: 'nothing' };
  if (needsKey(layout) && !s.apiKey) return { kind: 'live', layout: 'buttons' };
  if (google && (ctx.googleFailed || licence === 'missing' || licence === 'invalid')) return { kind: 'live', layout: 'buttons' };
  return { kind: 'live', layout };
}
