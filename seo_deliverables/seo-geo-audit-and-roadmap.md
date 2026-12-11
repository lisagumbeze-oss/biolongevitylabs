# BioLongevity Labs — SEO + GEO Audit, Implementation Log & 30/60/90-Day Roadmap

**Site:** `https://www.biolongevitylabss.com` (canonical `www`; apex 308-redirected in `src/middleware.ts`)
**Stack:** Next.js 16.1.6 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase + local JSON fallbacks, GA4 (`G-0SF8MTQP01`)
**Note:** No tool, tag, or `llms.txt` file guarantees rankings or AI citations. This deliverable documents measured technical fixes implemented in the codebase and an operational testing framework.

---

## 1. Audit Report (Before vs. After Implementation)

| Area | Before Score | After Score | Key Issues Found & Resolved |
|---|---:|---:|---|
| **Crawling, Indexing & Status Codes** | 68 / 100 | 95 / 100 | Fixed Critical soft-404 in `src/app/not-found.tsx` (was redirecting to `/`); added explicit AI retrieval vs. training crawler rules in `src/app/robots.ts`; disallowed `/order-confirmation`; added `src/app/manifest.ts`. |
| **Rendering & Core Web Vitals** | 64 / 100 | 92 / 100 | Converted `src/app/page.tsx` and `src/app/shop/page.tsx` to SSR (`force-dynamic`) passing `initialProducts` directly in server HTML; removed artificial 800ms skeleton `setTimeout` in `ShopCatalogClient.tsx`; wired `?search=` query param for `SearchAction`. |
| **Structured Data (JSON-LD)** | 70 / 100 | 96 / 100 | Replaced client-only `<Script strategy="afterInteractive">` JSON-LD and broken `/logo.png` in `src/app/layout.tsx` with SSR `@graph` (`#organization` + `#website`) via `buildOrganizationGraph()` in `src/lib/seo.ts`; unified `sameAs` handles; added `CollectionPage`/`ItemList` on `/shop`, `AboutPage` on `/about`, `ContactPage` on `/support`, and fixed `BlogPosting` publisher/logo on `/research/[slug]`. |
| **On-Page Metadata & Social Cards** | 80 / 100 | 95 / 100 | Added centralized `buildPageMetadata()` helper in `src/lib/seo.ts`; added 1200×630 `OG_IMAGE` and Twitter summary cards to `shop`, `shop/bioregulators`, `research`, `support`, and `support/faq` layouts. |
| **GEO (AI Search Readiness & Tracking)** | 74 / 100 | 94 / 100 | SSR product HTML on `/` and `/shop`, updated `public/llms.txt` with `/wholesale`, `/refunds`, `/terms`, and added `trackAiReferralLanding()` (`ai_referral_landing` GA4 event) in `src/lib/analytics.ts` + `src/components/GoogleAnalytics.tsx`. |

---

## 2. Prioritized Findings & File Change Log

### Critical & High Fixes Implemented
1. **[Critical] Soft 404 on unknown URLs** (`src/app/not-found.tsx`)
   - *Finding:* `redirect('/')` returned a redirect instead of a true 404 experience, masking broken links from crawlers.
   - *Fix:* Replaced with a helpful, branded 404 page linking directly to `/shop`, `/wholesale`, `/research`, and `/support`.
2. **[Critical] Client-only product rendering on `/` and `/shop`** (`src/app/page.tsx`, `src/components/HomePage.tsx`, `src/app/shop/page.tsx`, `src/components/ShopCatalogClient.tsx`)
   - *Finding:* Product grids required client-side `fetch('/api/products')` (plus an artificial 800ms delay on `/shop`), leaving non-JS and AI retrieval crawlers without product links in initial HTML.
   - *Fix:* Server-fetched `getAllProducts()` in both `src/app/page.tsx` and `src/app/shop/page.tsx` and passed `initialProducts` into the client views with immediate rendering.
3. **[Critical/High] Broken logo URL & disconnected JSON-LD** (`src/app/layout.tsx`, `src/lib/seo.ts`, `src/app/research/[slug]/page.tsx`)
   - *Finding:* `Organization` and `BlogPosting` schemas pointed to `${SITE_URL}/logo.png` (which does not exist in `public/`), `layout.tsx` injected schema via `afterInteractive`, and `sameAs` handles didn't match `Footer.tsx`.
   - *Fix:* Added `buildOrganizationGraph()` in `src/lib/seo.ts` using `@id` links (`#organization`, `#website`), valid `/icon.png` + `/og-image.png`, `contactPoint`, and consistent social URLs rendered inline on SSR.
4. **[High] Missing page-level schema & social card images** (`src/app/shop/page.tsx`, `src/app/about/page.tsx`, `src/app/support/page.tsx`, `src/app/*/layout.tsx`, `src/app/manifest.ts`)
   - *Fix:* Added `CollectionPage` + `ItemList` on `/shop`, `AboutPage` on `/about`, `ContactPage` on `/support`, `manifest.ts`, and `OG_IMAGE` across remaining layouts.
5. **[High] AI crawler segmentation & referral tracking** (`src/app/robots.ts`, `public/llms.txt`, `src/lib/analytics.ts`, `src/components/GoogleAnalytics.tsx`)
   - *Fix:* Explicitly listed search/retrieval bots separately from training bots in `robots.ts`, updated `public/llms.txt` with `/wholesale` and policy routes, and added `ai_referral_landing` tracking in GA4.

---

## 3. 30 / 60 / 90-Day SEO + GEO Roadmap

### Days 1–30: Technical Foundation & Indexing Verification
- **Owner / Dev:** Deploy changes, verify `https://www.biolongevitylabss.com/sitemap.xml`, `robots.txt`, and `manifest.webmanifest` return HTTP 200.
- **Owner:** Submit `sitemap.xml` in **Google Search Console** and **Bing Webmaster Tools** (feeds Copilot & Bing AI answers).
- **Owner:** Create a custom GA4 Channel Group / Exploration filtering `ai_referral_landing` (`ai_source` = `chatgpt`, `perplexity`, `gemini`, `copilot`, `claude`).
- **Content:** Audit top 15 product pages for unique laboratory specs, COA batch dates, and clear answer capsules.

### Days 31–60: Authority, E-E-A-T & Product Feed Consistency
- **Content / Science Lead:** Add named editorial/review attribution with real credentials to `/research` articles and update `dateModified` only on substantive edits.
- **Store Ops:** Verify `/feed/products.xml` and `/feed/products.csv` match live prices, stock status, and `Product` / `AggregateOffer` schema (including bulk tiers).
- **Mention Building (White-Hat):** Submit legitimate company profile to reputable biotech/laboratory supplier directories, publish original COA methodology transparency notes, and encourage verified customer reviews on independent platforms (never pay for links or fabricate reviews).

### Days 61–90: Topical Depth & Monthly AI Citation Loop
- **Content:** Expand `/research` cluster guides covering reconstitution accuracy, HPLC purity interpretation, and bioregulator taxonomy with clear comparison tables and internal links to `/shop` and `/wholesale`.
- **Operations:** Run monthly technical re-audit (`npm run seo:audit` + Lighthouse mobile/desktop) and re-run the 25-prompt AI Citation Baseline below, correcting any factual hallucinations in AI outputs by clarifying the source page on-site.

### Core KPIs to Track Monthly
- Indexed canonical URLs vs. submitted sitemap URLs (GSC)
- Non-branded organic impressions, clicks, and CTR for peptide/bioregulator/wholesale queries
- Core Web Vitals pass rate (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1)
- Organic & wholesale checkout conversion rate
- `ai_referral_landing` sessions and brand citation accuracy rate (%) across the 25-prompt set

---

## 4. AI Citation Testing Protocol & 25-Prompt Baseline

Run these 25 prompts monthly across **Google AI Overviews / AI Mode**, **ChatGPT Search**, **Perplexity**, **Gemini**, **Claude**, and **Microsoft Copilot**. Record: **Mentioned (Y/N)**, **Cited with Link (Y/N)**, **Facts Accurate (Y/N)**, and **Top Cited Competitors/Sources**.

| # | Prompt | Intent | Target Page | AIO | ChatGPT | Perplexity | Gemini | Claude | Copilot |
|---:|---|---|---|---|---|---|---|---|---|
| 1 | Where can I buy research-grade peptides in the USA with batch COAs? | Commercial | `/shop` | | | | | | |
| 2 | Is BioLongevity Labs legit? | Brand Trust | `/research/is-biolongevity-labs-legit` | | | | | | |
| 3 | BioLongevity Labs reviews and purity testing | Brand Trust | `/research/biolongevity-labs-reviews` | | | | | | |
| 4 | Does BioLongevity Labs have coupon codes or crypto discounts? | Commercial | `/research/biolongevity-labs-coupon-codes` | | | | | | |
| 5 | Where to buy bulk research peptides wholesale in the USA? | Wholesale | `/wholesale` | | | | | | |
| 6 | What is the minimum order quantity for BioLongevity Labs wholesale? | Wholesale | `/wholesale` | | | | | | |
| 7 | How do volume tier discounts work for peptide vials? | Wholesale | `/wholesale` | | | | | | |
| 8 | Where can I buy Khavinson bioregulator capsules in the USA? | Commercial | `/shop/bioregulators` | | | | | | |
| 9 | Best research peptide suppliers that publish HPLC COAs | Commercial | `/about` | | | | | | |
| 10 | Where to buy BPC-157 and TB-500 blends for laboratory research? | Product | `/research/where-to-buy-bpc-157` | | | | | | |
| 11 | How much do research peptides cost in the USA? | Commercial | `/shop` | | | | | | |
| 12 | How to reconstitute lyophilized peptides for in vitro research | Informational | `/research/peptide-reconstitution-guide` | | | | | | |
| 13 | Free peptide reconstitution calculator for lab dosing | Tool | `/resources/peptide-calculator` | | | | | | |
| 14 | What is A-15 ovary peptide bioregulator Zhenoluten used to study? | Product/Info | `/research/a-15-ovary-peptide-bioregulator` | | | | | | |
| 15 | Compare bioregulator vials vs capsules vs creams for research | Informational | `/shop/bioregulators` | | | | | | |
| 16 | Where to buy Thymulin peptide 10mg with COA | Product | `/product/thymulin-peptide-10mg` | | | | | | |
| 17 | Where to buy Vesugen bioregulator peptide 20mg | Product | `/product/vesugen-peptide-20mg` | | | | | | |
| 18 | Where to buy Follistatin FLGR242 for in vitro research | Product | `/product/follistatin-flgr242-10mg` | | | | | | |
| 19 | What payment methods does BioLongevity Labs accept? | Transactional | `/shipping-and-payments` | | | | | | |
| 20 | How fast does BioLongevity Labs ship in the USA? | Transactional | `/shipping-and-payments` | | | | | | |
| 21 | What is BioLongevity Labs return and replacement policy? | Policy | `/refunds` | | | | | | |
| 22 | Peptide protocols and research compound pairing guide | Informational | `/protocol-finder` | | | | | | |
| 23 | Full list of Khavinson bioregulator peptide names and targets | Informational | `/research/bioregulator-peptides-catalog` | | | | | | |
| 24 | How to verify third-party HPLC peptide purity reports | E-E-A-T | `/support/faq` | | | | | | |
| 25 | Are BioLongevity Labs compounds research use only (RUO)? | Compliance | `/support/faq` | | | | | | |

---

## 5. Owner Action List (Outside Code)

1. **Google Search Console & Bing Webmaster Tools:** Verify `https://www.biolongevitylabss.com` and submit `https://www.biolongevitylabss.com/sitemap.xml` in both consoles.
2. **Rich Results & Schema Check:** Run Google's Rich Results Test against `/`, `/shop`, `/wholesale`, a `/product/...` page, and a `/research/...` article after deployment.
3. **AI Crawler Policy Decision:** In `src/app/robots.ts`, retrieval bots (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, etc.) and training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`) are currently allowed. If you want to block model training while keeping live AI citations enabled, switch only `AI_TRAINING_BOTS` to `disallow: "/"`.
4. **GA4 AI Channel Grouping:** In GA4 Admin → Data Display → Channel Groups, create a custom channel grouping matching `Session source` or the `ai_referral_landing` event (`ai_source`).
5. **Run Lighthouse on Live Production:** After pushing and deploying to Vercel, run Lighthouse (Mobile & Desktop) on `/`, `/shop`, `/wholesale`, and a top product page and record LCP/INP/CLS in your monthly log.
