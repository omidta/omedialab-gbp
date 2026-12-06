// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENDER_TIMEOUT_MS } from '../../framer/src/layouts/useGmpError.js';
import { normalizeSettings } from '../../framer/src/core/settings.js';
import { CompactCard } from '../../framer/src/layouts/CompactCard.js';
import { CompactStrip } from '../../framer/src/layouts/CompactStrip.js';
import { FullBox } from '../../framer/src/layouts/FullBox.js';
import { MapEmbed } from '../../framer/src/layouts/MapEmbed.js';
import { MinimalStrip } from '../../framer/src/layouts/MinimalStrip.js';
import { Preview } from '../../framer/src/layouts/Preview.js';
import { ReviewBadge } from '../../framer/src/layouts/ReviewBadge.js';
import { ReviewButtons } from '../../framer/src/layouts/ReviewButtons.js';

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';
const s = normalizeSettings({
  apiKey: 'KEY',
  placeId: PLACE,
  seeAllLabel: 'Read them',
  leaveLabel: 'Write one',
  borderColor: '#444444',
  radius: 8,
  mapHeight: 400,
});

afterEach(cleanup);

/** Google's four-colour G, unchanged, hidden from screen readers (the text beside it says "Google"). */
function expectGoogleG(el: HTMLElement) {
  const svg = el.querySelector('svg');
  expect(svg).not.toBeNull();
  expect(svg!.getAttribute('aria-hidden')).toBe('true');
  const fills = [...svg!.querySelectorAll('path')].map((p) => p.getAttribute('fill')).sort();
  expect(fills).toEqual(['#34A853', '#4285F4', '#EA4335', '#FBBC05']);
}

function links(container: HTMLElement): HTMLAnchorElement[] {
  return [...container.querySelectorAll('a')];
}

describe('layouts', () => {
  it('ReviewButtons renders two links with the right hrefs, target _blank and rel noopener', () => {
    const { container } = render(<ReviewButtons s={s} />);
    const [leave, all] = links(container);
    expect(links(container)).toHaveLength(2);
    expect(all!.href).toBe(`https://search.google.com/local/reviews?placeid=${PLACE}`);
    expect(leave!.href).toBe(`https://search.google.com/local/writereview?placeid=${PLACE}`);
    expect(all!.textContent).toContain('Read them');
    expect(leave!.textContent).toContain('Write one');
    for (const a of [all!, leave!]) {
      expect(a.target).toBe('_blank');
      expect(a.rel).toContain('noopener');
      expect(a.style.minHeight).toBe('44px');
    }
  });

  it('"Leave a review" leads: first and filled; "See all reviews" follows, outlined', () => {
    const { container } = render(<ReviewButtons s={s} />);
    const [leave, all] = links(container);
    expect(leave!.href).toContain('/writereview');
    expect(leave!.style.background).toBe('rgb(0, 128, 128)');
    expect(leave!.style.color).toBe('rgb(255, 255, 255)');
    expect(all!.href).toContain('/reviews');
    expect(all!.style.backgroundColor).toBe('transparent');
    expect(all!.style.color).toBe('rgb(0, 128, 128)');
    // Both open Google in a new tab, so both carry the same quiet marker, hidden from screen readers.
    for (const a of [leave!, all!]) {
      const mark = a.querySelector('[aria-hidden="true"]')!;
      expect(mark.textContent).toBe('↗');
    }
  });

  it('every panel spaces its parts 12px apart', () => {
    for (const C of [CompactCard, CompactStrip, FullBox, MinimalStrip]) {
      const { container } = render(<C s={s} />);
      expect(container.querySelector<HTMLElement>('[data-rs-panel]')!.style.gap).toBe('12px');
      cleanup();
    }
    for (const layout of ['compactCard', 'compactStrip', 'fullBox', 'minimalStrip'] as const) {
      const { container } = render(<Preview s={s} layout={layout} notes={[]} />);
      expect(container.querySelector<HTMLElement>('[data-rs-panel]')!.style.gap).toBe('12px');
      cleanup();
    }
  });

  it('card buttons stack under 480px', () => {
    const { container } = render(<ReviewButtons s={s} />);
    const group = links(container)[0]!.parentElement!;
    expect(group.style.flexWrap).toBe('wrap');
    for (const a of links(container)) expect(a.style.flex).toBe('1 1 180px');
  });

  it('ReviewBadge shows the typed rating, partial stars and count, linking to the reviews', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 4.5, badgeCount: 1313 }} />);
    const a = links(container);
    expect(a).toHaveLength(1);
    expect(a[0]!.href).toBe(`https://search.google.com/local/reviews?placeid=${PLACE}`);
    expect(a[0]!.target).toBe('_blank');
    expect(a[0]!.rel).toContain('noopener');
    expect(a[0]!.getAttribute('aria-label')).toBe('Rated 4.5 out of 5 from 1,313 reviews on Google');
    expect(a[0]!.textContent).toContain('4.5');
    expect(a[0]!.textContent).toContain('1,313 reviews on Google');
    expect(container.querySelector<HTMLElement>('[data-stars-fill]')!.style.width).toBe('90%');
    expect(container.querySelector('[data-google-element], iframe, img')).toBeNull();
  });

  it('ReviewBadge leads with a bold rating and the gold stars people know from Google', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 4.5, badgeCount: 20 }} />);
    const number = [...container.querySelectorAll<HTMLElement>('span')].find((e) => e.textContent === '4.5')!;
    expect(number.style.fontSize).toBe('22px');
    expect(number.style.fontWeight).toBe('700');
    expect(container.querySelector<HTMLElement>('[data-stars-fill]')!.style.color).toBe('rgb(251, 188, 4)');
  });

  it('ReviewBadge says "1 review" and, with no reviews, links to leaving the first one', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 5, badgeCount: 1 }} />);
    expect(container.textContent).toContain('1 review on Google');
    cleanup();
    const { container: none } = render(<ReviewBadge s={{ ...s, badgeRating: 0, badgeCount: 0 }} />);
    const a = links(none)[0]!;
    expect(a.href).toBe(`https://search.google.com/local/writereview?placeid=${PLACE}`);
    expect(a.textContent).toContain('No Google reviews yet');
    expect(a.textContent).toContain('Leave the first');
    expect(none.querySelector('[data-stars-fill]')).toBeNull();
  });

  it('ReviewBadge with buttons is one line: rating on the left, both buttons on the right, in one panel', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 4.8, badgeCount: 120, badgeButtons: true }} />);
    const panels = container.querySelectorAll<HTMLElement>('[data-rs-panel]');
    expect(panels).toHaveLength(1);
    const panel = panels[0]!;
    expect(panel.tagName).toBe('DIV');
    expect(panel.style.display).toBe('flex');
    expect(panel.style.flexWrap).toBe('wrap');
    expect(panel.style.alignItems).toBe('center');
    expect(panel.style.justifyContent).toBe('space-between');
    expect(panel.style.gap).toBe('12px');
    const [rating, leave, all] = links(container);
    expect(rating!.getAttribute('aria-label')).toBe('Rated 4.8 out of 5 from 120 reviews on Google');
    expect(leave!.href).toContain('/writereview');
    expect(all!.href).toContain('/reviews');
    // The rating takes the spare room, so beside it the buttons stay their label's size; once they wrap onto
    // their own line (phones), the group and both buttons grow to fill it evenly.
    expect(rating!.style.flex).toBe('1000 1 auto');
    expect(leave!.parentElement!.style.flex).toBe('1 1 auto');
    for (const b of [leave!, all!]) {
      expect(b.style.whiteSpace).toBe('nowrap');
      expect(b.style.flex).toBe('1 0 auto');
    }
  });

  it('ReviewBadge with buttons and no reviews says so in plain text and lets the buttons ask', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 0, badgeCount: 0, badgeButtons: true }} />);
    expect(container.textContent).toContain('No Google reviews yet');
    expect(container.textContent).not.toContain('Leave the first');
    expect(links(container)).toHaveLength(2);
  });

  it('ReviewBadge without the switch stays a single small link', () => {
    const { container } = render(<ReviewBadge s={{ ...s, badgeRating: 4.8, badgeCount: 120 }} />);
    expect(links(container)).toHaveLength(1);
    expect(container.querySelector('[data-rs-panel]')!.tagName).toBe('A');
  });

  it('MapEmbed renders an iframe with embedUrl, loading lazy, a title, and the chosen height, border and radius', () => {
    const { container } = render(<MapEmbed s={s} />);
    const frame = container.querySelector('iframe')!;
    expect(frame.src).toBe(`https://www.google.com/maps/embed/v1/place?key=KEY&q=place_id:${PLACE}`);
    expect(frame.getAttribute('loading')).toBe('lazy');
    expect(frame.title).not.toBe('');
    expect(frame.style.height).toBe('400px');
    expect(frame.style.border).toBe('1px solid rgb(68, 68, 68)'); // #444444, as jsdom reports it
    expect(frame.style.borderRadius).toBe('8px');
  });

  it('CompactCard renders gmp-place-details-compact with the place request, gmpStyle applied, and the buttons', () => {
    const { container } = render(<CompactCard s={s} />);
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    expect(el).not.toBeNull();
    expect(el.querySelector('gmp-place-details-place-request')!.getAttribute('place')).toBe(PLACE);
    expect(el.style.getPropertyValue('--gmp-mat-color-primary')).toBe('#008080');
    expect(el.style.borderRadius).toBe('8px');
    expect(links(container)).toHaveLength(2);
  });

  it('CompactStrip renders the element and the buttons in a wrapping row', () => {
    const { container } = render(<CompactStrip s={s} />);
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    expect(el.getAttribute('orientation')).toBe('horizontal');
    const row = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    expect(row.style.flexWrap).toBe('wrap');
    expect(row.contains(el)).toBe(true);
    expect(links(container)).toHaveLength(2);
  });

  it('CompactStrip asks Google for rating, type, price and open-now, with no photo: the logo takes its place', () => {
    const { container } = render(<CompactStrip s={s} />);
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    const config = el.querySelector('gmp-place-content-config')!;
    expect([...config.children].map((c) => c.tagName.toLowerCase())).toEqual([
      'gmp-place-rating', 'gmp-place-type', 'gmp-place-price', 'gmp-place-open-now-status',
    ]);
    expect(el.querySelector('gmp-place-standard-content, gmp-place-media')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    cleanup();
    const withLogo = { ...s, logo: { src: 'https://example.com/logo.png', alt: 'O’Media Lab logo' } };
    const { container: c2 } = render(<CompactStrip s={withLogo} />);
    const img = c2.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://example.com/logo.png');
    expect(img.closest('[data-rs-panel]')!.contains(c2.querySelector('gmp-place-details-compact'))).toBe(true);
  });

  it('CompactStrip follows the minimal strip: narrow Google box, buttons stacked on the right', () => {
    const { container } = render(<CompactStrip s={s} />);
    const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    expect(panel.style.alignItems).toBe('stretch');
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    // Wider than the minimal strip's 260px so the type and opening-hours lines fit beside the Maps icon.
    expect(el.style.width).toBe('300px');
    expect(el.style.maxWidth).toBe('100%');
    const group = links(container)[0]!.parentElement!;
    expect(group.style.flexDirection).toBe('column');
  });

  it('Preview draws the compact strip like the live one: logo when set, stacked buttons', () => {
    const { container } = render(
      <Preview s={{ ...s, logo: { src: 'https://example.com/logo.png' } }} layout="compactStrip" notes={[]} />,
    );
    expect(container.querySelector('img')!.getAttribute('src')).toBe('https://example.com/logo.png');
    expect(links(container)[0]!.parentElement!.style.flexDirection).toBe('column');
    expect(container.querySelector<HTMLElement>('[data-rs-panel]')!.style.alignItems).toBe('stretch');
  });

  it('FullBox renders gmp-place-details configured to show reviews', () => {
    const { container } = render(<FullBox s={s} />);
    const el = container.querySelector('gmp-place-details')!;
    expect(el.querySelector('gmp-place-details-place-request')!.getAttribute('place')).toBe(PLACE);
    expect(el.querySelector('gmp-place-all-content')).not.toBeNull();
    expect(links(container)).toHaveLength(2);
  });

  it('MinimalStrip asks Google for the rating only: no photo, category or hours', () => {
    const { container } = render(<MinimalStrip s={s} />);
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    expect(el.getAttribute('orientation')).toBe('horizontal');
    expect(el.querySelector('gmp-place-details-place-request')!.getAttribute('place')).toBe(PLACE);
    const config = el.querySelector('gmp-place-content-config')!;
    expect([...config.children].map((c) => c.tagName.toLowerCase())).toEqual(['gmp-place-rating']);
    expect(el.querySelector('gmp-place-standard-content, gmp-place-all-content, gmp-place-media')).toBeNull();
    expect(links(container)).toHaveLength(2);
  });

  it('MinimalStrip shows the logo inside the panel when one is set, and no image otherwise', () => {
    const withLogo = { ...s, logo: { src: 'https://example.com/logo.png', alt: 'O’Media Lab logo' } };
    const { container } = render(<MinimalStrip s={withLogo} />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://example.com/logo.png');
    expect(img.getAttribute('alt')).toBe('O’Media Lab logo');
    const card = img.closest<HTMLElement>('[data-rs-panel]')!;
    expect(card.contains(container.querySelector('gmp-place-details-compact'))).toBe(true);
    expect(card.style.borderRadius).toBe('8px');
    cleanup();
    const { container: bare } = render(<MinimalStrip s={s} />);
    expect(bare.querySelector('img')).toBeNull();
  });

  it('showButtons false hides the buttons', () => {
    const quiet = { ...s, showButtons: false };
    for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox]) {
      const { container } = render(<C s={quiet} />);
      expect(links(container)).toHaveLength(0);
      cleanup();
    }
  });

  it('no component sets display:none, visibility or opacity on a Google element', () => {
    for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox]) {
      const { container } = render(<C s={s} />);
      for (const el of container.querySelectorAll<HTMLElement>('*')) {
        if (!el.tagName.toLowerCase().startsWith('gmp-')) continue;
        expect(el.style.display).not.toBe('none');
        expect(el.style.visibility).toBe('');
        expect(el.style.opacity).toBe('');
      }
      cleanup();
    }
  });

  it('Google layouts report gmp-error through onError', () => {
    for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox]) {
      let called = 0;
      const { container } = render(<C s={s} onError={() => called++} />);
      container.querySelector('[data-google-element]')!.dispatchEvent(new Event('gmp-error'));
      expect(called).toBe(1);
      cleanup();
    }
  });

  it('Google layouts fall back when Google never says it loaded', () => {
    vi.useFakeTimers();
    try {
      for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox]) {
        let called = 0;
        render(<C s={s} onError={() => called++} />);
        act(() => vi.advanceTimersByTime(RENDER_TIMEOUT_MS - 1));
        expect(called).toBe(0);
        act(() => vi.advanceTimersByTime(2));
        expect(called).toBe(1);
        cleanup();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('Google layouts keep the box once Google says it loaded', () => {
    vi.useFakeTimers();
    try {
      let called = 0;
      const { container } = render(<CompactCard s={s} onError={() => called++} />);
      container.querySelector('[data-google-element]')!.dispatchEvent(new Event('gmp-load'));
      act(() => vi.advanceTimersByTime(RENDER_TIMEOUT_MS * 2));
      expect(called).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('each layout but the plain buttons draws one panel: floating by default, flat when asked', () => {
    for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox, ReviewBadge, MapEmbed]) {
      const { container } = render(<C s={s} />);
      const panels = container.querySelectorAll('[data-rs-panel]');
      expect(panels).toHaveLength(1);
      expect(panels[0]!.getAttribute('data-rs-panel')).toBe('floating');
      cleanup();
      const { container: flat } = render(<C s={{ ...s, panel: 'flat' }} />);
      expect(flat.querySelector('[data-rs-panel]')!.getAttribute('data-rs-panel')).toBe('flat');
      cleanup();
    }
    const { container } = render(<ReviewButtons s={s} />);
    expect(container.querySelector('[data-rs-panel]')).toBeNull();
  });

  it('inside the panel Google’s box drops its own border, and lets the frosted surface show when floating', () => {
    for (const C of [CompactCard, CompactStrip, MinimalStrip, FullBox]) {
      const { container } = render(<C s={s} />);
      const panel = container.querySelector('[data-rs-panel]')!;
      const el = container.querySelector<HTMLElement>('[data-google-element]')!;
      expect(panel.contains(el)).toBe(true);
      expect(el.style.borderStyle).toBe('none');
      expect(el.style.getPropertyValue('--gmp-mat-color-surface')).toBe('transparent');
      cleanup();
      const { container: flat } = render(<C s={{ ...s, panel: 'flat' }} />);
      const flatEl = flat.querySelector<HTMLElement>('[data-google-element]')!;
      expect(flatEl.style.getPropertyValue('--gmp-mat-color-surface')).toBe('#FFFFFF');
      cleanup();
    }
  });

  it('MinimalStrip keeps the logo, Google’s rating and both buttons in the one panel', () => {
    const withLogo = { ...s, logo: { src: 'https://example.com/logo.png' } };
    const { container } = render(<MinimalStrip s={withLogo} />);
    const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    expect(panel.contains(container.querySelector('img'))).toBe(true);
    expect(panel.contains(container.querySelector('gmp-place-details-compact'))).toBe(true);
    for (const a of links(container)) expect(panel.contains(a)).toBe(true);
    expect(panel.style.flexWrap).toBe('wrap');
  });

  it('both strips say “Reviews from Google” with Google’s G in the panel, with or without buttons, live and in the preview', () => {
    const cases = [
      <MinimalStrip key="m" s={s} />,
      <CompactStrip key="c" s={s} />,
      <MinimalStrip key="m-off" s={{ ...s, showButtons: false }} />,
      <Preview key="pm" s={s} layout="minimalStrip" notes={[]} />,
      <Preview key="pc" s={s} layout="compactStrip" notes={[]} />,
    ];
    for (const ui of cases) {
      const { container } = render(ui);
      const panel = container.querySelector<HTMLElement>('[data-rs-panel]') ?? container.firstElementChild!;
      const label = [...panel.querySelectorAll<HTMLElement>('*')].find((el) => el.textContent === 'Reviews from Google');
      expect(label).toBeDefined();
      expectGoogleG(label!);
      cleanup();
    }
  });

  it('the rating badge shows Google’s G beside the word Google, as a pill, with buttons, and with no reviews yet', () => {
    const cases = [
      <ReviewBadge key="pill" s={{ ...s, layout: 'badge', badgeRating: 4.6, badgeCount: 1843 }} />,
      <ReviewBadge key="strip" s={{ ...s, layout: 'badge', badgeRating: 4.6, badgeCount: 1843, badgeButtons: true }} />,
      <ReviewBadge key="none" s={{ ...s, layout: 'badge', badgeCount: 0 }} />,
      <ReviewBadge key="none-strip" s={{ ...s, layout: 'badge', badgeCount: 0, badgeButtons: true }} />,
    ];
    for (const ui of cases) {
      const { container } = render(ui);
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expectGoogleG(svg!.parentElement!);
      expect(svg!.parentElement!.textContent).toContain('Google');
      cleanup();
    }
  });

  it('the minimal strip stacks its two buttons at normal size beside Google’s box, live and in the preview', () => {
    // Two 44px buttons and an 8px gap are about as tall as Google’s box, so the stack lines up with it
    // without blowing the buttons up. Both are the same width, the widest label’s.
    for (const ui of [<MinimalStrip key="live" s={s} />, <Preview key="preview" s={s} layout="minimalStrip" notes={[]} />]) {
      const [a, b] = links(render(ui).container);
      const group = a!.parentElement!;
      expect(group.style.flexDirection).toBe('column');
      expect(group.style.justifyContent).toBe('center');
      expect(group.style.gap).toBe('8px');
      for (const link of [a!, b!]) {
        expect(link.style.flex).toBe('0 0 auto'); // flex: none, as jsdom reports it
        expect(link.style.minHeight).toBe('44px');
        expect(link.style.whiteSpace).toBe('nowrap');
      }
      expect(group.parentElement!.style.flex).toBe('1 1 0px');
      cleanup();
    }
  });

  it('the minimal strip keeps Google’s box narrow, so its Maps icon sits by the name and attribution', () => {
    const { container } = render(<MinimalStrip s={s} />);
    const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    const el = container.querySelector<HTMLElement>('gmp-place-details-compact')!;
    // Google's box has no natural width, so it gets a set one; stretching it pushed the icon to the far right.
    expect(el.style.width).toBe('260px');
    expect(el.style.maxWidth).toBe('100%');
    expect(el.style.flex).toBe('0 1 auto');
    expect(el.parentElement).toBe(panel);
  });

  it('a strip narrower than 560px lines its buttons up on the left with the logo and Google’s box', () => {
    for (const C of [MinimalStrip, CompactStrip]) {
      const { container } = render(<C s={s} />);
      const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
      expect(panel.style.containerType).toBe('inline-size');
      const right = panel.lastElementChild as HTMLElement;
      expect(right.classList.contains('rs-strip-end')).toBe(true);
      const css = container.querySelector('style')!.textContent!;
      expect(css).toContain('@container (max-width: 560px)');
      expect(css).toContain('.rs-strip-end{align-items:flex-start !important}');
      cleanup();
    }
  });

  it('both strips put Google’s box in the centre, the logo on the left and the buttons on the right, live and in the preview', () => {
    const logo = { src: 'https://example.com/logo.png' };
    const cases = [
      [<MinimalStrip key='m' s={s} />, true],
      [<MinimalStrip key='ml' s={{ ...s, logo }} />, true],
      [<CompactStrip key='cl' s={{ ...s, logo }} />, true],
      [<Preview key='pm' s={s} layout='minimalStrip' notes={[]} />, false],
      [<Preview key='pcl' s={{ ...s, logo }} layout='compactStrip' notes={[]} />, false],
    ] as const;
    for (const [ui, live] of cases) {
      const { container } = render(ui);
      const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
      const [left, middle, right, ...rest] = [...panel.children] as HTMLElement[];
      expect(rest).toHaveLength(0);
      // Equal side cells keep the middle centred, with or without a logo.
      expect(left!.style.flex).toBe('1 1 0px');
      expect(right!.style.flex).toBe('1 1 0px');
      expect(left!.style.justifyContent).toBe('flex-start');
      expect(right!.style.alignItems).toBe('flex-end');
      if (live) expect(middle!.tagName.toLowerCase()).toBe('gmp-place-details-compact');
      else expect(middle!.textContent).toContain('Your business');
      for (const a of links(container)) expect(right!.contains(a)).toBe(true);
      expect(left!.querySelector('img') !== null).toBe(panel.querySelector('img') !== null);
      cleanup();
    }
  });

  it('other layouts keep the full-width 180px buttons', () => {
    const { container } = render(<ReviewButtons s={s} />);
    for (const a of links(container)) {
      expect(a.style.flex).toBe('1 1 180px');
      expect(a.style.whiteSpace).toBe('');
    }
  });

  it('FullBox is capped at 400px wide and scrolls its reviews inside 560px', () => {
    const { container } = render(<FullBox s={s} />);
    const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    expect(panel.style.maxWidth).toBe('400px');
    const el = container.querySelector<HTMLElement>('gmp-place-details')!;
    expect(el.style.maxHeight).toBe('560px');
    expect(el.style.overflowY).toBe('auto');
  });

  it('Preview draws the same panel, and the full box at the same 400px cap', () => {
    const { container } = render(<Preview s={s} layout="fullBox" notes={[]} />);
    const panel = container.querySelector<HTMLElement>('[data-rs-panel]')!;
    expect(panel.getAttribute('data-rs-panel')).toBe('floating');
    expect(panel.style.maxWidth).toBe('400px');
    cleanup();
    const { container: strip } = render(<Preview s={s} layout="minimalStrip" notes={[]} />);
    const stripPanel = strip.querySelector('[data-rs-panel]')!;
    for (const a of links(strip)) expect(stripPanel.contains(a)).toBe(true);
  });

  it('Preview shows neutral placeholder data (no made-up rating), the label and each note', () => {
    const { container } = render(
      <Preview s={s} layout="compactCard" notes={['Add your Google API key', 'Add your place ID']} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('Your business');
    expect(text).toContain('Rating from Google');
    expect(text).not.toMatch(/\d\.\d|\d+ reviews|Business name/);
    expect(text).toContain('Placeholder: your real name and rating appear on the published site');
    expect(text).toContain('Add your Google API key');
    expect(text).toContain('Add your place ID');
    expect(container.querySelector('[data-google-element]')).toBeNull();
  });

  it('Preview draws the real badge, since it never calls Google', () => {
    const { container } = render(<Preview s={{ ...s, badgeRating: 4.8, badgeCount: 12 }} layout="badge" notes={[]} />);
    expect(container.textContent).toContain('12 reviews on Google');
  });

  it('Preview draws the minimal strip with name and rating only, and the logo when set', () => {
    const { container } = render(
      <Preview s={{ ...s, logo: { src: 'https://example.com/logo.png' } }} layout="minimalStrip" notes={[]} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('Your business');
    expect(text).toContain('Rating from Google');
    expect(text).not.toContain('Category');
    expect(container.querySelector('img')!.getAttribute('src')).toBe('https://example.com/logo.png');
  });
});
