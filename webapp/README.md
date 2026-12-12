# Groww Review Insights Workflow (Web Platform)

A local web platform that turns the Groww reviews CSV into:
1. **Feedback summary** (themes, quotes, fee confusion, sources) — grounded in the CSV
2. **Weekly Product Pulse** (internal, <=250 words)
3. **Fee explainer** (customer-facing, neutral, facts-only, 2 official links, "Last checked")
4. **Review & execute** screen with an explicit approval gate (checkbox + **Confirm & save**)

Matches the workflow steps: Upload → Feedback summary → Product summary & fee explainer → Review & execute → Completed.

## Run

Option A (simplest, recommended):
```bash
npx --yes serve webapp -l 4173
```
Then open http://localhost:4173

Option B (Python, if installed):
```bash
cd webapp
python -m http.server 4173
```
Then open http://localhost:4173

Option C: open `webapp/index.html` directly in a browser. The "Use sample CSV" button has an embedded fallback so it works even without a server.

## How to use
1. Click **Use sample CSV (38 reviews)** (or upload your own CSV with columns `date,source,rating,author,text`).
2. Click **Analyze reviews** to see the Feedback Summary (Themes / Quotes / Fee confusion / Sources).
3. Click **Generate pulse & explainer** to view the two outputs (same analysis).
4. Click **Review & execute** to review the Doc entry and Email draft.
5. Check the approval box and click **Confirm & save**. **No action is taken before this.**

## Approval gate / safety
- No write/send happens before explicit confirmation.
- The email draft is **never auto-sent**.
- In this local demo (no Google Docs/Gmail auth connected), **Confirm & save** saves locally by downloading the output bundle (`.md`) and storing a local record in browser storage. It also shows the local fallback status.
- The precomputed local deliverables for this run are in `../outputs/` (notes_doc.md, email_draft.md/.eml, weekly_product_pulse.md, fee_explainer.md, source_list.md, README.md).

## Fee issue identified (from CSV)
**Exit load and statutory deduction confusion on mutual fund purchases/redemptions** (16 mentions / 38 reviews). Confirmed against `data/groww_reviews_sample.csv` (and `../pulseiq/data/groww_reviews_sample.csv`). Users conflate "zero commission/direct plan" with "no charges," then see exit load (incl. per-SIP installment clocks / fund-specific slabs), 0.005% stamp duty on purchase, and 0.001% STT on equity MF redemption without clear upfront explanation.

## Files
- `index.html` — UI structure (step flow)
- `styles.css` — styling
- `app.js` — workflow logic, embedded analysis, approval gate
- `data/groww_reviews_sample.csv` — sample input
