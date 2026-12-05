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
    });
  });

  it('the minimal strip is a Google layout: no key or a Google failure falls back to the buttons', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'minimalStrip' });
    expect(planRender(s, live)).toEqual({ kind: 'live', layout: 'minimalStrip' });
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

  it('a layout not in allowed is treated as buttons', () => {
    const s = normalizeSettings({ apiKey: 'K', placeId: PLACE, layout: 'fullBox' });
    expect(planRender(s, { ...live, allowed: FREE_LAYOUTS })).toEqual({ kind: 'live', layout: 'buttons' });
    expect(planRender(s, { ...live, isCanvas: true, allowed: FREE_LAYOUTS })).toMatchObject({ layout: 'buttons' });
  });
});
