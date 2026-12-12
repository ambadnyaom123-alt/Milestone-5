# Groww Review → Weekly Pulse + Fee Explainer (Workflow Deliverable)

## What this workflow produces
From the same review analysis (single source of truth), it generates:
1. **Weekly Product Pulse** (internal, <=250 words) — top themes, 3 verbatim quotes, key observation, 3 product actions.
2. **Fee explainer** (customer-facing, <=6 bullets) — neutral, facts-only explanation of the fee confusion identified in reviews, with 2 official source links and "Last checked" date.
3. **Doc entry** (for Notes/Google Doc append) and **Gmail draft** (not sent).

## How to run
1. **Input:** Place the reviews CSV at `pulseiq/data/groww_reviews_sample.csv` (or supply a CSV covering the last 8–12 weeks). Required columns: `date,source,rating,author,text`.
2. **Step 1 — Review intelligence:** Cluster reviews into <=5 themes; identify top 3 by mention count; extract 3 verbatim quotes (with source + date); identify 1 recurring fee/charge confusion and confirm it against the CSV (do not assume).
3. **Step 2 — Weekly Product Pulse:** Generate the internal pulse (<=250 words) using the Step 1 analysis.
4. **Step 3 — Fee explainer:** Generate the <=6-bullet customer-facing explainer grounded in official rules, addressing the Step 1 fee confusion. Include exactly 2 official source links and `Last checked: [today's date]`. No refund promises / no unsupported claims.
5. **Step 4 — Approval gate & actions:** Present the Review Screen (Doc entry + email draft). Take **no write/send action** until explicit confirmation. After confirmation, append/save the Doc entry and create the Gmail draft (do not send).

## Where the approval step happens
- **After Step 3, before any write/send action.**
- The Review Screen displays the exact **Doc entry** and **Email draft**.
- Required control: a checkbox + a **"Confirm & save"** action. The operator must reply with the explicit confirmation (`CONFIRM & SAVE`).
- Nothing is appended, saved to external systems, or sent before that confirmation.

## Fee issue identified from the reviews (confirmed against CSV)
- **Issue:** Exit load and statutory deduction confusion on mutual fund purchases/redemptions.
- **Evidence (16 mentions / 38 reviews):** Users expected "zero charges/zero commission" on direct MF but saw deductions: AMC exit loads (including per-SIP-installment holding-period clocks and fund-specific/graded liquid-fund slabs), 0.005% stamp duty on purchases/SIPs (reducing units allotted), and STT on equity MF redemptions — without clear upfront explanation or pre-sell breakup.
- **Representative evidence:** Rohan M. (Google Play, 2026-09-05, exit load after 8 months), Shruti V. (App Store, 2026-10-14, stamp duty + STT not disclosed), Abhishek R. (Google Play, 2026-11-17, per-SIP 365-day exit-load clock not explained).
- **Source of truth:** `pulseiq/data/groww_reviews_sample.csv` (38 rows, 2026-09-05–2026-11-24).

## Action status (this run)
- **User approval:** Received (`CONFIRM & SAVE`, 2026-12-12).
- **Google Doc append:** NOT performed — no Google Docs authorization/MCP connected in this environment.
- **Gmail draft creation in Gmail:** NOT performed — no Gmail authorization/MCP connected in this environment. **No email was sent.**
- **Local fallback (completed after approval):**
  - `outputs/notes_doc.md` (Doc entry)
  - `outputs/email_draft.md` (draft text)
  - `outputs/email_draft.eml` (draft file, not sent)
  - `outputs/weekly_product_pulse.md`
  - `outputs/fee_explainer.md`
  - `outputs/source_list.md`
  - `outputs/README.md`

## What needs reconnecting (to complete external actions)
1. **Google Docs (or Notes/Doc MCP/tooling) authorization** — to append the entry in `outputs/notes_doc.md` to the target doc.
2. **Gmail authorization/MCP** — to create the draft in Gmail for `research1728@gmail.com` with subject `Weekly Product Pulse + Customer Clarification — 2026-12-12` (draft only; do not send).

## Safety / constraints
- No auto-send email.
- No write/send action before explicit approval.
- Fee explainer is facts-only, grounded in official sources; no refund promises or unsupported claims.
- CSV is the authoritative source for theme/quote/fee-issue claims.
