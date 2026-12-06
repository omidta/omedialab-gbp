import { describe, expect, it } from 'vitest';
import {
  DEFAULTS,
  FREE_LAYOUTS,
  PRO_LAYOUTS,
  isPlausiblePlaceId,
  normalizeSettings,
  planRender,
} from '../../framer/src/core/settings.js';

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';
const live = { isCanvas: false, googleFailed: false, allowed: PRO_LAYOUTS };

describe('settings', () => {
  it('has the defaults from the design', () => {
    expect(DEFAULTS).toEqual({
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
    });
  });

  it('panel is floating unless set to flat', () => {
    expect(normalizeSettings({}).panel).toBe('floating');
    expect(normalizeSettings({ panel: 'flat' }).panel).toBe('flat');
    expect(normalizeSettings({ panel: 'glass' as never }).panel).toBe('floating');
  });

  it('a site saved with a removed strip layout shows the compact card instead', () => {
    for (const old of ['minimalStrip', 'compactStrip']) {
      const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: old as never });
      expect(s.layout).toBe('compactCard');
    }
  });

  it('the compact card is a Google layout: no key or a Google failure falls back to the buttons', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'compactCard' });
    expect(planRender(s, live)).toEqual({ kind: 'live', layout: 'compactCard' });
    expect(planRender(s, { ...live, googleFailed: true })).toEqual({ kind: 'live', layout: 'buttons' });
    expect(planRender({ ...s, apiKey: '' }, live)).toEqual({ kind: 'live', layout: 'buttons' });
    expect(planRender(s, { ...live, allowed: FREE_LAYOUTS })).toEqual({ kind: 'live', layout: 'buttons' });
  });

  it('normalizeSettings trims key and place ID', () => {
    const s = normalizeSettings({ apiKey: ' AIzaX \n', placeId: `\t${PLACE} ` });
    expect(s.apiKey).toBe('AIzaX');
    expect(s.placeId).toBe(PLACE);
  });

  it('empty labels fall back to the defaults', () => {
    const s = normalizeSettings({ seeAllLabel: '  ', leaveLabel: '', apiKey: '', placeId: '' });
    expect(s.seeAllLabel).toBe('See all reviews');
    expect(s.leaveLabel).toBe('Leave a review');
  });

  it('isPlausiblePlaceId', () => {
    expect(isPlausiblePlaceId(PLACE)).toBe(true);
    expect(isPlausiblePlaceId('')).toBe(false);
    expect(isPlausiblePlaceId('abc')).toBe(false);
    expect(isPlausiblePlaceId('has space in it 1234')).toBe(false);
  });
});

describe('planRender', () => {
  it('live with no place ID renders nothing', () => {
    expect(planRender(normalizeSettings({ apiKey: 'K', layout: 'fullBox' }), live)).toEqual({ kind: 'nothing' });
  });

  it('live Google layout without a key renders buttons', () => {
    expect(planRender(normalizeSettings({ placeId: PLACE, layout: 'compactCard' }), live)).toEqual({
      kind: 'live',
      layout: 'buttons',
    });
  });

  it('live map without a key renders buttons', () => {
    expect(planRender(normalizeSettings({ placeId: PLACE, layout: 'map' }), live)).toEqual({
      kind: 'live',
      layout: 'buttons',
    });
  });

  it('live Google layout after a load failure renders buttons', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'fullBox' });
    expect(planRender(s, { ...live, googleFailed: true })).toEqual({ kind: 'live', layout: 'buttons' });
    expect(planRender(s, live)).toEqual({ kind: 'live', layout: 'fullBox' });
  });

  it('live buttons render with no key', () => {
    expect(planRender(normalizeSettings({ placeId: PLACE, layout: 'buttons' }), live)).toEqual({
      kind: 'live',
      layout: 'buttons',
    });
  });

  it('canvas always renders a preview, never live', () => {
    const canvas = { ...live, isCanvas: true };
    expect(planRender(normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'fullBox' }), canvas)).toEqual({
      kind: 'preview',
      layout: 'fullBox',
      notes: [],
    });
    expect(planRender(normalizeSettings({ layout: 'map' }), canvas)).toEqual({
      kind: 'preview',
      layout: 'map',
      notes: ['Add your Google API key', 'Add your place ID'],
    });
    expect(planRender(normalizeSettings({ apiKey: 'K', placeId: 'abc' }), { ...canvas, googleFailed: true })).toEqual({
      kind: 'preview',
      layout: 'buttons',
      notes: ['This place ID looks wrong'],
    });
  });

  it('the canvas asks for a key only when the layout needs one', () => {
    const canvas = { ...live, isCanvas: true };
    for (const layout of ['buttons', 'badge'] as const) {
      expect(planRender(normalizeSettings({ layout }), canvas)).toEqual({
        kind: 'preview',
        layout,
        notes: ['Add your place ID'],
      });
    }
  });

  it('the badge needs no key on the live site and is offered in Free', () => {
    expect(FREE_LAYOUTS).toContain('badge');
    const s = normalizeSettings({ placeId: PLACE, layout: 'badge' });
    expect(planRender(s, { ...live, allowed: FREE_LAYOUTS, googleFailed: true })).toEqual({ kind: 'live', layout: 'badge' });
  });

  it('badge rating is clamped to 0–5 at one decimal; count is a whole number of at least 0', () => {
    expect(normalizeSettings({ badgeRating: 4.86, badgeCount: 87.6 })).toMatchObject({ badgeRating: 4.9, badgeCount: 87 });
    expect(normalizeSettings({ badgeRating: 7, badgeCount: -3 })).toMatchObject({ badgeRating: 5, badgeCount: 0 });
    expect(normalizeSettings({ badgeRating: Number.NaN })).toMatchObject({ badgeRating: 0, badgeCount: 0 });
  });

  it('a layout not in allowed is treated as buttons', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'fullBox' });
    expect(planRender(s, { ...live, allowed: FREE_LAYOUTS })).toEqual({ kind: 'live', layout: 'buttons' });
    expect(planRender(s, { ...live, isCanvas: true, allowed: FREE_LAYOUTS })).toMatchObject({ layout: 'buttons' });
  });

  it('normalizeSettings trims the licence key', () => {
    expect(normalizeSettings({ licenceKey: '  RSPRO-1 \n' }).licenceKey).toBe('RSPRO-1');
    expect(normalizeSettings({}).licenceKey).toBe('');
  });

  it('without a valid licence, Pro’s Google layouts fall back to the buttons; free layouts are unaffected', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'compactCard' });
    for (const licence of ['missing', 'invalid'] as const) {
      expect(planRender(s, { ...live, licence })).toEqual({ kind: 'live', layout: 'buttons' });
      for (const layout of ['map', 'badge', 'buttons'] as const) {
        expect(planRender({ ...s, layout }, { ...live, licence })).toEqual({ kind: 'live', layout });
      }
    }
    expect(planRender(s, { ...live, licence: 'ok' })).toEqual({ kind: 'live', layout: 'compactCard' });
    expect(planRender(s, { ...live, licence: 'none' })).toEqual({ kind: 'live', layout: 'compactCard' });
  });

  it('the canvas asks for a licence key only on Google layouts, and flags a key Polar rejected', () => {
    const canvas = { ...live, isCanvas: true };
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'fullBox' });
    expect(planRender(s, { ...canvas, licence: 'missing' })).toMatchObject({ notes: ['Add your licence key'] });
    expect(planRender(s, { ...canvas, licence: 'invalid' })).toMatchObject({ notes: ['This licence key isn’t valid'] });
    expect(planRender({ ...s, layout: 'badge' }, { ...canvas, licence: 'missing' })).toMatchObject({ notes: [] });
    expect(planRender(s, { ...canvas, licence: 'ok' })).toMatchObject({ notes: [] });
  });
});
