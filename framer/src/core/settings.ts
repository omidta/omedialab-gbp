export type Layout = 'map' | 'buttons' | 'compactCard' | 'compactStrip' | 'minimalStrip' | 'fullBox';

export const FREE_LAYOUTS: readonly Layout[] = ['map', 'buttons'];
export const GOOGLE_LAYOUTS: readonly Layout[] = ['compactCard', 'compactStrip', 'minimalStrip', 'fullBox'];

/** Framer's ResponsiveImage control value. */
export interface LogoImage {
  src?: string;
  srcSet?: string;
  alt?: string;
}
export const PRO_LAYOUTS: readonly Layout[] = [...FREE_LAYOUTS, ...GOOGLE_LAYOUTS];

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
}

export const DEFAULTS: Omit<SpotlightSettings, 'apiKey' | 'placeId'> = {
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
};

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const label = (v: unknown, fallback: string): string => text(v) || fallback;

/** Fills defaults and cleans pasted values (spaces, new lines, cleared labels). */
export function normalizeSettings(input: Partial<SpotlightSettings>): SpotlightSettings {
  const merged = { ...DEFAULTS, ...dropUndefined(input) };
  return {
    ...merged,
    apiKey: text(input.apiKey),
    placeId: text(input.placeId),
    seeAllLabel: label(input.seeAllLabel, DEFAULTS.seeAllLabel),
    leaveLabel: label(input.leaveLabel, DEFAULTS.leaveLabel),
  };
}

function dropUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function isPlausiblePlaceId(id: string): boolean {
  return /^[A-Za-z0-9_-]{16,}$/.test(id);
}

export type RenderPlan =
  | { kind: 'nothing' }
  | { kind: 'preview'; layout: Layout; notes: string[] }
  | { kind: 'live'; layout: Layout };

export function planRender(
  s: SpotlightSettings,
  ctx: { isCanvas: boolean; googleFailed: boolean; allowed: readonly Layout[] },
): RenderPlan {
  const layout: Layout = ctx.allowed.includes(s.layout) ? s.layout : 'buttons';

  if (ctx.isCanvas) {
    const notes: string[] = [];
    if (!s.apiKey) notes.push('Add your Google API key');
    if (!s.placeId) notes.push('Add your place ID');
    else if (!isPlausiblePlaceId(s.placeId)) notes.push('This place ID looks wrong');
    return { kind: 'preview', layout, notes };
  }

  if (!s.placeId) return { kind: 'nothing' };
  const needsKey = layout === 'map' || GOOGLE_LAYOUTS.includes(layout);
  if (needsKey && !s.apiKey) return { kind: 'live', layout: 'buttons' };
  if (GOOGLE_LAYOUTS.includes(layout) && ctx.googleFailed) return { kind: 'live', layout: 'buttons' };
  return { kind: 'live', layout };
}
