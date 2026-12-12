# Milestone 5 — Groww Review Insights Workflow

Complete working version of the Groww workflow that turns raw customer reviews into:
- **Weekly Product Pulse** (internal, <=250 words)
- **Standardized fee explainer** (customer-facing, neutral, facts-only)
- **Approval-gated actions** (Doc entry + Gmail draft; no auto-send)

## What this repo contains
- `webapp/` — working web platform (upload CSV → feedback summary → pulse + explainer → review & execute → completed)
- `outputs/` — generated deliverables for the 38-review Groww sample (pulse, explainer, doc entry, email draft, sources, README)
- `pulseiq/data/groww_reviews_sample.csv` — authoritative sample CSV (38 reviews, 8–12 week window)

## Run the web platform (complete working version)
```bash
npx --yes serve webapp -l 4173
```
Open http://localhost:4173

Alternative:
```bash
cd webapp
python -m http.server 4173
```

## Workflow
1. **Upload** a reviews CSV (or use bundled sample). Required columns: `date,source,rating,author,text`.
2. **Feedback summary**: themes clustered (max 5), top 3 by mention count, 3 verbatim quotes (source+date), 1 recurring fee/charge confusion confirmed against CSV.
3. **Outputs (same analysis):** Weekly Product Pulse + Fee explainer.
4. **Review & execute (approval gate):** review Doc entry and email draft, tick checkbox, click **Confirm & save**. No write/send before confirmation.

## Fee issue identified (from reviews)
**Exit load and statutory deduction confusion on mutual fund purchases/redemptions** (16 mentions / 38 reviews). Confirmed from CSV evidence: users conflate “zero commission/direct plan” with “no charges,” then see AMC exit loads (including per-SIP installment holding-period clocks / fund-specific slabs), 0.005% stamp duty on purchases (units allotted reduced), and 0.001% STT on equity MF redemptions — without clear upfront explanation.

## Approval / safety
- No external write/send action before explicit approval.
- Gmail draft is **never auto-sent**.
- If Google Docs/Gmail auth is not connected, outputs are saved locally (`outputs/notes_doc.md`, `outputs/email_draft.md`, `outputs/email_draft.eml`) and the missing connection is reported.

## Deliverables
- Weekly pulse: `outputs/weekly_product_pulse.md`
- Fee explainer: `outputs/fee_explainer.md`
- Doc entry: `outputs/notes_doc.md`
- Email draft (not sent): `outputs/email_draft.md`, `outputs/email_draft.eml`
- CSV sample: `pulseiq/data/groww_reviews_sample.csv` (also `outputs/reviews_sample.csv`)
- Source list: `outputs/source_list.md`
- Workflow README: `outputs/README.md`
