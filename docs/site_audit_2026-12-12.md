# NewCo Studio site audit — 12 December 2026

**Site:** https://studio.newcopacks.co.uk/ (repo `newco-studio-site`)
**Bar:** 9.0/10 on every pillar. A page clears the bar only when **every** pillar is at least 9.0. The overall score is the unweighted mean, so a clean technical build cannot hide a failed first screen.
**Result:** **0 of 25 public HTML pages clear 9.0.** Mean overall across the 22 sitemap URLs is **6.4**. The highest indexable commercial page is `/work/` at **7.4**. The homepage is **5.8**.

No live page was edited in this run.

## How this was scored

Rendered every public HTML file from this repo with `python3 -m http.server` and headless Chrome at **340×740** and **1440×900**. Above-the-fold copy, price tokens, button positions, overflow, and contrast were measured in the layout, then checked against screenshots. Titles, descriptions, headings, JSON-LD, internal links, and `llms.txt` were parsed from source.

A control with `opacity: 0` is not counted as a visible button. On the homepage the sticky “Get a free quote” bar is in the DOM at the bottom of a 340px screen and is invisible (`opacity: 0`, `pointer-events: none`) until a hero button has scrolled off the top. Those hero buttons start at **y = 833px**.

**Pillars**

| Pillar | 9.0 means |
| --- | --- |
| Visuals & above the fold | One offer readable in three seconds, a visual hook inside the first viewport at both widths, real whitespace, no horizontal overflow, tap targets that meet WCAG 2.2 AA (24px). |
| CRO, copy & funnel | One primary action, the price said once above the fold, no internal stage directions, a visible path to `/quote/` and, on shop and guide pages, to the Counter Book (£11.99) and `/guides/mtd-quarterly-checklist/`. |
| National UK SEO & schema | Unique title 50–60 characters, meta description 140–160 characters, one `h1`, valid JSON-LD with `areaServed: United Kingdom`, no `LocalBusiness`, no `MerchantReturnUnspecified`, no Oxfordshire framing on a national URL, internal links that match `llms.txt`. |
| Technical, performance & accessibility | No broken internal links, compressed images with `alt`, labelled fields, AA contrast, no horizontal overflow. |
| Trust & compliance | GBP prices, studio VAT (“VAT is not charged”) distinct from Etsy VAT, a real privacy notice and returns wording, no public phone, home address or postcode, no fake reviews, no unapproved HMRC endorsement. |

**What was not a lab score.** Transfer size on the loopback server was about 124–170KB of HTML, CSS and fonts (up to ~246KB on `/work/` once images loaded) and about 1.0s to network idle. That is not a Lighthouse or CrUX score. Sampled text contrast passed WCAG AA. The quote-page CTA measured **4.79:1**, which passes and sits close to the 4.5 floor.

**Scope.** All 22 `sitemap.xml` URLs, plus three public HTML files the sitemap correctly omits. Excluded: `/demos/` (`robots.txt` Disallow, `noindex`), `_fulfilment/` templates, and `assets/social/source/posts.html` (artwork boards).

**Sitemap check.** Every sitemap URL has a file. Not in the sitemap, correctly: `/thanks.html` and `/404.html` (`noindex`), `/one-page-websites/` (`noindex`, canonical to `/websites-99/`).

## 1. Scorecard

Sorted with the weakest overall first. Scores are out of 10.

| Page | Visual | CRO | SEO | Tech | Trust | Overall | Single biggest defect |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/oxfordshire/oxford/` | 4.0 | 3.5 | 5.5 | 8.0 | 7.5 | **5.7** | 146-word local essay, three prices, no photo; the buttons are below a 340px screen. City schema on a studio with no Oxford premises. |
| `/oxfordshire/wallingford/` | 4.0 | 4.0 | 5.0 | 8.0 | 7.5 | **5.7** | Same pattern. Title is 48 characters. ~1,500 words of market colour before the job is a £99 page or a £19 fix. |
| `/` | 4.0 | 3.0 | 6.0 | 8.0 | 8.0 | **5.8** | Phone first screen is a price wall and has **no visible button**. Desktop fold contains **17** price tokens and three equal CTAs. |
| `/oxfordshire/didcot/` | 4.0 | 4.0 | 5.5 | 8.0 | 7.5 | **5.8** | 139 words, including three “no Didcot office” denials, before any button. Description is 115 characters. |
| `/websites-99/` | 4.0 | 3.5 | 6.5 | 8.0 | 8.0 | **6.0** | The £99 sales page shows £99 five times on a phone and no example photo. First in-flow button is below the fold. |
| `/new-year-website-99/` | 4.0 | 3.5 | 6.5 | 8.0 | 8.0 | **6.0** | A second URL for the same £99 page. Same text wall. No link to `/spreadsheets/`. |
| `/website-fixes/` | 4.0 | 4.0 | 6.0 | 8.0 | 8.0 | **6.0** | £19 five times and the VAT sentence twice in the first phone screen. No before/after. |
| `/guides/mtd-quarterly-checklist/` | 5.0 | 3.5 | 5.0 | 8.0 | 8.5 | **6.0** | **Zero** inbound links from other HTML. Sticky CTA is “Get a free quote”, not the checklist or the £11.99 book. Title 72 / description 99. |
| `/websites/` | 4.5 | 4.0 | 6.5 | 8.0 | 8.0 | **6.2** | Hub page restates £299, £99 and £19 in prose and shows no offer visual. Title is 43 characters. |
| `/uk-tax-year-2026-27-key-dates/` | 5.0 | 4.5 | 6.5 | 7.5 | 8.0 | **6.3** | ~12,700px article. Counter Book and the MTD checklist are absent from the first screen. The checklist is not linked at all. |
| `/faq/` | 5.0 | 4.5 | 6.5 | 8.0 | 7.5 | **6.3** | Opening answers repeat the whole price list. The sentence “Prices as stated. VAT is not charged.” appears **27** times. |
| `/website-299/` | 4.5 | 4.5 | 7.0 | 8.0 | 8.0 | **6.4** | £299 and both £149.50 halves before any picture of a 5-page site. No link to `/spreadsheets/`. Page is ~11,500px. |
| `/quote/` | 5.0 | 4.5 | 6.0 | 8.5 | 8.5 | **6.5** | The form is the page, and on a 340px screen it starts under a price essay and the 14-day cancellation line. |
| `/spreadsheets/` | 5.5 | 4.0 | 7.0 | 8.0 | 8.0 | **6.5** | At both widths the fold quotes **£99 and £299**. £11.99 and “Buy on Etsy” sit below the fold. Mobile shows no product image. |
| `/pricing/` | 5.5 | 4.5 | 6.5 | 8.0 | 8.5 | **6.6** | Mobile fold is one paragraph of three prices. The three cards appear only after a second heading. Desktop fold has 11 price tokens. |
| `/about/` | 5.0 | 5.5 | 7.0 | 8.0 | 8.5 | **6.8** | Opens with the three website prices. No photograph. Description is 123 characters. |
| `/99-website-one-off-vs-monthly/` | 5.0 | 6.0 | 7.5 | 8.0 | 8.0 | **6.9** | The comparison is real and dated, but £99 is said five times before the table is the focus. Title is 61 characters. |
| `/delivery/` | 5.5 | 6.0 | 6.5 | 8.0 | 8.5 | **6.9** | Returns wording is sound. Title is 35 characters, so the snippet under-explains a page people need when they are about to pay. |
| `/standards/` | 6.0 | 6.0 | 6.5 | 8.0 | 8.5 | **7.0** | Annotated phones are the right artefact. On a 340px screen they start below the fold. Title is 39 characters. |
| `/guides/small-business-website-cost-uk/` | 5.5 | 6.0 | 7.5 | 8.0 | 8.5 | **7.1** | Sourced ranges and a byline. The first screen is still a list of other people’s prices, with no diagram and no studio visual. |
| `/privacy.html` | 5.5 | 7.0 | 6.5 | 8.0 | 8.5 | **7.1** | A real UK notice (controller, lawful basis, 12-month / six-year retention, ICO). The first screen is an unbroken legal paragraph. |
| `/work/` | 6.5 | 6.0 | 8.0 | 8.0 | 8.5 | **7.4** | Best commercial page. Three example photos are in the desktop fold; on a phone only the top of the first image is in view (y ≈ 630 of 740). |
| `/thanks.html` *(noindex)* | 6.5 | 7.0 | 8.0 | 8.0 | 8.0 | **7.5** | Confirmation is clear. It does not offer the Counter Book to someone who just asked for a site. |
| `/404.html` *(noindex)* | 7.0 | 6.5 | 7.5 | 8.0 | 8.0 | **7.4** | Two recovery buttons are actually in the phone fold. The short page then pulls the price-list footer into a 1440px screen. |
| `/one-page-websites/` *(redirect)* | 7.0 | 6.0 | 7.5 | 6.5 | 8.0 | **7.0** | `noindex` and canonical to `/websites-99/` are right. The hop is `meta refresh` plus `location.replace`, not a server 301. |

### Worst pages, in the order a buyer feels them

1. **`/` (5.8, CRO 3.0).** This is the miss Keith named, and the render is harsher than “4–5×”. On a 1440×900 screen the fold contains these price tokens, in order: £99, £99, £19, £99, £19, £299, £99, £99, £19, £99, £19, £299, £99, £99, £99, £299, £19. The H1 sells two products (“£99, and fixes from £19”). The lead sells a third (£299). Three filled-or-ghost buttons sit on one row: “One-page website, £99”, “Website fix from £19”, “Get a free quote”. The only picture is an illustrated quote card that repeats the prices again. On a 340×740 screen there is no image and no visible button.
2. **`/oxfordshire/oxford/`, `/oxfordshire/wallingford/`, `/oxfordshire/didcot/` (5.7–5.8).** National pages do **not** mention Oxfordshire. These three URLs are in the sitemap anyway, with `areaServed` set to a `City`, and they are absent from `llms.txt` and from the national nav. Each first screen is a local essay. None links to `/spreadsheets/`.
3. **`/websites-99/`, `/new-year-website-99/`, `/website-fixes/` (6.0).** The two products a cold visitor is most likely to buy are introduced as text. The £99 page’s sticky bar has class `mcta off` and the in-flow button is below the fold.
4. **`/guides/mtd-quarterly-checklist/` (6.0) and `/spreadsheets/` (6.5).** The instant-buy path Keith asked about is unwired. See site-wide issue 4.

### What already holds

These are passes, and they are why Technical and Trust sit near 8 rather than near the visual scores.

- No horizontal overflow at 340px or 1440px on any page.
- No broken internal links.
- One `h1` on every real page. No skipped heading levels.
- No `img` missing `alt`. The logo is an empty `alt` inside a link that has `aria-label="NewCo Studio home"`.
- JSON-LD parses on every page. **No `LocalBusiness`. No `MerchantReturnUnspecified`.** Product pages that declare a return policy use `MerchantReturnNotPermitted`, which matches `/delivery/` (finished studio work is not returned; Etsy and Payhip handle download refunds).
- National pages contain no Oxfordshire, Wallingford, Didcot, or Oxford strings.
- No public phone number, street address, or postcode. The quote form collects the buyer’s phone as an optional contact. That is not a published studio number.
- Example sites are labelled as examples. The Google link is “Worked with us? Leave a review”, not a fabricated rating.
- Studio prices are in £. “VAT is not charged” is the studio line. Etsy prices on `/spreadsheets/` and `/delivery/#spreadsheets` say UK VAT is included and that Etsy collects it. Payhip copy says the same for printables.
- The MTD and tax-year pages say they are general information, cite GOV.UK, and do not claim HMRC approval. “Uses the HMRC form boxes you fill in” on `/spreadsheets/` describes SA103-style boxes. It is not an endorsement claim.
- Privacy notice names Keith Bullock as controller, states legitimate interests for outreach to limited companies only, and gives retention and the ICO.
- Hero images that do exist are small WebPs (about 12–55KB). The failure is that most heroes do not use them.

## 2. Top five site-wide issues

### 1. The first screen has no single offer and, on a phone, no button

The type, colour, and spacing are competent. The information design is not. A 340px visitor on `/` sees the brand line twice, an H1 with two prices, a paragraph with three prices, and “Prices as stated. VAT is not charged.” The three real buttons are at 833px, 895px, and 957px. The sticky bar is deliberately hidden until `.hero-ctas` has left the viewport (`assets/site.js`). The same shape — long lead, prices, button below 740px — is on `/websites-99/`, `/website-fixes/`, `/pricing/`, `/quote/`, and the three Oxfordshire pages.

Desktop is not saved by the quote card. Seventeen price tokens and three peer buttons do not make a primary action.

### 2. The VAT sentence and the three prices are pasted until they stop meaning anything

“Prices as stated. VAT is not charged.” count in source:

| File | Times |
| --- | ---: |
| `faq/index.html` | 27 |
| `websites/index.html` | 24 |
| `new-year-website-99/index.html` | 21 |
| `website-299/index.html` | 19 |
| `website-fixes/index.html` | 16 |
| `index.html` | 4 |

It is also inside FAQ JSON-LD answers, so the rich result repeats it too. A buyer cannot tell the price from the disclaimer.

### 3. The quote path talks about itself

`index.html` contains both of the lines Keith flagged:

- “The quote form has moved to its own page.”
- “Questions, on their own page.”

`llms-full.txt` still sends a model to `https://studio.newcopacks.co.uk/#quote` and describes the home page as having the quote form. `llms.txt` correctly points at `/quote/`. Product pages then split the action: the nav goes to `/quote/`, while `/websites-99/`, `/website-299/`, `/website-fixes/`, and `/pricing/` also keep a form at `#quote`.

### 4. The Counter Book and the MTD checklist are not in the buying path

- `/guides/mtd-quarterly-checklist/` is in `sitemap.xml` and `llms.txt`. **No other HTML file links to it.** The tax-year guide, the spreadsheets page, and the homepage footer do not.
- On `/spreadsheets/` at 340px and at 1440px, the prices inside the first viewport are £99 and £299. The £11.99 price and the Etsy button are below the fold. Mobile shows no product shot. The nav button on that page is “Get a free quote”.
- These pages do not link to `/spreadsheets/` at all: `website-299/index.html`, `new-year-website-99/index.html`, `oxfordshire/oxford/index.html`, `oxfordshire/didcot/index.html`, `oxfordshire/wallingford/index.html`.
- The header nav on every page is websites-only. Spreadsheets, when present, are a footer link.

### 5. Snippets, `llms-full.txt`, and three local URLs pull against a national studio

National copy is clean. The index is not.

- Most titles and descriptions miss 50–60 and 140–160. The homepage title is **75** characters and the description is **113**. Full counts are in the appendix.
- Homepage JSON-LD sets `areaServed` to the United Kingdom **and** the string `"Worldwide"`. Oxfordshire pages add a `City`. `llms.txt` does not list those cities. The sitemap does.
- `llms-full.txt` omits `/quote/`, `/spreadsheets/`, `/faq/`, `/work/`, `/websites/`, the MTD guide, and the tax-year guide, and it still advertises `/#quote`.

## 3. Fix pack

Concrete edits. None of these were applied in this audit.

### P0 — the first screen and the two funnels

**P0.1 Rewrite `index.html` so one screen makes one offer.**

- Delete the tagline that repeats the title (`<p class="tagline">`).
- Make the H1 one offer. Recommended: “A one-page website for £99.” Move “fixes from £19” and “£299 fixed, up to 5 pages” to a single line under the first button, or into the existing strip.
- Cut the lead to two short sentences: what the page is, and that a written quote comes first. One mention of £99 in the H1 is enough. Delete the second and third mentions from the lead, the tick list, and the quote-card note.
- One filled button in `.hero-ctas`: “Get a free quote” to `quote/`, or “See the £99 page” to `websites-99/`. Demote the other two to text links under the fold.
- Put a real example in the right-hand column (`assets/hearth-and-crumb.webp` is already 36KB). The illustrated quote card can sit lower.
- Delete the section whose H2 is “Questions, on their own page” and the sentence “The quote form has moved to its own page.” Link “Read the FAQ” and “Get a free quote” in ordinary sentences.
- In the footer “Also” list, add `guides/mtd-quarterly-checklist/` and `uk-tax-year-2026-27-key-dates/`.

**P0.2 Put one visible 48px button inside the first 740px on a 340px screen.**

`assets/site.js` shows `.mcta` only after the hero button has scrolled away. On `/` that button is already below the fold, so the bar never helps the first screen. Either:

- shorten the hero until `.hero-ctas` is inside 740px (preferred), or
- on viewports under 900px, give `.mcta` `opacity: 1` from load when the hero button is not in view.

Do this on `index.html`, `websites-99/index.html`, `new-year-website-99/index.html`, `website-fixes/index.html`, `website-299/index.html`, `pricing/index.html`, `quote/index.html`, and `oxfordshire/*/index.html`. Remove `mcta off` on the £99 pages or replace it with an in-flow button that is actually on screen.

**P0.3 Make `/spreadsheets/` sell the book in the first screen.**

In `spreadsheets/index.html`, move one product into the hero: the Counter Book image, **£11.99 including UK VAT**, and “Buy on Etsy” (`https://www.etsy.com/uk/listing/4610105594`). Delete the £99 / £299 sentence from that hero. Keep the website cross-link in the footer. Change the sticky / nav action on this page to the Etsy button, or add a second sticky that does not say “Get a free quote”.

**P0.4 Link the MTD checklist from the pages a sole trader already visits.**

Add a normal sentence link to `/guides/mtd-quarterly-checklist/` from:

- `spreadsheets/index.html` (next to the Counter Book)
- `uk-tax-year-2026-27-key-dates/index.html` (in the MTD section that already cites the April 2026 threshold)
- `index.html` footer
- `llms-full.txt` page list

On the checklist itself, put “The Counter Book, £11.99 on Etsy” in the hero, and change the sticky CTA from `../../quote/` to the spreadsheets page. The checklist body already links spreadsheets once, at the bottom.

**P0.5 Say the VAT line once.**

Keep a single “Prices as stated. VAT is not charged.” under the price on each commercial page and once in the footer. Remove it from individual FAQ answers and from FAQ JSON-LD `text` fields in:

- `faq/index.html`
- `websites/index.html`
- `website-299/index.html`
- `website-fixes/index.html`
- `new-year-website-99/index.html`
- `websites-99/index.html` (already only once in the body; keep it that way)

### P1 — snippets, quote page, local URLs, llms

**P1.1 Bring indexable commercial titles and descriptions into band.** Exact current lengths are in the appendix. Rewrite at least:

| File | Title now | Description now | Change |
| --- | ---: | ---: | --- |
| `index.html` | 75 | 113 | Cut the brand sentence out of the title. Aim: “One-page websites for £99, UK” plus the studio name, inside 60. Description must add the £299 offer and the 24-hour quote so it reaches 140–160. |
| `websites/index.html` | 43 | 142 | Lengthen the title; description is already in band. |
| `websites-99/index.html` | 43 | 137 | Lengthen both slightly. Description is 3 characters short. |
| `website-fixes/index.html` | 41 | 126 | Lengthen both. |
| `quote/index.html` | 38 | 128 | Lengthen both. |
| `faq/index.html` | 47 | 132 | Lengthen both. |
| `pricing/index.html` | 54 | 104 | Description is the miss. Add timing and “VAT is not charged” once. |
| `guides/mtd-quarterly-checklist/index.html` | 72 | 99 | Cut “(2026/27) \| NewCo Studio” weight from the title. Description should say it is a checklist and point at the book without stuffing. |
| `standards/index.html` | 39 | 146 | Lengthen the title. |
| `delivery/index.html` | 35 | 141 | Lengthen the title so it says files, not parcels, and Etsy downloads. |
| `99-website-one-off-vs-monthly/index.html` | 61 | 145 | Remove one word from the title. |
| `oxfordshire/wallingford/index.html` | 48 | 137 | See P1.3 before polishing a local title. |

`website-299/index.html` (58 / 133), `work/index.html` (52 / 152), `about/index.html` (60 / 123), `spreadsheets/index.html` (52 / 128), and the cost guide (59 / 141) are the closest. Move the short descriptions up into range. Do not pad them with the VAT sentence.

**P1.2 `quote/index.html`: the form is the hero.**

On a 340px screen the first viewport ends on the consumer-cancellation sentence. Move the `<form>` above that essay. Keep the 14-day cancellation as one line under the submit button, linking to `delivery/` rather than only the £299 page. Drop the repeated £299 / £99 / £19 paragraph; the radio labels already state those prices.

**P1.3 Take the three local URLs out of the national index.**

`llms.txt` is the national story. The sitemap contradicts it.

- Add `<meta name="robots" content="noindex">` to `oxfordshire/oxford/index.html`, `oxfordshire/didcot/index.html`, and `oxfordshire/wallingford/index.html`.
- Remove those three `<url>` entries from `sitemap.xml`.
- Leave the files in place so existing links between them still resolve.

If a local page is meant to stay indexable, it needs a different page: one screen, one button, no `City` on the `ProfessionalService`, and about 150 words. The current 1,400-word town essays are not that page.

**P1.4 Repair `llms-full.txt`.**

- Change the quote URL from `https://studio.newcopacks.co.uk/#quote` to `https://studio.newcopacks.co.uk/quote/`.
- Stop describing the home page as containing the quote form.
- Add `/quote/`, `/spreadsheets/`, `/faq/`, `/work/`, `/websites/`, `/guides/mtd-quarterly-checklist/`, and `/uk-tax-year-2026-27-key-dates/`.
- Point the Counter Book at both the Etsy listing and `/spreadsheets/`.

**P1.5 One `areaServed` on national JSON-LD.**

In `index.html` (and the same `@graph` copied onto other national pages), keep `areaServed` as the United Kingdom only. Remove the bare string `"Worldwide"`. The footer line “across the UK and worldwide” can stay as a delivery fact; it should not be a second schema area.

**P1.6 Give `/website-299/` and `/new-year-website-99/` the same footer “Also” links as the homepage**, including `/spreadsheets/`. The £299 page currently has no spreadsheets link.

**P1.7 `/websites-99/index.html` and `/website-fixes/index.html`: one picture, one price.**

Use the existing WebPs above the fold. State £99 or “from £19” in the H1 only. The £99 page’s hero currently links out to the new-year page, the monthly comparison, the cost guide, and pricing before it offers the form.

### P2 — polish after the first screen works

- **Duplicate £99 URL.** `new-year-website-99/index.html` cannibalises `/websites-99/`. Either canonical it to `/websites-99/` for the season, or give it a distinct first screen (date, who it is for) that does not repeat the whole £99 page.
- **`/one-page-websites/index.html`.** There is no `_redirects` or `netlify.toml`. On GitHub Pages this client redirect is the available mechanism. If the site is ever on a host that can 301, replace the `meta refresh`.
- **Schema grammar.** In `website-299/index.html` JSON-LD, “half to start” is lowercase mid-sentence. Fix while touching that block.
- **Breadcrumb hit area.** Crumb links measure about 24px tall, which meets WCAG 2.2 AA (2.5.8) and misses a 44px comfort target. `.brand` is 34px tall. Raise `.crumbs a` and the brand link if you want AAA-sized targets. Do not treat this as the reason the scores are under 9.
- **Chat chips.** `.chat-opts button` is 34px tall under 560px (`assets/site.css`). Raise to 44px.
- **CTA contrast.** Mint `#9CC4B8` on deep green passes. The quote-page button at 4.79:1 is legal and tight. Darken the text or lighten the fill if you want margin.
- **`/privacy.html`.** Pull the first `<h2>` up so the opening screen is a list of topics, not 300 words of one paragraph.
- **`/thanks.html`.** After “your brief is with us”, add one line to the Counter Book. Do not add a second website pitch.
- **Featured price on `/pricing/`.** The dark card is £299. If £99 is the offer you want cold traffic to choose, make that the featured card.

## Appendix — title and description lengths

Character counts, Python `len` on the attribute strings. Band for a 9.0 SEO pillar: title 50–60, description 140–160. Legal and utility titles are allowed to be short; they are still listed.

| URL | Title | Chars | Description | Chars |
| --- | ---: | ---: | --- | ---: |
| `/` | NewCo Studio – online websites for UK small businesses \| £99 one-page sites | 75 | NewCo Studio – online websites for UK small businesses. One-page website £99, fixes from £19. VAT is not charged. | 113 |
| `/websites/` | Websites: £299 fixed, £99, from £19 \| NewCo | 43 | (in band) | 142 |
| `/website-299/` | (in band) | 58 | A website for your small business: up to 5 pages… | 133 |
| `/websites-99/` | One-page website for £99, UK \| NewCo Studio | 43 | …UK studio working online. | 137 |
| `/new-year-website-99/` | (in band) | 56 | (in band) | 152 |
| `/website-fixes/` | Website fixes from £19, UK \| NewCo Studio | 41 | …UK studio working online. | 126 |
| `/work/` | (in band) | 52 | (in band) | 152 |
| `/pricing/` | (in band) | 54 | Compare a small-business website for £299 fixed… | 104 |
| `/faq/` | Small business website questions \| NewCo Studio | 47 | Answers on £299 fixed, £99… | 132 |
| `/quote/` | Get a website quote \| NewCo Studio, UK | 38 | Send a short brief… | 128 |
| `/about/` | (in band) | 60 | NewCo Studio is a UK web studio run by Keith Bullock… | 123 |
| `/guides/small-business-website-cost-uk/` | (in band) | 59 | (in band) | 141 |
| `/guides/mtd-quarterly-checklist/` | MTD quarterly update checklist for sole traders (2026/27) \| NewCo Studio | 72 | A short checklist to run through before each quarterly update. General information, not tax advice. | 99 |
| `/99-website-one-off-vs-monthly/` | £99 website: one-off payment vs a monthly plan \| NewCo Studio | 61 | (in band) | 145 |
| `/standards/` | Example sites, annotated · NewCo Studio | 39 | (in band) | 146 |
| `/delivery/` | Delivery and returns · NewCo Studio | 35 | (in band) | 141 |
| `/oxfordshire/wallingford/` | Wallingford websites, online only \| NewCo Studio | 48 | …No local office. | 137 |
| `/oxfordshire/didcot/` | (in band) | 60 | Remote websites for Didcot… | 115 |
| `/oxfordshire/oxford/` | (in band) | 60 | A £99 one-page site or a fix from £19… | 121 |
| `/spreadsheets/` | (in band) | 52 | UK spreadsheets for sole traders… | 128 |
| `/uk-tax-year-2026-27-key-dates/` | 2026 to 2027 tax year dates \| NewCo Studio | 42 | (in band) | 148 |
| `/privacy.html` | Privacy · NewCo Studio | 22 | How NewCo Studio handles quote requests… | 129 |
| `/thanks.html` | Thanks · NewCo Studio | 21 | Thanks for your quote request… | 93 |
| `/404.html` | Page not found · NewCo Studio | 29 | This page is not on the NewCo Studio site… | 105 |
| `/one-page-websites/` | One-page websites for £99 · NewCo Studio | 40 | (none) | 0 |

## Appendix — measured first screen

Viewport 340×740 unless noted. “Visible buttons” excludes the sticky bar while it is at opacity 0. Word counts include the header.

| URL | Words in fold | £ tokens in fold | Visible in-flow button in fold | Image in fold |
| --- | ---: | --- | --- | --- |
| `/` mobile | 108 | £99, £19, £99, £19, £299 | No. First button at y=833 | No |
| `/` desktop 1440×900 | 204 | 17 tokens (listed in section 1) | Yes, three peer buttons at y=713 | Quote card only |
| `/websites-99/` mobile | 148 | £99 ×5 | No | No |
| `/website-fixes/` mobile | 158 | £19 ×5 | No | No |
| `/pricing/` mobile | 83 | £299, £99, £19 | No | No |
| `/pricing/` desktop | 161 | 11 tokens | Nav only; cards start at the bottom edge | No photo |
| `/quote/` mobile | 107 | £299, £99, £19, £299 | No. Form is below the cancellation line | No |
| `/spreadsheets/` mobile | 112 | £99, £299 | No | No |
| `/spreadsheets/` desktop | 150 | £99, £99, £299, £99 | Nav “Get a free quote” only | Four product shots, prices cropped off |
| `/work/` mobile | 76 | £299, £99 | No | Top of one photo at y≈630 |
| `/guides/mtd-quarterly-checklist/` mobile | 67 | none | No. H1 starts at y=341 | No |
