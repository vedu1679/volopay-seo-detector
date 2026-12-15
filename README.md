# Volopay US SEO Underperformance Detector

A lightweight, pure **HTML + CSS + JavaScript** tool that joins 7 marketing and CRM CSV sheets (`GSC`, `GA4`, `CRM`, `Crawl`, `Backlinks`, `Content`, `SERP_Snapshot`) to rank which pages need SEO, tracking, or positioning fixes first.

## Tech Stack (Zero Frameworks, Zero Backend)
- **HTML (`index.html`):** Page layout, sliders, and table structure.
- **CSS (`style.css`):** Clean cards, badges, and table styling.
- **Vanilla JavaScript (`app.js`):** Fetches the 7 CSV files in `/data/`, joins metrics by URL, scores each page `0–100`, applies Human-QA overrides, and exports CSV.
- **Hosting:** Runs directly on **GitHub Pages** in any browser.

## How the 0–100 Score Works
1. **Visibility & Page-2 Upside (0–25 pts):** High US impressions + average rank `8–20` (quickest Page-1 wins).
2. **Commercial Gap & Product-Fit Waste (0–25 pts):** Low pipeline per visit, revolving-credit disqualifications (Volopay US is prepaid-only), or non-US traffic leaks.
3. **Tech, Authority & Freshness (0–25 pts):** Non-indexable pages, slow mobile `LCP >= 2.5s` / `INP > 200ms`, `<12` internal links, `<30` backlinks, or stale copy.
4. **Tracking Bugs (0–25 pts):** Flags Mobile Organic `form_starts = 0` while `form_submits > 0`, plus missing `thank_you_views`.

## Corrected AI False Positives Built In
- **`/business-credit-cards/`:** Automated scoring suggested `build authority` (`12.1k` search volume, `1.68%` GA4 submits). Human QA overrode this to `consolidate / reposition` because `23` CRM Organic leads produced `0` SQLs and `$0` pipeline (revolving credit mismatch).
- **`/blog/what-is-a-corporate-card/`:** Automated rule suggested `retire` (`0` direct `sourced_leads` in `Content.csv`). Human QA overrode this to `defend + reposition CTAs` because it drives `2,452` US clicks, `51` referring domains, `61` internal links, and `32` assisted leads.

## How to Run
- **On GitHub Pages (Recommended):** Enable Pages on branch `main` (`/(root)`) and open the live URL.
- **Locally:** Run `npx serve .` (or `python -m http.server 8000`) in this folder and open `http://localhost:8000`.
