# Product brief: NZ business profile page with Google reviews

Date: 2026-12-03. Status: concept agreed in brainstorm, build approach not yet chosen.
Working name: "O'Media Profile" (placeholder).

## The idea in one line

A one-page business profile for social media bios: Google reviews, tap to call, booking, contact form and a showcase. AI builds it in about 5 minutes, so NZ small businesses don't need a website.

## Why

- About half of NZ businesses have no website (InternetNZ 2025), but their customers find them on Instagram, Facebook and TikTok.
- Existing review widgets are USD-priced, view-capped, and often break Google's rules or NZ law by gating or hiding reviews or selling "SEO stars". See `reports/Google reviews widgets for NZ.md`.
- Link-in-bio tools (Linktree-style) don't put reputation first, and they have no NZ focus.

## Who it's for

- First: professional services and sole traders (accountants, consultants, advisers), plus tradies, mobile beauty, photographers, tour guides, home businesses.
- Later: businesses with websites and agencies, through a website widget (Framer and any site).

## The page (fixed layout; sections can be switched on or off but not moved)

1. **Header:** logo or photo, name, trade or profession, area served.
2. **Quick actions:**
   - **Call:** tap to call (+64). It is hours-aware: after hours it shows "Closed now — send a message".
   - **Text:** SMS with a pre-filled message.
   - **WhatsApp.**
   - **Book.**
   - **Directions:** can be hidden for home-based and service-area businesses. Phone can be hidden too.
3. **Google reviews:** rating, review count, newest reviews shown unedited with Google's required attribution, a "See all on Google" link and a "Leave us a review" button.
4. **Services:** list with optional starting prices.
5. **Gallery or portfolio.**
6. **Credentials and badges:** only those the owner adds (e.g. Master Builders, CA ANZ, Qualmark).
7. **Booking:**
   - Level 1: booking request (service, preferred day and time). The owner confirms by SMS or email.
   - Level 2: connect an existing booking page (Google Calendar appointment schedule, Microsoft Bookings, Timely, Fresha, Calendly) as a button or embed.
   - No own calendar: Google and Microsoft already provide one.
8. **Contact form:** questions set by the theme, spam protection, privacy notice, sent to the owner by email or SMS, short retention.
9. **Footer:** social links, optional te reo greeting, "Made with O'Media" on the free tier.

## Themes

- **Fixed layout.** Themes change only the graphics, colours, fonts and light/dark mode. Content is separate.
- **Theme bank by business type:**
  - Professional services
  - Trades
  - Hospitality
  - Health & beauty
  - Tourism
  - Retail
- **Each theme also sets** the default wording, contact-form questions and review-request timing.
- **Optional te reo labels** come from a fixed, checked set, not AI-generated. Seasonal variants (Matariki, Christmas) come later.

## AI design assistant

- **Building a page:** the owner describes the business in one line or gives an Instagram handle. The AI picks a theme, writes the headline, about text and services, sets the form questions, and connects reviews. The owner refines it by chat and approves before publishing.
- **The AI fills slots only.** It can't change the layout.
- **Guardrails:** it never writes reviews, testimonials, credentials or claims. Badges appear only if the owner adds them. Google data only pre-fills fields, which the owner confirms and saves as their own.
- **Phasing:** launch with first-draft-plus-manual-edit. An ongoing chat editor is a paid upgrade.
- **Model:** Claude API, using a small model for routine edits.

## Growth features

- **"Leave us a review" button and printable QR kit** per theme: cards, counter stand, sticker.
- **Live rating badge** for email signatures and Xero invoices or quotes.
- **Click stats for the owner:** visits, calls, bookings, form sends. No visitor tracking.
- **New-review alert and reply coach.** Replies are confidentiality-safe for professional services.
- **Team shout-outs:** reviews that name a staff member show on that person's profile. Recognition only, no quotas.
- **Loyal-client prize draw:**
  - Entries come from visits, jobs or referrals, never from leaving a review.
  - Review requests are a separate, identical ask to everyone.
  - Ships with a terms template and a privacy opt-out.
- **Referral rewards** (voucher when a referred friend books).

## Rules we design around (non-negotiable)

- **Google:**
  - No incentives for reviews. No review gating.
  - Places API: no storing reviews, only `place_id`. Fetch live and show full attribution.
  - Business Profile API: store at most 30 days, no aggregation or manipulation.
- **NZ Fair Trading Act:** show reviews unedited and all ratings, so no hidden star filter by default (Bachcare NZ$117k, The TV Shop NZ$1.1m). No fake or invented claims.
- **NZ Privacy Act 2020 (including IPP3A from May 2026):** privacy notice on forms and draws, opt-out, minimal retention.
- **No "SEO stars" claims.** Google ignores self-serving review markup. LocalBusiness markup only.

## Draft pricing (to validate; NZD incl. GST, month-to-month)

| Plan | Price (draft) | Includes |
|---|---|---|
| Free | $0 | Page with branding, rating + 2–3 reviews, links, call, contact form, monthly view cap |
| Pro | ~$12/mo | No branding, all review features, booking, gallery, services, QR kit, signature badge, stats |
| Growth | ~$29/mo | Review requests, reply coach, loyal-client draw, referrals, AI chat editor |
| Agency | TBD | Many clients, white-label, website widget |

Free-tier caps depend on Google Places per-call cost, because every page view fetches live. Check before launch.

## Roadmap

1. **v1:** profile page, themes, AI first draft, Google reviews (Places, live), call, text, WhatsApp, directions, booking levels 1–2, contact form, review button, QR kit, stats.
2. **v2:** Business Profile API (all reviews, owner sign-in) once Google approves, reply coach, new-review alerts, signature badge, Growth plan features.
3. **v3:** website widget for Framer and other sites, agency mode, integrations (Xero, Karbon, ServiceM8, Fergus).

## Open items

- Product name and domain (e.g. `reviews.omedia.co.nz/<business>` or a separate brand).
- Google Places per-call cost and whether short server-side caching is allowed. This sets free-tier caps.
- How "loyal clients" are identified for the draw: integration, uploaded list or QR check-in.
- NZ promotional prize draw rules and testimonial rules per profession (lawyers, financial advisers, health).
- Exact booking features in Google and Microsoft plans.

## Relationship to the earlier design doc

`2026-12-03-google-reviews-saas-design.md` (Places-first backend) is partly superseded:

- **Caching:** its DynamoDB review cache breaks Places terms. Reviews must be fetched live. Only `place_id` and owner-entered content are stored.
- **Scope:** it assumed the website widget came first, but the profile page now leads.

It will be revised when we choose the build approach.
