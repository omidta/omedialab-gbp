# Review Spotlight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build two Framer code components, Review Spotlight Free and Pro, that show a business’s Google rating and reviews, from tested source in `framer/`, and push them into a new Framer project named “Review Spotlight”.

**Architecture:**
- **`framer/src/core`** is plain TypeScript: links, settings and render decisions, the style mapping and the Google loader.
- **`framer/src/layouts`** holds small React components, plus a `ReviewSpotlight` root that takes plain props (`settings`, `isCanvas`, `allowed`).
- **Two thin entry files** are the only code that imports `framer`. They add property controls.
- **Build:** esbuild bundles each entry into one self-contained file, with `react` and `framer` external.

**Tech Stack:** TypeScript (strict), React 19, vitest + jsdom + @testing-library/react, esbuild, Google Maps JavaScript API (Places UI Kit), Maps Embed API, Framer code components.

**Spec:** `docs/superpowers/specs/2026-12-05-framer-google-reviews-component-design.md`

## Global Constraints

- **Names:** components “Review Spotlight Free” / “Review Spotlight Pro”; files `ReviewSpotlightFree.tsx` / `ReviewSpotlightPro.tsx`; listing subtitle “for Google reviews”. The product name never contains “Google”.
- **Layouts:** Free = `map`, `buttons`. Pro = `map`, `buttons`, `compactCard`, `compactStrip`, `fullBox`. The Free build must not contain the UI Kit code paths.
- **Defaults:**
  - colours: primary `#008080`, text `#1E2828`, surface `#FFFFFF`, border `#DDE2E2`;
  - radius `12`;
  - labels “See all reviews” and “Leave a review”;
  - `showButtons` true; map height `320`.
- **Links:**
  - see all `https://search.google.com/local/reviews?placeid=<ID>`;
  - leave a review `https://search.google.com/local/writereview?placeid=<ID>`;
  - map `https://www.google.com/maps/embed/v1/place?key=<KEY>&q=place_id:<ID>`;
  - every value URL-encoded.
- **Never:**
  - an API key in source or built files;
  - hiding, moving or restyling Google’s attribution;
  - storing or caching review content;
  - loading Google in the Framer editor canvas or thumbnails;
  - depending on an O’Media server at run time.
- **Framer’s preview window and the published site** both report `RenderTarget.preview`, so they behave alike: Google loads, and on a domain the key doesn’t allow, it falls back to buttons.
- **Buttons:** real `<a>` elements, `target="_blank"`, `rel="noopener"`, min height 44 px, visible focus.
- **Google loader:** one script per page, Maps JS channel `v=quarterly`, first key wins.
- **Live-site fallback:** no place ID renders nothing. Missing key, conflicting key, load failure or a Google element error renders `buttons`.
- **Canvas:** a static preview of the chosen layout with placeholder data and the label “Preview: live Google data appears on the published site”, plus setup notes. Neither ever renders on the live site.
- **Repo gates:** `npm run lint`, `npm run typecheck`, `npm test` (and from Task 7 `npm run framer:build`) pass in CI.
- **AWS policy:** untouched. This plan changes no AWS resources.

## Review Focus

1. **Pasted values with spaces or new lines** (key or place ID copied from a console): trimmed before use. Pinned in Task 3 (`normalizeSettings trims key and place ID`).
2. **Empty button labels** (a buyer clears the field): the defaults are used, never an empty link. Pinned in Task 3.
3. **Two Review Spotlight components on one page:** Google loads once. Pinned in Task 4 (`loads the script once for two calls`).
4. **Google loads but the element reports an error** (key not allowed on this domain): the component switches to buttons. Pinned in Task 6 (`falls back to buttons when the element fires gmp-error`).
5. **A very narrow container** (under 480 px, a phone sidebar): card buttons stack and the strip wraps, with no horizontal overflow. Pinned in Task 5 (`card buttons stack under 480px` via the layout’s flex-wrap/column style).

---

### Task 1: Check the Framer Marketplace rules

**Files:**
- Create: `docs/framer/marketplace.md`

**Interfaces:**
- Produces: the answers Task 8 (listing copy) and Task 9 (deploy) rely on.

- [ ] **Step 1:** Read Framer’s current Marketplace creator docs and terms. Record the answers in `docs/framer/marketplace.md`, with the source URL and date for each:
  - Can code components be listed?
  - Can they be paid?
  - Price limits and Framer’s fee?
  - Is one project needed per listing?
  - What does review require?
- [ ] **Step 2:** Record the outcome line: `Paid components: allowed | not allowed → sell Pro via omedia.co.nz with a remix link`. If paid components are not allowed, no code changes; only Task 8’s listing copy changes.
- [ ] **Step 3: Commit** `docs: Framer Marketplace rules for Review Spotlight`.

### Task 2: Tooling and links

**Files:**
- Modify: `package.json`:
  - devDependencies: `react`, `react-dom`, `@types/react`, `@types/react-dom`, `@testing-library/react`, `jsdom`;
  - script `framer:build`, added in Task 7.
- Modify: `tsconfig.json`: add `"jsx": "react-jsx"` and `"lib": ["ES2023", "DOM", "DOM.Iterable"]`; add `"framer"` to `include`.
- Modify: `vitest.config.ts`:
  - `include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx']`;
  - `resolve.alias: { framer: <abs path to tests/framer/framer-stub.ts> }`.
- Create: `framer/src/framer.d.ts`: `declare module 'framer'` with `addPropertyControls`, `ControlType`, `RenderTarget` (the members the entries use).
- Create: `tests/framer/framer-stub.ts`: test stand-ins for those three. `RenderTarget.current()` returns a settable value.
- Create: `framer/src/core/links.ts`
- Test: `tests/framer/links.test.ts`

**Interfaces:**
- Produces:
  - `reviewsUrl(placeId: string): string`
  - `writeReviewUrl(placeId: string): string`
  - `embedUrl(apiKey: string, placeId: string): string`

- [ ] **Step 1: Write the failing tests.**

```ts
it('builds the see-all link', () =>
  expect(reviewsUrl('ChIJN1t_tDeuEmsRUsoyG83frY4')).toBe('https://search.google.com/local/reviews?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4'));
it('builds the leave-a-review link', () =>
  expect(writeReviewUrl('ChIJabc')).toBe('https://search.google.com/local/writereview?placeid=ChIJabc'));
it('builds the embed link with both values encoded', () =>
  expect(embedUrl('k&y', 'id/1')).toBe('https://www.google.com/maps/embed/v1/place?key=k%26y&q=place_id:id%2F1'));
```

- [ ] **Step 2: Run** `npx vitest run tests/framer/links.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the three functions with `encodeURIComponent` on every value. Install the devDependencies and make the config changes above.
- [ ] **Step 4: Run** the test, then `npm run typecheck` and `npm run lint`. Expected: all pass, and the existing suite is still green (`npm test`).
- [ ] **Step 5: Commit** `feat(framer): tooling and review links`.

### Task 3: Settings and render decisions

**Files:**
- Create: `framer/src/core/settings.ts`
- Test: `tests/framer/settings.test.ts`

**Interfaces:**
- Produces:
  - `type Layout = 'map' | 'buttons' | 'compactCard' | 'compactStrip' | 'fullBox'`
  - `const FREE_LAYOUTS: readonly Layout[]`, `const PRO_LAYOUTS: readonly Layout[]`, `const GOOGLE_LAYOUTS: readonly Layout[]` (`compactCard`, `compactStrip`, `fullBox`)
  - `interface SpotlightSettings { apiKey: string; placeId: string; layout: Layout; primaryColor: string; textColor: string; surfaceColor: string; borderColor: string; font?: Record<string, string | number>; radius: number; seeAllLabel: string; leaveLabel: string; showButtons: boolean; mapHeight: number }`
  - `const DEFAULTS: Omit<SpotlightSettings, 'apiKey' | 'placeId'>` (values from Global Constraints)
  - `normalizeSettings(input: Partial<SpotlightSettings>): SpotlightSettings`: fills defaults; trims key, place ID and labels; an empty label takes its default
  - `isPlausiblePlaceId(id: string): boolean`: `/^[A-Za-z0-9_-]{16,}$/`
  - `type RenderPlan = { kind: 'nothing' } | { kind: 'preview'; layout: Layout; notes: string[] } | { kind: 'live'; layout: Layout }`
  - `planRender(s: SpotlightSettings, ctx: { isCanvas: boolean; googleFailed: boolean; allowed: readonly Layout[] }): RenderPlan`

- [ ] **Step 1: Write the failing tests** (one `it` each):
  - `normalizeSettings trims key and place ID`: `' AIzaX \n'` becomes `'AIzaX'`.
  - `empty labels fall back to the defaults`: `seeAllLabel: '  '` becomes `'See all reviews'`.
  - `isPlausiblePlaceId`: true for `ChIJN1t_tDeuEmsRUsoyG83frY4`, false for `''`, `'abc'` and `'has space in it 1234'`.
  - `live with no place ID renders nothing`.
  - `live Google layout without a key renders buttons`.
  - `live map without a key renders buttons`.
  - `live Google layout after a load failure renders buttons`.
  - `live buttons render with no key`.
  - `canvas always renders a preview, never live`: with notes `'Add your Google API key'` when the key is empty, `'Add your place ID'` when the place ID is empty, and `'This place ID looks wrong'` when the place ID fails the check.
  - `a layout not in allowed is treated as buttons`: Free given `fullBox` renders `buttons`.
- [ ] **Step 2: Run** `npx vitest run tests/framer/settings.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `framer/src/core/settings.ts`.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat(framer): settings and render plan`.

### Task 4: Style mapping and the Google loader

**Files:**
- Create: `framer/src/core/style.ts`, `framer/src/core/googleLoader.ts`, `framer/src/core/elements.ts`
- Test: `tests/framer/style.test.ts`, `tests/framer/googleLoader.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: `SpotlightSettings` (Task 3).
- Produces:
  - `gmpStyle(s: SpotlightSettings): Record<string, string>`: maps the settings to these keys:
    - `--gmp-mat-color-primary` ← primary;
    - `--gmp-mat-color-surface` ← surface;
    - `--gmp-mat-color-on-surface` ← text;
    - `--gmp-mat-font-family` ← `font.fontFamily` when given;
    - `border` → `1px solid <border>`;
    - `borderRadius` → `<radius>px`.
  - `loadPlaces(apiKey: string): Promise<void>`
  - `class KeyConflictError extends Error`
  - `resetLoaderForTests(): void`
  - `elements.ts`: the Google element and attribute names, in one place:
    - `PLACE_DETAILS = 'gmp-place-details'`;
    - `PLACE_DETAILS_COMPACT = 'gmp-place-details-compact'`;
    - the place-request child;
    - the content-config children for reviews, following Google’s current Place Details page.

- [ ] **Step 1: Write the failing tests:**
  - `gmpStyle maps colours, font, border and radius` (exact keys and values above).
  - `gmpStyle leaves out the font variable when no font is set`.
  - `loads the script once for two calls`: two `loadPlaces('K')` calls add exactly one `script[src^="https://maps.googleapis.com/maps/api/js"]`, whose `src` contains `key=K`, `v=quarterly` and `libraries=places`.
  - `a second, different key rejects with KeyConflictError`.
  - `a script error rejects`: dispatch `error` on the script and expect a rejection.
  - `resolves after Google calls back`: simulate the callback and `google.maps.importLibrary('places')`.
- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The loader adds Google’s script with a unique global callback, then awaits `google.maps.importLibrary('places')`.
  - It caches one promise and the key in module state.
  - A failed load clears the cache, so a later call can retry.
- [ ] **Step 4: Run** them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(framer): Google loader and style mapping`.

### Task 5: Layouts and the canvas preview

**Files:**
- Create: `framer/src/layouts/ReviewButtons.tsx`, `MapEmbed.tsx`, `CompactCard.tsx`, `CompactStrip.tsx`, `FullBox.tsx`, `Preview.tsx`
- Test: `tests/framer/layouts.test.tsx` (jsdom)

**Interfaces:**
- Consumes: links (Task 2), `SpotlightSettings` / `Layout` (Task 3), `gmpStyle` and the element names (Task 4).
- Produces: each component has props `{ s: SpotlightSettings }`. `Preview` has `{ s: SpotlightSettings; layout: Layout; notes: string[] }`. `CompactCard`, `CompactStrip` and `FullBox` render `ReviewButtons` under the Google element when `s.showButtons`.

- [ ] **Step 1: Write the failing tests:**
  - `ReviewButtons renders two links with the right hrefs, target _blank and rel noopener`, with the labels from settings.
  - `MapEmbed renders an iframe with embedUrl, loading lazy, a title, and the chosen height, border and radius`.
  - `CompactCard renders gmp-place-details-compact with the place request, gmpStyle applied, and the buttons`.
  - `CompactStrip renders the element and the buttons in a wrapping row` (container `flexWrap: 'wrap'`).
  - `card buttons stack under 480px`: the button group uses `flexWrap: 'wrap'` and each link has `flex: '1 1 180px'`.
  - `FullBox renders gmp-place-details configured to show reviews`.
  - `showButtons false hides the buttons`.
  - `no component sets display:none, visibility or opacity on a Google element` (attribution stays visible).
  - `Preview shows placeholder data, the preview label and each note`.
- [ ] **Step 2: Run** `npx vitest run tests/framer/layouts.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement**, with the spacing and type from the mockups (https://claude.ai/artifact/Lu9EHGbbSnnNTZV8v98eoF, “Option 4 compact” board). Inline styles only, with no external CSS. Custom elements are typed through a JSX `IntrinsicElements` declaration in `framer/src/framer.d.ts`.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat(framer): layouts and canvas preview`.

### Task 6: Root component and the two Framer entries

**Files:**
- Create: `framer/src/ReviewSpotlight.tsx`, `framer/src/ReviewSpotlightFree.tsx`, `framer/src/ReviewSpotlightPro.tsx`, `framer/src/controls.ts`
- Test: `tests/framer/root.test.tsx`, `tests/framer/entries.test.tsx` (jsdom)

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `ReviewSpotlight(props: { settings: Partial<SpotlightSettings>; isCanvas: boolean; allowed: readonly Layout[] }): JSX.Element | null`
  - `controlsFor(allowed: readonly Layout[]): Record<string, unknown>`: the property-control map: key, place ID with help text linking the setup guide and Google’s Place ID Finder, layout enum limited to `allowed`, colours, font, radius, labels, `showButtons` (only when a Google layout is allowed), map height (hidden unless layout is `map`).
  - Each entry: `default export function ReviewSpotlightFree(props)` / `ReviewSpotlightPro(props)`.
    - Each passes `isCanvas: RenderTarget.current() === RenderTarget.canvas || RenderTarget.current() === RenderTarget.thumbnail`.
    - Each calls `addPropertyControls(Entry, controlsFor(...))`.
    - Before implementing, confirm these `RenderTarget` meanings in Framer’s current docs. If Framer now separates the preview window from the published site, treat the preview window as canvas too.

- [ ] **Step 1: Write the failing tests:**
  - `root renders the preview in the canvas and never calls loadPlaces` (mock the loader module).
  - `root on the live site renders the Google layout after loadPlaces resolves`.
  - `falls back to buttons when loadPlaces rejects`.
  - `falls back to buttons when the element fires gmp-error`: dispatch the event on the rendered element.
  - `KeyConflictError falls back to buttons`.
  - `Free entry offers only map and buttons in its layout control`.
  - `Pro entry offers all five layouts`.
  - `thumbnail counts as canvas` (stub `RenderTarget.current()` → `thumbnail`): renders the preview and makes no Google load.
  - `preview mode behaves like the live site` (stub → `preview`): calls `loadPlaces`.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** The root listens for `gmp-error` on the Google element through a ref.
- [ ] **Step 4: Run** them plus `npm test`, `npm run typecheck` and `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(framer): Review Spotlight root and Free/Pro entries`.

### Task 7: Build the single-file components

**Files:**
- Create: `framer/build.mjs`
- Modify: `package.json`: script `"framer:build": "node framer/build.mjs"`.
- Modify: `.gitignore`: add `framer/dist/`.
- Modify: `.github/workflows/ci.yml`: add `- run: npm run framer:build` after `npm test` in the `test` job.
- Test: `tests/framer/build.test.ts`

**Interfaces:**
- Produces: `framer/dist/ReviewSpotlightFree.tsx` and `framer/dist/ReviewSpotlightPro.tsx`, each an ES module with `react`, `react/jsx-runtime` and `framer` as bare imports, and nothing else external.

- [ ] **Step 1: Write the failing tests.** The test runs the build with `execFileSync('node', ['framer/build.mjs'])` in `beforeAll`, then:
  - `both files exist and import only react, react/jsx-runtime and framer`.
  - `the Free build contains no gmp-place-details`.
  - `no built file contains an API key`: no match for `/AIza[0-9A-Za-z_-]{20,}/`.
  - `each build has a default export`.
- [ ] **Step 2: Run** `npx vitest run tests/framer/build.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `build.mjs` with esbuild:
  - `bundle: true`, `format: 'esm'`, `jsx: 'automatic'`;
  - `external: ['react', 'react/jsx-runtime', 'framer']`;
  - `minify: false`, so buyers can read it;
  - one entry per component;
  - output named `.tsx`, which Framer’s code files expect;
  - a header comment with the component name, version from package.json, and “for Google reviews”.
  - Free imports only free layouts, so tree-shaking drops the UI Kit paths. If it doesn’t, split the imports until the test passes.
- [ ] **Step 4: Run** the test, `npm test`, and the workflow tests (`npx vitest run tests/ci`). Expected: PASS.
- [ ] **Step 5: Commit** `build(framer): single-file Free and Pro components`.

### Task 8: Buyer guide and listing copy

**Files:**
- Create: `docs/framer/setup-guide.md`, `docs/framer/listing.md`
- Test: `tests/docs/framer-docs.test.ts`

**Interfaces:**
- Consumes: Task 1’s marketplace outcome; the settings names (Task 6).

- [ ] **Step 1: Write the failing test.**
  - The guide mentions, in order:
    - creating a Google Cloud project with billing;
    - enabling “Maps JavaScript API”, “Places API (New)” and “Maps Embed API”;
    - creating a key restricted to the buyer’s domain and those three APIs;
    - finding the place ID;
    - pasting both into the component.
  - It also states the free allowance (“10,000”) and that the editor shows a preview.
  - The listing contains “for Google reviews”, and never “Google Reviews” as a product name.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Write** both docs in O’Media Lab’s voice: use the `omedia-lab-brand` skill; “I”, not “we”; no banned words; figures with sources. The listing follows Task 1’s outcome (marketplace price, or the remix-link route).
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `docs(framer): buyer setup guide and listing copy`.

### Task 9: Deploy into Framer and check live

**Files:** none in the repo (Framer project, Google key).

**Interfaces:**
- Consumes: `framer/dist/*` (Task 7).

- [ ] **Step 1:** With the owner signed in to the Framer connector, create a new project named **“Review Spotlight”**. Add two code files with the contents of `framer/dist/ReviewSpotlightFree.tsx` and `ReviewSpotlightPro.tsx`. Verify both appear as components in the insert menu.
- [ ] **Step 2:** Add a test page with one instance of each Pro layout and each Free layout. Use the O’Media place ID (find it with the owner) and the O’Media browser key (`Website widgets (browser)` in `omedia-lab-saas`).
- [ ] **Step 3:** Publish the project. **Ask the owner** before adding that exact published URL (for example `https://review-spotlight.framer.website/*`, no wildcard domain) to the key’s allowed referrers. That is a Google Cloud change.
- [ ] **Step 4: Verify** on the published page:
  - each layout shows live data;
  - the “Google Maps” attribution is visible;
  - the buttons open the right Google pages;
  - with the page’s URL removed from the key, the Google layouts fall back to buttons.

  Expected: all four hold. Record them in the ledger.
- [ ] **Step 5:** Hand over to the owner for the marketplace submission (listing from `docs/framer/listing.md`, screenshots of the test page).
