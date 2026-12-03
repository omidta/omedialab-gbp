# NZ small-business context for online reviews (as of December 2026)

Research note: about 21 searches and fetches, run on 3 Dec 2026. Several summaries come from search-result snippets rather than full-page reads (marked "snippet"). Many sub-questions in the brief could not be checked in this budget; they are listed under Gaps rather than guessed.

## 1. Which review platforms matter in NZ, by vertical, and do they offer widgets or APIs?

### Takeaway
Google is the default review source for most NZ SMEs. Trades also have strong local platforms (NoCowboys, Builderscrack), and tourism has Tripadvisor. None of the NZ-native trade platforms I checked advertise a public embeddable widget or API for business websites. That leaves room for a widget that brings Google reviews and local trade-platform reputation together.

### Cited Findings
- NoCowboys (trades/services) shows "147,403 ratings online" on its homepage. Posting a job is free for consumers. The homepage mentions no widget, badge, embed or business pricing. — [NoCowboys](https://www.nocowboys.co.nz/)
- Builderscrack ("Trusted by kiwis since 2007") has a "verified" badge, which means it has checked the tradie. Reviews are held for seven days before going public so the tradie can respond. "Open reviews" (requested by the tradie from clients outside the platform) are labelled as such. (Snippet.) — [Builderscrack: how we verify](https://builderscrack.co.nz/how-we-verify)
- Builderscrack's tradie reputation page says tradies can manage reviews in one place, including importing their Google reviews. I found no embeddable website widget described. (Snippet.) — [Builderscrack: Good for trade / reputation](https://builderscrack.co.nz/good-for-trade/reputation)
- Builderscrack has a TrustScore of about 4.5/5 on Trustpilot (roughly 700 reviews). Some tradie reviews complain that the lead-token system makes leads expensive. — [Trustpilot: builderscrack.co.nz](https://ie.trustpilot.com/review/builderscrack.co.nz)
- Tripadvisor: listed businesses get a free official Widget Center. The Content API is aimed at multi-property platforms and reportedly returns only 3 reviews per location. That limit is a third-party claim I have not verified against Tripadvisor's docs. Tripadvisor also sells a B2B "Express Reviews" API for collecting reviews. — [Idukki guide (third-party)](https://idukki.io/blog/embed-tripadvisor-reviews-on-website); [Tripadvisor Content Solutions](https://tripadvisor.shorthandstories.com/tripadvisorcontent-solutions/)
- Many global widget vendors (Elfsight, Common Ninja, Jotform, WordPress plugins) already pull Google, Tripadvisor and Airbnb reviews into websites. — [Elfsight Tripadvisor widget](https://elfsight.com/tripadvisor-reviews-widget/features/); [Common Ninja Reviews Badge](https://www.commoninja.com/widgets/reviews-badge); [WP Tripadvisor Review Widgets](https://wordpress.org/plugins/review-widgets-for-tripadvisor/)

### Inferences
- The likely NZ gap is not "Google reviews on a website", which global tools already do well. It is putting NZ-native trust signals next to Google: NoCowboys and Builderscrack ratings or badges, Master Builders, Qualmark. Global widget vendors don't support these, and the platforms themselves don't seem to offer embeds. Any such integration would need permission or a partnership, because scraping these sites is legally and commercially risky.
- For tourism operators, Tripadvisor's official widgets are limited. A widget combining Google, Tripadvisor and Booking.com reviews, with multilingual display, is a plausible need. The evidence for this is indirect.

### Gaps
- I did not verify whether NoCowboys has a member badge or embed (the homepage only). Its member-area documentation was not checked.
- I did not research Trade Me (seller feedback and Trade Me Services), Neighbourly, Localist, Finda, hipages/Oneflare NZ presence, Rated People, Treatwell/Fresha/Timely reviews, Healthpoint/Whatclinic, Zomato or First Table, Booking.com or Airbnb widgets, or Yelp's NZ relevance. Their API and widget availability is still unknown.
- I found no data on which platforms NZ consumers use most for each vertical.

## 2. How much NZ consumers rely on online reviews

### Takeaway
Recent NZ-only figures on reading reviews are scarce. The best official figure is MBIE's: 67% of consumers seek extra information such as online reviews (2020). Combined ANZ data puts review reading at about 70% of online shoppers. Consumer NZ has published warnings that online reviews can't be trusted.

### Cited Findings
- MBIE's NZ Consumer Survey 2020 found 67% of consumers seek out extra information, such as online reviews, before buying. (Snippet.) — [MBIE NZ Consumer Survey 2020 infographic](https://mbie.govt.nz/dmsdocument/14645-nz-consumer-survey-2020-infographic-pdf)
- A 2021 report covering Australia and NZ together found 70% of online shoppers read reviews, and 40–45% see them as central to purchase decisions. — [Inside Retail](https://insideretail.com.au/business/new-report-examines-the-value-of-customer-reviews-in-e-commerce-202110)
- NoCowboys' blog claims 97% of consumers read online reviews for local businesses (2017). This is a vendor claim with no methodology given and is likely recycled US BrightLocal data. Low reliability. — [NoCowboys blog](https://blog.nocowboys.co.nz/?p=427)
- Consumer NZ has published "Why you can't trust online reviews", which shows consumers are sceptical of reviews. — [Consumer NZ](https://www.consumer.org.nz/articles/why-you-can-t-trust-online-reviews)
- MBIE/Ipsos ran a 2024 NZ Consumer Survey. I could not find a reviews-specific figure in it in the time available. — [MBIE NZ Consumer Survey 2024 findings](https://mbie.govt.nz/dmsdocument/28961-new-zealand-consumer-survey-2024-survey-findings-pdf)

### Inferences
- Reliance on reviews is high but so is distrust. That favours a widget that shows provenance: source platform, verified or unverified status, and a "we show all reviews" statement. It also fits the legal context in section 4.

### Gaps
- No NZ-specific BrightLocal, Google NZ or Consumer NZ 2025–26 statistic was found. The MBIE 2024 and 2022 survey PDFs may contain one but were not read in full.

## 3. NZ SME landscape

### Takeaway
NZ has about 612k–617k enterprises, about 97% of them small (fewer than 20 staff), and most have no employees. Only 53% of NZ businesses have a website, and only about 1 in 4 sole traders do. The addressable market of SMEs with a website is therefore roughly half of all businesses.

### Cited Findings
- MBIE's 2025 factsheet counts 617,334 enterprises, 97.2% of them small. Most have no employees. (The PDF table text was garbled when extracted, so the breakdown needs checking.) — [MBIE small business fact sheets](https://www.mbie.govt.nz/dmsdocument/32448-small-business-and-manufacturing-fact-sheets-2026-pdf)
- business.govt.nz, using Stats NZ Business Demography 2024, counts 612,417 businesses, 97% small: 448,233 have zero employees and 102,399 have 1–5 employees. It defines small as fewer than 20 employees, noting there is no official definition. — [business.govt.nz: data for business](https://www.business.govt.nz/browse-our-resource-library/business-planning-online-learning/data-for-business)
- InternetNZ's 2025 research (750 businesses and 500 consumers, fieldwork 31 Jul–21 Aug 2025) found 53% of NZ businesses have a website and 47% do not, unchanged since 2022. About 1 in 4 sole traders have a site. Reporting headlines say consumers are turning away from social media and that businesses are adopting AI. — [InternetNZ 2025 .nz research](https://internetnz.nz/dotnz-research/2025-nz-consumers-and-businesses-research/); [IT Brief](https://itbrief.co.nz/story/half-of-new-zealand-s-small-businesses-lack-websites-as-consumers-turn-away-from-social-media)
- MBIE published a "Business digital capability" report in May 2026. It exists but I did not read it, and it may hold relevant adoption data. — [MBIE](https://www.mbie.govt.nz/dmsdocument/32326-business-digital-capability-may-2026-pdf)
- Tradie job-management software prices (third-party, may be outdated): Tradify Lite about NZ$48/user/month; Fergus Basic from about NZ$58/month. — [dev.to comparison](https://dev.to/tobydowns/best-job-management-software-for-nz-tradies-in-2026-tradify-vs-fergus-vs-servicem8-59el)
- A vendor blog notes Squarespace Payments isn't available in NZ, so Stripe or PayPal is needed instead. This shows global builders aren't fully localised. — [dev.to builder comparison](https://dev.to/tobydowns/wix-vs-squarespace-vs-webflow-vs-wordpress-best-website-builder-for-nz-small-business-2026-15a8)

### Inferences
- Having no website is a big barrier for about 47% of businesses. A product that works without a website (a shareable hosted review page or a Google Business Profile link page) could reach part of that segment.
- Price anchors: tradie software costs about NZ$50–60 a month. A review widget probably needs to sit well below that, roughly NZ$10–30 a month. This is inference only, with no survey data behind it.

### Gaps
- I found no NZ data on website-builder market share (Wix, Squarespace, WordPress, Shopify, local builders), on typical SME marketing-tool spend, or on attitudes to USD vs GST-inclusive NZD pricing. Clutch's US figures (41% DIY builders, 34% WordPress/Shopify) are US-only and not transferable. — [Clutch](https://clutch.co/resources/state-of-small-business-websites-2025)

## 4. Legal: Fair Trading Act, Commerce Commission, Privacy Act

### Takeaway
NZ has real enforcement precedent on reviews. Bachcare (2019, NZ$117k) was fined for hiding sub-3.5-star reviews and editing out negative comments. The TV Shop / Brand Developers (sentenced Aug 2026, NZ$1.104m) was fined for undisclosed staff reviews and systematically suppressing low ratings. A widget that hides low ratings by default ("show 4+ stars only") creates legal risk for its NZ customers under the Fair Trading Act. Separately, the new Privacy Act IPP3A (in force 1 May 2026) adds notification duties when personal information is collected indirectly.

### Cited Findings
**Fair Trading Act 1986 / Commerce Commission**
- Bachcare was the Commission's first court action over online reviews. It pleaded guilty and was fined NZ$117,000 (NZ$58,500 on each of two charges) in December 2019. Between June 2017 and September 2018 it removed negative comments, and reviews rated below 3.5 stars were not published at all. This created "artificially positive impressions". It came to light because a consumer noticed his review had been edited. — [RNZ, 20 Dec 2019](https://www.rnz.co.nz/news/business/405929/bachcare-fined-for-removing-negative-comments-in-online-reviews); [NZ Law Society](https://lawsociety.org.nz/news/newsroom/rental-company-convicted-and-fined-for-misleading-online-reviews); [Commerce Commission 2019 charge release](https://www.comcom.govt.nz/news-and-media/news-and-events/2019/online-holiday-rental-booking-platform-charged-with-misleading-consumers/)
- Brand Developers Ltd (The TV Shop): the District Court found liability on 12 December 2025, and the sentencing judgment was dated 27 July 2026 and reissued 6 August 2026. The fine was NZ$1.104m from a NZ$1.33m starting point, across 13 charges. Staff were instructed to post reviews without disclosing their affiliation, and at least 473 such reviews were identified. Some staff reviewed products they hadn't used. The company "systematically" moderated or withheld low-rated reviews, affecting thousands. Some staff were incentivised to post. Deputy Chair Anne Callinan said undisclosed staff reviews or removing negative reviews means "you are effectively tricking potential customers". — [Commerce Commission, 2026](https://comcom.govt.nz/news-and-media/news-and-events/2026/the-tv-shop-to-pay-1-104m-for-conduct-that-included-misleading-customers/); [ComCom 2025 liability release](https://www.comcom.govt.nz/news-and-media/news-and-events/2025/district-court-finds-the-tv-shop-staff-wrote-positive-customer-reviews-misled-consumers/); [Sentencing judgment PDF](https://www.comcom.govt.nz/assets/Documents/timeline/Commerce-Commission-v-Brand-Developers-Ltd-Sentencing-Judgment-27-July-2026-Re-Issued-6-August-2026.pdf); [Hesketh Henry, 4 Sep 2026](https://www.heskethhenry.co.nz/insights-opinion/genuine-reviews-only-customer-review-integrity-and-free-claims-under-the-spotlight/)
- Practical guidance drawn from the case by Hesketh Henry: collect only genuine reviews, disclose relationships that may affect independence, and don't suppress or manipulate negative reviews or review systems. — [Hesketh Henry](https://www.heskethhenry.co.nz/insights-opinion/genuine-reviews-only-customer-review-integrity-and-free-claims-under-the-spotlight/)
- Consumer NZ reports that Commission guidance says businesses should not write, request or publish fake reviews. — [Consumer NZ](https://www.consumer.org.nz/articles/why-you-can-t-trust-online-reviews)
- Comparators: the US FTC, Australia's ACCC and WA Consumer Protection, the UK CMA and the OECD all say not to solicit reviews only from happy customers (no review gating). They also say incentives must not depend on positive reviews, should go equally to all customers, and should be disclosed. — [FTC: soliciting and paying for reviews](https://www.ftc.gov/business-guidance/resources/soliciting-paying-online-reviews-guide-marketers); [ACCC](https://www.accc.gov.au/consumers/advertising-and-promotions/online-reviews-for-product-and-services); [WA Commissioner](https://www.wa.gov.au/government/announcements/the-commissioner-the-good-the-bad-and-the-fake-what-know-about-online-reviews); [UK CMA guidance](https://www.gov.uk/government/publications/reviews-guidance-for-online-review-sites/reviews-guidance-for-online-review-sites); [OECD good practice guide](https://www.oecd.org/science-and-technology/good-practice-guide-on-online-consumer-ratings-and-reviews_0f9362cf-en)

**Privacy Act 2020**
- The Privacy Amendment Act 2025 added IPP3A, in force from 1 May 2026. Agencies collecting personal information about a person from a third party must notify that person, unless an exception applies (for example, the person is already aware). The OPC published IPP3A guidance (dated around Oct/Nov 2025). — [Ministry of Justice](https://www.justice.govt.nz/about/news-and-media/news/new-privacy-information-principle-in/); [OPC IPP3A page](https://www.privacy.org.nz/resources-and-learning/a-z-topics/ipp3a/); [OPC IPP3A guidance PDF](https://www.privacy.org.nz/assets/DOCUMENTS/251104-IPP3A-guidance-A1128460.pdf); [PwC NZ](https://www.pwc.co.nz/insights-and-publications/2026-publications/new-indirect-collection-notification-obligations-privacy-act-2025.html)
- The Act covers overseas agencies "in the course of carrying on business in New Zealand". Personal information is information about an identifiable individual. (Snippet.) — [Privacy Act 2020](https://legislation.govt.nz/act/public/2020/31/en/latest/)

### Inferences
- Design implications for an NZ widget. These are my inferences, not legal advice.
  - No hidden minimum-star filter by default. If filtering exists, disclose it ("showing selected reviews") or don't offer it to NZ customers. A "we display all reviews" setting could be a selling point.
  - No review gating in review-request flows, such as sending unhappy customers to private feedback and happy ones to Google. Overseas regulators condemn this outright. NZ has no explicit published rule on it that I found, but the Bachcare and TV Shop reasoning (distorting the overall impression) likely applies.
  - Label staff, incentivised and "open" or requested reviews, as Builderscrack does.
- Privacy: re-displaying Google reviewer names and photos on a business website is arguably an indirect collection and a use or disclosure of personal information. Whether IPP3A applies when the source is publicly available reviews is untested. Exceptions may cover it, but this is unconfirmed. Options include showing first name and last initial, avoiding stored copies of photos, and offering privacy-notice text templates. Collecting customer phone numbers or emails from Xero, ServiceM8 and similar to send review requests needs a purpose consistent with collection (IPP10/IPP11) and a privacy notice.

### Gaps
- I could not retrieve the Commerce Commission's own online-reviews guidance page, so its exact wording on incentives, gating and selective display is unverified.
- I found no OPC guidance specifically on displaying reviews.
- I found no NZ statute or guidance on data residency for SME SaaS. My expectation is that there is no legal requirement for private SMEs, but this is unverified.

## 5. Cultural and accessibility considerations

### Takeaway
The NZ Government Web Accessibility Standard 1.2 requires WCAG 2.2 AA, but only for government agencies. It is a useful benchmark for a widget, and a new Digital Accessibility Standard is due in early 2027. Government guidance shows te reo content marked up with lang="mi" so screen readers pronounce it correctly, and even govt.nz admits some te reo is not marked up properly. Bilingual and macron-safe UI is a credible way for a widget to stand out.

### Cited Findings
- Web Accessibility Standard 1.2 requires WCAG 2.2 Level AA, with some exceptions. It is mandatory for public service and Executive branch departments, not private business. — [digital.govt.nz: about the standard](https://digital.govt.nz/standards-and-guidance/nz-government-web-standards/web-accessibility-standard-1-2/about-the-web-accessibility-standard)
- A draft Digital Accessibility Standard will replace version 1.2, starting in early 2027. — [Digital Accessibility Standard (large print)](https://www.digital.govt.nz/assets/Standards-guidance/NZ-government-web-standards/DAS/Digital-Accessibility-Standard-DAS-Large-print.pdf) (snippet)
- Government accessible-language guidance uses lang="mi" to mark te reo Māori passages so screen readers pronounce them correctly. — [digital.govt.nz accessible language](https://www.digital.govt.nz/standards-and-guidance/design-and-ux/accessibility/accessible-language)
- govt.nz's own accessibility statement lists "Some Te Reo Māori not marked up correctly" as a known issue. — [govt.nz accessibility statement](https://www.govt.nz/about/the-govt-nz-website/accessibility-statement/)

### Inferences
- Widget features with low cost and high signal: te reo or bilingual UI strings (for example "Ngā arotake" for reviews, to be checked with a speaker), correct handling of UTF-8 macrons in reviewer names and text, lang attributes, and WCAG 2.2 AA compliance (keyboard navigation for carousels, pause controls, contrast).

### Gaps
- I found no data on how much te reo NZ business websites use, on Māori business review behaviour, or on Māori tourism (for example, a NZMTB programme) and Ahuwhenua review needs. Te Taura Whiri macron guidance was not checked.

## 6. Key verticals and NZ-specific integrations

### Takeaway
Trades are the clearest NZ-specific opportunity. They rely on Google plus NoCowboys and Builderscrack, and use NZ job-management tools (ServiceM8, Fergus, Tradify). Review-request automation for these tools mostly runs through Zapier or add-ons rather than native features, which leaves room for a native "job completed → review request" integration feeding a website widget.

### Cited Findings
- ServiceM8 has a Customer Feedback add-on for requesting Google reviews, and Zapier integrations (for example Word of Mouth Pro) send review requests when a job is completed. — [ServiceM8 update](https://www.servicem8.com/updates/google-reviews-improvement); [Zapier ServiceM8 → Word of Mouth Pro](https://zapier.com/apps/servicem8/integrations/word-of-mouth-pro/255711368/send-word-of-mouth-pro-review-requests-when-new-jobs-are-completed-in-servicem8)
- Sources conflict on whether Fergus and Tradify have native review-request automation. One agency blog says they don't, another implies some do. Neither is authoritative. — [atelierlabs blog](https://atelierlabs-site-preview.pages.dev/blog/google-reviews-tradies-automated/); [sora-solutions blog](https://sora-solutions.vercel.app/blog/automating-review-requests-tradies)
- ReviewNudger (listed on Capterra NZ) sends one neutral Google review request by text after payment, via Zapier. — [Capterra NZ](https://www.capterra.co.nz/software/1110974/ReviewNudger)
- Builderscrack lets tradies import Google reviews into their profile. (Snippet.) — [Builderscrack reputation](https://builderscrack.co.nz/good-for-trade/reputation)
- Tourism accommodation has NZ enforcement history (Bachcare). Review integrity is a live issue for NZ holiday-rental operators. — [RNZ](https://www.rnz.co.nz/news/business/405929/bachcare-fined-for-removing-negative-comments-in-online-reviews)

### Inferences
- Candidate gaps for an NZ-focused widget:
  1. Combine Google with NZ trade platforms (NoCowboys, Builderscrack), plus badges for membership bodies (Master Builders, Registered Master Plumbers, Qualmark, LBP licence).
  2. Native triggers from Xero (invoice paid), ServiceM8, Fergus, Tradify and Timely for review requests that don't gate, with consent and privacy notices built in.
  3. Compliance by design for the Fair Trading Act (no hidden filtering, labelled requested or incentivised reviews), marketed using the TV Shop NZ$1.1m precedent.
  4. NZD and GST-inclusive pricing, te reo bilingual UI, WCAG 2.2 AA.
  5. Multilingual review display for tourism.
  6. A hosted review page for the 47% of businesses with no website.

### Gaps
- I did not verify native APIs or partner programmes for Xero, Fergus, Tradify, Timely, NoCowboys, Builderscrack or Trade Me.
- Not researched: hospitality (First Table, Zomato's NZ status), health (Healthpoint and health-practitioner advertising rules on testimonials, which may restrict reviews for regulated health practitioners), real estate (agent review platforms such as RateMyAgent), professional services, and beauty (Timely/Fresha/Treatwell review features).
- Not researched: Qualmark, Master Builders and "Tradie of the Year" badge-licensing terms.
