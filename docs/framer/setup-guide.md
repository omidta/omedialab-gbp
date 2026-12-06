# Review Spotlight setup guide

Review Spotlight shows your business’s Google rating and reviews on your Framer site. It needs two things from you: a Google API key and your place ID. (The Rating badge and Buttons layouts need only the place ID; skip to step 4 for those.) Setup takes about 15 minutes. Your key stays in your own Google account, and so does the bill.

## 1. Create a Google Cloud project with billing

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a Google Cloud project, for example “My site widgets”.
2. Turn on billing for the project (**Billing → Link a billing account**). Google requires a card even when your use stays inside the free allowance.

## 2. Enable the APIs

In **APIs & Services → Library**, enable:

- **Maps JavaScript API**: loads Google’s Places boxes (Pro layouts).
- **Places API (New)**: the data behind those boxes.
- **Maps Embed API**: the map layout.
- **Places UI Kit API**: required for the Pro boxes. Without it they can’t load, and the component shows only the buttons.

## 3. Create a key and restrict it

1. In **APIs & Services → Credentials**, choose **Create credentials → API key**.
2. **Restrict the key** before you use it:
   - **Application restrictions → Websites**: add your domain, for example `https://www.example.com/*` and `https://example.com/*`. Add your Framer staging domain only if you want the live boxes there too.
   - **API restrictions → Restrict key**: tick only the APIs from step 2.
3. Copy the key. It starts with `AIza`.

A key restricted to your domain is safe in a public page: Google refuses it anywhere else.

## 4. Find your place ID

Open [Google’s Place ID Finder](https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder), search for your business, and copy the ID. It usually starts with `ChIJ`.

## 5. Paste both into the component

1. Drop **Review Spotlight Free** or **Review Spotlight Pro** onto your page. For Free you can also press **Copy Free component** on the preview page, then paste on your canvas.
2. Paste the key into **Google API key** and the ID into **Place ID**.
3. **Pro only:** paste the licence key from your purchase email into **Licence key**. Without a valid key, Pro’s Google boxes show the review buttons instead. One licence covers one website.
4. Pick a layout, then set your colours, font and corner radius.
5. Pick a **Panel**: **Floating** (the default) is frosted and see-through with a soft shadow, so it sits well on photos and coloured sections. **Flat** is a solid surface with a thin border. The plain buttons have no panel.
6. Publish.

The full box is at most 400px wide and scrolls inside after about 560px, so it fits beside other content.

## What you see where

- **In the Framer editor and Framer’s Preview window** you see a placeholder (“Your business”, grey stars, “Rating from Google”) in your colours and font. Your real name and rating appear only on the published site. Framer’s editor and Preview run on a domain every Framer user shares, so your key shouldn’t allow it, and the placeholder keeps your free allowance for real visitors.
- **On your published site** the component loads Google. If Google refuses the key there (for example on a domain you didn’t add), or the box doesn’t load within about 12 seconds, it shows the “Leave a review” and “See all reviews” buttons instead, so visitors always get a way to your reviews.

## What it costs

| Layout | Google charge |
|---|---|
| Buttons | None. They are plain links to Google. |
| Rating badge | None, and no key needed. You type your rating and review count; update them when they change. Turn on Buttons to add the two review buttons beside it, in one line. |
| Map | None. The Maps Embed API has no charge and no limit. |
| Full box (Pro) | One Places UI Kit load per page view. The first 10,000 loads a month are free per billing account, then about USD 1 per 1,000. |
| Compact card, compact strip and minimal strip (Pro) | One load per page view. I expect the same free 10,000 a month; Google doesn’t list the compact box among its higher-priced elements. Check your first month’s billing report. |

Source: Google Maps Platform pricing, checked December 2026. Prices change, so check [Google’s pricing page](https://mapsplatform.google.com/pricing/) before you launch.

To be safe, set a budget alert in **Billing → Budgets & alerts**.

## Troubleshooting

- **Buttons show instead of the box:** the key doesn’t allow this domain, or an API from step 2 isn’t enabled (most often Places UI Kit API). Fix the key in the Cloud console; the change can take a few minutes.
- **The editor shows “This place ID looks wrong”:** copy the ID again from the Place ID Finder, without spaces.
- **Nothing shows on the live site:** the place ID is empty.
- **Pro shows buttons and the editor says “This licence key isn’t valid”:** copy the key again from your purchase email. A refunded purchase’s key stops working.

Questions or setup help: [NEED: contact link or email for buyer support]

Checked by Omid.
