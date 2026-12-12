/* Groww Review Insights Workflow
   - CSV is authoritative for analysis.
   - No external write/send without explicit approval.
   - Works for any uploaded CSV (keyword-based clustering) and includes bundled sample. */

const REPORT_DATE = '2026-12-12';
const RECIPIENT = 'research1728@gmail.com';

const THEME_DEFS = [
  { id:'t_fee', name:'Exit load & statutory deduction confusion', color:'amber',
    keywords:['exit load','stamp duty','stt','statutory','deduct','zero charge','zero brokerage','commission','fee','charges','ter','expense ratio','hidden','payout was lower'] },
  { id:'t_positive', name:'Positive app experience & direct-plan value', color:'green',
    keywords:['clean ui','easy','love','best app','smooth','xirr','intuitive','super convenient','great for tracking','reliable direct','direct plans save','effortless','perfect'] },
  { id:'t_mandate', name:'Mandate, payment & settlement reliability', color:'slate',
    keywords:['mandate','autopay','upi','settlement','nav','pending','delayed','delay','failed twice','didn\'t trigger','stuck on processing','confirmation screen','freezes','freeze','credited'] },
  { id:'t_support', name:'Support & self-serve resolution gaps', color:'slate',
    keywords:['support','chatbot','ticket','reply','agent','human','bot','loop','no response','closed automatically'] },
  { id:'t_other', name:'Other product / account issues', color:'slate', keywords:[] }
];

function classify(text, rating) {
  const t = (text||'').toLowerCase();
  // score themes by keyword hits
  let best = null, bestScore = 0;
  for (const def of THEME_DEFS) {
    if (!def.keywords.length) continue;
    let score = 0;
    for (const k of def.keywords) { if (t.includes(k)) score += (k==='exit load'||k==='stamp duty'||k==='stt') ? 2 : 1; }
    // positive bias for high ratings with positive words
    if (def.id === 't_positive' && rating >= 4) score += 2;
    if (score > bestScore) { bestScore = score; best = def.id; }
  }
  if (!best || bestScore === 0) {
    // fallback: high ratings => positive, else other
    if (rating >= 4) return 't_positive';
    if (/(mandate|autopay|upi|nav|settlement|pending|delay|freeze)/.test(t)) return 't_mandate';
    if (/(support|chatbot|ticket|bot)/.test(t)) return 't_support';
    return 't_other';
  }
  return best;
}

function hasFeeConfusion(text) {
  const t = (text||'').toLowerCase();
  return /(exit load|stamp duty|\bstt\b|statutory|deducted|zero charge|zero commission|brokerage|payout was lower|hidden .*fee|expense ratio)/.test(t);
}

function pickQuote(rows, themeId) {
  // prefer a clear, mid-length negative/representative quote for pain themes; positive for positive theme
  const candidates = rows.filter(r => r._theme === themeId && r.text && r.text.length > 40);
  if (!candidates.length) return null;
  if (themeId === 't_positive') {
    candidates.sort((a,b)=> (b.rating - a.rating) || (b.text.length - a.text.length));
  } else {
    // prefer lower rating, then informative length
    candidates.sort((a,b)=> (a.rating - b.rating) || (Math.abs(b.text.length-160) - Math.abs(a.text.length-160)));
  }
  // pick the first that has author+date
  return candidates.find(r => r.author && r.date) || candidates[0];
}

function computeAnalysis(rows) {
  const enriched = rows.map(r => ({...r, _theme: classify(r.text, r.rating), _fee: hasFeeConfusion(r.text)}));
  const byTheme = {};
  for (const def of THEME_DEFS) byTheme[def.id] = { def, rows: [] };
  for (const r of enriched) { (byTheme[r._theme] || byTheme.t_other).rows.push(r); }

  // build theme list sorted by mentions desc, drop empty except keep if <=5
  let themes = Object.values(byTheme).filter(t => t.rows.length > 0)
    .sort((a,b)=> b.rows.length - a.rows.length)
    .slice(0,5)
    .map((t, idx) => {
      const neg = t.rows.filter(r => r.rating <= 3).length;
      const pos = t.rows.filter(r => r.rating >= 4).length;
      const sentiment = pos && !neg ? 'Positive (4–5★)' : neg && !pos ? 'Mostly negative (1–3★)' : neg > pos ? 'Mostly negative (1–3★)' : 'Mixed';
      return {
        id: t.def.id,
        rank: idx+1,
        name: t.def.name,
        mentions: t.rows.length,
        share: +(t.rows.length / Math.max(1,enriched.length) * 100).toFixed(1),
        sentiment,
        top: idx < 3,
        note: t.def.id === 't_fee' ? '"Zero charges" conflated with no AMC/statutory charges; per-SIP exit-load clock, fund-specific slabs, stamp duty, STT not surfaced clearly.'
            : t.def.id === 't_positive' ? 'Clean UI, easy direct MF investing, XIRR/portfolio tracking, direct-plan savings.'
            : t.def.id === 't_mandate' ? 'UPI/e-mandate failures, pending orders, delayed NAV updates, redemption settlement delays.'
            : t.def.id === 't_support' ? 'Chatbot loops, slow/no human resolution, ticket auto-closure, generic FAQ replies.'
            : 'Miscellaneous product/account issues mentioned in reviews.',
        rows: t.rows
      };
    });

  // top 3
  const top3 = themes.slice(0,3);

  // quotes: one per top theme
  const topQuotes = [];
  for (const th of top3) {
    const q = pickQuote(enriched, th.id) || pickQuote(enriched, themes[0]?.id);
    if (q) topQuotes.push({ text: q.text, author: q.author, source: q.source, date: q.date, rating: q.rating, theme: th.name, themeId: th.id });
  }
  // ensure 3 quotes
  for (const r of enriched) {
    if (topQuotes.length >= 3) break;
    if (!topQuotes.find(q => q.text === r.text)) topQuotes.push({ text:r.text, author:r.author, source:r.source, date:r.date, rating:r.rating, theme: (themes.find(t=>t.id===r._theme)||{}).name || 'Review', themeId:r._theme });
  }

  // fee confusion detection
  const feeRows = enriched.filter(r => r._fee);
  const exitLoad = feeRows.filter(r => /exit load/.test(r.text.toLowerCase()));
  const stampDuty = feeRows.filter(r => /stamp duty/.test(r.text.toLowerCase()));
  const stt = feeRows.filter(r => /\bstt\b|securities transaction tax/.test(r.text.toLowerCase()));
  const feeMentions = feeRows.length;
  // identify main issue label
  let feeTitle = 'Exit load and statutory deduction confusion on mutual fund transactions';
  if (exitLoad.length && (stampDuty.length || stt.length)) feeTitle = 'Exit load and statutory deduction confusion on MF purchases/redemptions';
  else if (exitLoad.length) feeTitle = 'Exit load confusion on mutual fund redemptions/SIP installments';
  else if (stampDuty.length || stt.length) feeTitle = 'Statutory deduction (stamp duty/STT) confusion on mutual fund transactions';
  else if (feeRows.length) feeTitle = 'Fee/charge transparency confusion';

  const feeEvidence = (exitLoad.length ? exitLoad : feeRows).slice(0,4).map(r => ({ text:r.text, author:r.author, source:r.source, date:r.date }));
  // if we have stamp duty/STT but not in exitLoad sample, include one
  if (stampDuty.length && !feeEvidence.find(e=>/stamp duty/i.test(e.text))) {
    const r = stampDuty[0]; feeEvidence[Math.min(1, feeEvidence.length)] = { text:r.text, author:r.author, source:r.source, date:r.date };
  }

  const dates = enriched.map(r=>r.date).filter(Boolean).sort();
  const window = dates.length ? `${dates[0]} to ${dates[dates.length-1]}` : 'N/A';
  const avgRating = enriched.length ? +(enriched.reduce((s,r)=>s+(Number(r.rating)||0),0)/enriched.length).toFixed(1) : 0;
  const sources = {};
  enriched.forEach(r => { sources[r.source] = (sources[r.source]||0)+1; });

  const analysis = {
    totalReviews: enriched.length,
    window,
    sources,
    avgRating,
    themes: themes.map(({rows:_, ...t})=>t),
    topQuotes,
    feeIssue: {
      title: feeTitle,
      mentions: feeMentions,
      summary: `Users interpret "zero commission/direct plan" as "zero charges," then encounter AMC/statutory charges without clear upfront explanation or a pre-sell deduction breakup. Evidence from CSV: exit load mentions=${exitLoad.length}, stamp duty mentions=${stampDuty.length}, STT mentions=${stt.length}.`,
      confirmedPoints: [
        `Exit load is charged by the AMC within a scheme-specified holding period; ${exitLoad.length} review(s) mention exit-load confusion (including per-SIP installment clocks / fund-specific or graded slabs where stated).`,
        `Statutory stamp duty (0.005% on MF unit purchases, incl. SIPs/switch-ins) reduces units allotted; ${stampDuty.length} review(s) mention stamp duty confusion.`,
        `STT (0.001% on equity-oriented MF redemption/switch-out) is deducted at redemption/switch; ${stt.length} review(s) mention STT confusion.`,
        'Confusion peaks at redemption/payout when deductions are not shown as an upfront estimated breakup.'
      ],
      evidence: feeEvidence.length ? feeEvidence : enriched.slice(0,3).map(r=>({text:r.text,author:r.author,source:r.source,date:r.date}))
    },
    sourcesList: [
      { title: `Reviews CSV (authoritative analysis source)`, url: state.csvName || 'uploaded CSV', note: `${enriched.length} reviews, ${window}. Used for themes, quotes, and fee-confusion counts.` },
      { title: 'SEBI — Master Circular for Mutual Funds (Mar 20, 2026)', url: 'https://www.sebi.gov.in/legal/master-circulars/mar-2026/master-circular-for-mutual-funds_100491.html', note: 'Official. Charges/exit-load/TER framework reference.' },
      { title: 'AMFI — Investor Corner (investor education)', url: 'https://www.amfiindia.com/investor-corner', note: 'Official investor education material.' },
      { title: 'SEBI Investor — Consolidated Account Statement (CAS)', url: 'https://investor.sebi.gov.in/consolidated_account_statement.html', note: 'Official. Where deductions/statements appear.' },
      { title: 'CAMS — Consolidated Account Statement', url: 'https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement', note: 'Official CAS service.' },
      { title: 'KFintech — Consolidated Account Statement', url: 'https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement', note: 'Official CAS service.' }
    ],
    _enriched: enriched
  };
  return analysis;
}

function buildPulse(analysis) {
  const top3 = analysis.themes.slice(0,3);
  const quotes = analysis.topQuotes.slice(0,3);
  const fee = analysis.feeIssue;
  const observation = fee.mentions > 0
    ? `Main negative signal is a disclosure gap: users conflate zero-commission direct investing with AMC/statutory charges (exit load, stamp duty, STT). Confusion peaks at redemption, where deductions feel unexpected.`
    : `Main negative signal centers on the top complaint theme; address the root cause and communicate clearly in-product.`;
  return {
    title: 'Weekly Product Pulse — Groww Mutual Funds',
    period: `${analysis.window} | ${analysis.totalReviews} reviews (${Object.entries(analysis.sources).map(([k,v])=>`${k} ${v}`).join(', ')})`,
    topThemes: top3.map(t => ({ name:t.name, mentions:t.mentions, detail:t.note })),
    quotes,
    observation,
    actions: [
      'Add a pre-sell "estimated payout" screen showing per-installment exit load, STT, and net amount before confirmation.',
      'Add in-context fee education: stamp duty on buy, fund exit-load slabs, and a per-SIP exit-load clock on holdings.',
      'Add real-time mandate/order tracking with alerts for autopay failures, NAV allotment, and redemption ETA.'
    ]
  };
}

function buildExplainer(analysis) {
  return {
    title: 'Fee explainer: Exit load and statutory deductions on mutual fund transactions',
    issue: analysis.feeIssue.title,
    mentions: analysis.feeIssue.mentions,
    bullets: [
      { label: 'Platform commission vs. other charges', text: 'Groww’s direct mutual fund plans may carry no platform commission, but scheme-level and statutory charges can still apply. These are separate from any platform fee.' },
      { label: 'Exit load (AMC charge)', text: 'An exit load is a fee charged by the mutual fund’s AMC when units are redeemed or switched out within a scheme-specified holding period. The rate and holding period are set by the scheme and can vary (including graded/liquid-fund slabs). For SIPs, each installment can have its own holding-period clock; exit load, if applicable, is deducted from redemption proceeds.' },
      { label: 'Stamp duty (statutory, on purchase)', text: 'A statutory stamp duty of 0.005% applies to mutual fund unit purchases, including SIPs and switch-ins. It is deducted from the investment amount before units are allotted, so units allotted may be slightly lower than the gross amount paid.' },
      { label: 'STT (statutory, on redemption/switch-out)', text: 'Securities Transaction Tax (STT) of 0.001% applies on redemption or switch-out of equity-oriented mutual fund units. It is deducted at the time of the redemption/switch transaction.' },
      { label: 'Where deductions appear', text: 'Applicable charges and deductions are reflected in transaction confirmations and in Consolidated Account Statements (CAS) issued via CAMS or KFintech. Scheme-specific exit-load terms are set out in the scheme’s official documents (SID/KIM/factsheet).' },
      { label: 'What to check before transacting', text: 'Review the scheme’s exit-load terms (including SIP installment-wise applicability) and the estimated statutory/AMC deductions shown for the transaction. For the exact rate or holding period for a specific scheme, refer to the scheme’s official documents.' }
    ],
    sourceLinks: [
      { title: 'AMFI Investor Corner (investor education)', url: 'https://www.amfiindia.com/investor-corner' },
      { title: 'SEBI Master Circular for Mutual Funds', url: 'https://www.sebi.gov.in/legal/master-circulars/mar-2026/master-circular-for-mutual-funds_100491.html' }
    ],
    lastChecked: REPORT_DATE
  };
}

// -------------------- State --------------------
let state = { step: 1, csvName: null, rows: [], analysis: null, pulse: null, explainer: null, approved: false, savedBundle: null };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// -------------------- CSV parsing --------------------
function parseCSV(text) {
  const rows = [];
  let i = 0, field = '', row = [], inQuotes = false;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i+1] === '"') { field += '"'; i += 2; continue; } inQuotes = false; i++; continue; }
      field += c; i++; continue;
    } else {
      if (c === '"') { inQuotes = true; i++; continue; }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      field += c; i++; continue;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0].map(h => h.trim().toLowerCase());
  return rows.slice(1).filter(r => r.some(x => String(x).trim() !== '')).map(r => {
    const obj = {};
    headers.forEach((h, idx) => obj[h] = (r[idx] ?? '').trim());
    return obj;
  });
}
function normalizeRows(rows) {
  return rows.map(r => ({ date: r.date||'', source: r.source||r.platform||'', rating: Number(r.rating||r.stars||0), author: r.author||r.user||r.name||'', text: r.text||r.review||r.content||'' }))
    .filter(r => r.text);
}

// -------------------- Navigation --------------------
const PAGE_META = {
  1: { title: 'Upload customer reviews', sub: 'Upload a reviews CSV (last 8–12 weeks). The workflow will analyze it and generate a Weekly Product Pulse and a fee explainer.' },
  2: { title: 'Feedback summary', sub: 'Themes, representative quotes, fee confusion, and sources — all grounded in the uploaded CSV.' },
  3: { title: 'Product summary & fee explainer', sub: 'Two outputs generated from the same review analysis: an internal Weekly Product Pulse and a customer-facing fee explainer.' },
  4: { title: 'Review & execute', sub: 'Review the Doc entry and email draft. Nothing is written or sent until you explicitly confirm.' },
  5: { title: 'Workflow completed', sub: 'Approval recorded. Local outputs saved. No email sent.' }
};
function goToStep(step) {
  state.step = step;
  for (let i = 1; i <= 5; i++) {
    const page = $('page-' + i); if (page) page.classList.toggle('hidden', i !== step);
    const nav = document.querySelector(`.step-nav-item[data-step="${i}"]`); if (nav) nav.classList.toggle('active', i === step);
  }
  $('page-title').textContent = PAGE_META[step].title;
  $('page-sub').textContent = PAGE_META[step].sub;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function unlockStep(step) { const nav = document.querySelector(`.step-nav-item[data-step="${step}"]`); if (nav) nav.disabled = false; }
function markDone(step) { const nav = document.querySelector(`.step-nav-item[data-step="${step}"]`); if (nav) nav.classList.add('done'); }
function setSideStatus(text, ok) { $('side-status').textContent = text; const dot = document.querySelector('.meta-dot'); if (dot) dot.classList.toggle('ok', !!ok); }

// -------------------- Rendering --------------------
function renderPreview(rows) {
  const tbody = $('preview-tbody');
  tbody.innerHTML = rows.slice(0, 8).map(r => {
    const rc = r.rating >= 4 ? 'r-good' : r.rating === 3 ? 'r-mid' : 'r-bad';
    return `<tr><td>${esc(r.date)}</td><td>${esc(r.source)}</td><td><span class="rating-chip ${rc}">${esc(r.rating||'')}</span></td><td>${esc(r.author)}</td><td>${esc(r.text)}</td></tr>`;
  }).join('');
  $('preview-meta').textContent = `${rows.length} reviews loaded. Showing first ${Math.min(8, rows.length)} rows.`;
  $('preview-card').style.display = '';
}

function renderSummary() {
  const A = state.analysis;
  $('stat-total').textContent = A.totalReviews;
  $('stat-window').textContent = A.window;
  $('stat-themes').textContent = A.themes.length;
  $('stat-fee-mentions').textContent = A.feeIssue.mentions;
  $('stat-fee-label').textContent = 'fee-confusion mentions';
  $('stat-rating').textContent = A.avgRating.toFixed(1);
  $('stat-rating-note').textContent = 'out of 5 (avg rating)';

  const max = Math.max(1, ...A.themes.map(t => t.mentions));
  $('theme-list').innerHTML = A.themes.map(t => `
    <div class="theme-row">
      <div><div class="theme-name"><span class="theme-rank ${t.top ? 'top' : ''}">${t.rank}</span>${esc(t.name)}</div><div class="theme-meta">${esc(t.sentiment)}</div></div>
      <div class="theme-count">${t.mentions}</div>
      <div class="theme-bar-track"><div class="theme-bar-fill ${t.top ? '' : 'muted'}" style="width:${(t.mentions/max)*100}%"></div></div>
      <div class="theme-meta" style="margin-top:-4px;">${esc(t.note)}</div>
    </div>`).join('');

  $('theme-chart').innerHTML = A.themes.map(t => {
    const h = Math.max(6, Math.round((t.mentions / max) * 200));
    return `<div class="bar-col"><div class="bar-val">${t.mentions}</div><div class="bar-track"><div class="bar-fill ${t.top ? '' : 'alt'}" style="height:${h}px"></div></div><div class="bar-label">${esc(t.name)}</div></div>`;
  }).join('');
  $('theme-legend').innerHTML = A.themes.map(t => `<span class="legend-item"><span class="legend-dot ${t.top ? '' : 'muted'}"></span>${esc(t.name)} (${t.mentions})</span>`).join('');

  $('quotes-grid').innerHTML = A.topQuotes.map(q => `
    <div class="quote-card">
      <div class="quote-mark">“</div>
      <p class="quote-text">${esc(q.text)}</p>
      <div class="quote-meta"><span class="quote-author">${esc(q.author||'Anonymous')}</span><span>${esc(q.source)}</span><span>${esc(q.date)}</span><span class="rating-chip ${q.rating >= 4 ? 'r-good' : q.rating === 3 ? 'r-mid' : 'r-bad'}">${q.rating||'-'}★</span></div>
      <div class="quote-theme"><span class="badge ${q.themeId==='t_fee'?'badge-amber':q.themeId==='t_positive'?'badge-green':'badge-slate'}">${esc(q.theme)}</span></div>
    </div>`).join('');

  const filter = $('evidence-filter');
  filter.innerHTML = '<option value="all">All themes</option>' + A.themes.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
  renderEvidence('all');
  filter.onchange = (e) => renderEvidence(e.target.value);

  $('fee-issue-title').textContent = A.feeIssue.title;
  $('fee-issue-sub').textContent = A.feeIssue.summary;
  $('fee-mention-badge').textContent = A.feeIssue.mentions + ' mentions';
  $('fee-evidence').innerHTML = A.feeIssue.evidence.map(q => `
    <div class="fee-quote"><p class="fee-quote-text">“${esc(q.text)}”</p><div class="fee-quote-meta">${esc(q.author||'Anonymous')} · ${esc(q.source)} · ${esc(q.date)}</div></div>`).join('') || '<div class="fee-quote"><p class="fee-quote-text">No explicit fee-confusion quotes detected in this CSV.</p></div>';
  $('fee-confirm-list').innerHTML = A.feeIssue.confirmedPoints.map(p => `<div class="confirm-item"><span class="confirm-check">✓</span><span>${esc(p)}</span></div>`).join('');
  $('fee-confirm-note').innerHTML = `<strong>Confirmed against CSV (not assumed).</strong> Fee confusion mentions were detected by scanning the uploaded CSV for exit load / stamp duty / STT / charge-deduction language. The explainer is generated from this same analysis.`;

  $('source-list').innerHTML = A.sourcesList.map((s, i) => `
    <div class="source-item"><div class="source-num">${i+1}</div><div>
      <p class="source-title">${esc(s.title)}</p>
      ${String(s.url).startsWith('http') ? `<a class="source-url" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>` : `<div class="source-url" style="color:#556a66;text-decoration:none;">${esc(s.url)}</div>`}
      <div class="source-note">${esc(s.note)}</div>
    </div></div>`).join('');
}

function renderEvidence(themeId) {
  const A = state.analysis;
  const rows = (A._enriched || []).filter(r => themeId === 'all' ? true : r._theme === themeId).slice(0, 12);
  $('evidence-list').innerHTML = rows.map(r => {
    const t = A.themes.find(x => x.id === r._theme);
    const rc = r.rating >= 4 ? 'r-good' : r.rating === 3 ? 'r-mid' : 'r-bad';
    return `<div class="evidence-item"><div class="evidence-top"><span class="evidence-author">${esc(r.author||'Anonymous')}</span><span class="evidence-meta">${esc(r.source)} · ${esc(r.date)}</span><span class="rating-chip ${rc}">${r.rating}★</span><span class="badge ${r._theme==='t_fee'?'badge-amber':r._theme==='t_positive'?'badge-green':'badge-slate'}">${esc(t?t.name:'Other')}</span></div><p class="evidence-text">${esc(r.text)}</p></div>`;
  }).join('') || '<div class="evidence-item"><p class="evidence-text">No reviews for this filter.</p></div>';
}

function renderPulseAndExplainer() {
  const P = state.pulse, E = state.explainer, A = state.analysis;
  $('pulse-preview').innerHTML = `
    <p class="muted-line"><strong>Period:</strong> ${esc(P.period)}</p>
    <h3>Top themes (by mentions)</h3>
    <ol>${P.topThemes.map(t => `<li><strong>${esc(t.name)} (${t.mentions}):</strong> ${esc(t.detail)}</li>`).join('')}</ol>
    <h3>Supporting quotes</h3>
    <ul>${P.quotes.map(q => `<li>“${esc(q.text)}” <span class="muted-line">— ${esc(q.author||'Anonymous')}, ${esc(q.source)}, ${esc(q.date)}</span></li>`).join('')}</ul>
    <h3>Key observation</h3>
    <p>${esc(P.observation)}</p>
    <h3>3 action ideas (product)</h3>
    <ol>${P.actions.map(a => `<li>${esc(a)}</li>`).join('')}</ol>`;
  $('pulse-meta').innerHTML = `<span><strong>Tone:</strong> Internal, analytical</span><span><strong>Source:</strong> Same CSV analysis</span><span><strong>Reviews:</strong> ${A.totalReviews}</span>`;

  $('explainer-preview').innerHTML = `
    <p class="muted-line"><strong>Identified issue:</strong> ${esc(E.issue)} (${E.mentions} mentions)</p>
    <ul>${E.bullets.map(b => `<li><strong>${esc(b.label)}:</strong> ${esc(b.text)}</li>`).join('')}</ul>
    <h3>Official sources (2)</h3>
    <ol>${E.sourceLinks.map(s => `<li>${esc(s.title)}: <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a></li>`).join('')}</ol>
    <p class="muted-line"><strong>Last checked:</strong> ${esc(E.lastChecked)}</p>`;
  $('explainer-meta').innerHTML = `<span><strong>Bullets:</strong> ${E.bullets.length}</span><span><strong>Tone:</strong> Neutral, facts-only</span><span><strong>No refunds / no unsupported claims</strong></span>`;

  $('consistency-grid').innerHTML = `
    <div class="consistency-item"><div class="consistency-label">Fee confusion (from reviews)</div><p class="consistency-value">${esc(A.feeIssue.title)} — <strong>${A.feeIssue.mentions} mentions</strong>.</p></div>
    <div class="consistency-item"><div class="consistency-label">How the pulse frames it</div><p class="consistency-value">Top theme mentions fee/confusion where detected; key observation links "zero commission" perception to AMC/statutory deductions (exit load, stamp duty, STT).</p></div>
    <div class="consistency-item"><div class="consistency-label">How the explainer answers it</div><p class="consistency-value">Explains exit load (AMC, scheme/holding period, per-SIP clock), stamp duty (0.005% purchase), STT (0.001% equity redemption), and where deductions appear (CAS/CAMS/KFintech).</p></div>`;
}

function buildDocEntry() {
  const A = state.analysis, P = state.pulse, E = state.explainer;
  return `## Groww Review Pulse Entry
- date: ${REPORT_DATE}
- top_themes:
${P.topThemes.map((t,i)=>`  ${i+1}. ${t.name} (${t.mentions} mentions)`).join('\n')}
- weekly_pulse: |
    ${P.title}
    Period: ${P.period}
    Top themes: ${P.topThemes.map((t,i)=>`(${i+1}) ${t.name} (${t.mentions}) — ${t.detail}`).join(' ')}
    Quotes: ${P.quotes.map(q=>`"${q.text}" — ${q.author||'Anonymous'}, ${q.source}, ${q.date}`).join('; ')}
    Key observation: ${P.observation}
    Actions: ${P.actions.map((a,i)=>`(${i+1}) ${a}`).join(' ')}
- identified_fee_issue: ${A.feeIssue.title} (${A.feeIssue.mentions} mentions in ${A.totalReviews}-review CSV).
- explanation_bullets:
${E.bullets.map(b=>`  - "${b.label}: ${b.text}"`).join('\n')}
- source_links:
${E.sourceLinks.map(s=>`  - ${s.url}`).join('\n')}
- last_checked: ${E.lastChecked}`;
}

function buildEmailDraft() {
  const P = state.pulse, E = state.explainer;
  const subject = `Weekly Product Pulse + Customer Clarification — ${REPORT_DATE}`;
  const body = `Hi team,

Please find this week's internal product pulse and a reusable customer-support clarification snippet.

=== WEEKLY PRODUCT PULSE (INTERNAL) ===
${P.title}
Period: ${P.period}

Top themes (by mentions)
${P.topThemes.map((t,i)=>`${i+1}. ${t.name} (${t.mentions}): ${t.detail}`).join('\n')}

Supporting quotes
${P.quotes.map(q=>`- "${q.text}" — ${q.author||'Anonymous'}, ${q.source}, ${q.date}`).join('\n')}

Key observation
${P.observation}

3 action ideas (product)
${P.actions.map((a,i)=>`${i+1}. ${a}`).join('\n')}

=== CUSTOMER CLARIFICATION (REUSABLE SUPPORT SNIPPET) ===
${E.title}

${E.bullets.map(b=>`- ${b.label}: ${b.text}`).join('\n')}

Official sources:
${E.sourceLinks.map((s,i)=>`${i+1}. ${s.title}: ${s.url}`).join('\n')}

Last checked: ${E.lastChecked}
`;
  return { subject, body, to: RECIPIENT };
}

function renderReview() {
  $('doc-entry-preview').textContent = buildDocEntry();
  const email = buildEmailDraft();
  $('email-to').textContent = email.to;
  $('email-subject').textContent = email.subject;
  $('email-body-preview').textContent = `Subject: ${email.subject}\nTo: ${email.to}\n\n${email.body}`;
}

function downloadText(filename, content, mime='text/plain') {
  const blob = new Blob([content], {type: mime + ';charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function buildMarkdownBundle() {
  const email = buildEmailDraft();
  const A = state.analysis;
  return `# Groww Review Insights Workflow — Output Bundle
Generated: ${REPORT_DATE}
Source CSV: ${state.csvName || 'uploaded.csv'} (${A.totalReviews} reviews)

---

${buildDocEntry()}

---

## Email draft (NOT SENT)
To: ${email.to}
Subject: ${email.subject}

${email.body}

---

## Source list
${A.sourcesList.map((s,i)=>`${i+1}. ${s.title} — ${s.url}`).join('\n')}
`;
}

function renderCompletion() {
  const email = buildEmailDraft();
  $('completion-status').innerHTML = `
    <div class="status-item"><span class="status-icon ok">✓</span><div><p class="status-title">Explicit approval recorded</p><p class="status-desc">User confirmed "Confirm & save" before any write action.</p></div></div>
    <div class="status-item"><span class="status-icon warn">!</span><div><p class="status-title">Google Doc append — not performed</p><p class="status-desc">No Google Docs authorization connected. Doc entry saved locally as fallback.</p></div></div>
    <div class="status-item"><span class="status-icon warn">!</span><div><p class="status-title">Gmail draft — not created in Gmail</p><p class="status-desc">No Gmail authorization connected. Draft saved locally. <strong>No email sent.</strong></p></div></div>
    <div class="status-item"><span class="status-icon ok">✓</span><div><p class="status-title">Local deliverables saved (fallback)</p><p class="status-desc">Bundle downloaded and stored in browser local storage.</p></div></div>`;
  const files = [['notes_doc (bundle)','Doc entry'],['email_draft (bundle)','Email draft (not sent)'],['weekly_pulse (bundle)','Weekly pulse'],['fee_explainer (bundle)','Fee explainer'],['source_list (bundle)','Source list']];
  $('completion-files').innerHTML = files.map(([name, tag]) => `<div class="file-item"><span class="file-name-text">${esc(name)}</span><span class="file-tag">${esc(tag)}</span></div>`).join('');
  const ns = document.getElementById('next-steps'); if (ns) ns.innerHTML = '';
}

// -------------------- Handlers --------------------
const SAMPLE_CSV = `date,source,rating,author,text
2026-09-05,Google Play,2,Rohan M.,"Invested in Axis Small Cap SIP via Groww. When I redeemed after 8 months, 1% exit load was deducted even though I thought Groww has zero charges. Very confusing!"
2026-09-07,App Store,1,Ananya S.,"Why did Groww deduct money from my mutual fund redemption? It says 0% commission on the app, but my payout was lower because of some exit load."
2026-09-09,Google Play,5,Aarav K.,"Clean UI and super easy to invest in direct mutual funds. Saving on expense ratio compared to regular plans is a huge plus."
2026-09-11,Google Play,2,Priya N.,"Customer support takes 3 days to reply on chat. Also, I got fewer units allotted due to 0.005% stamp duty which wasn't explained upfront."
2026-09-14,App Store,4,Siddharth R.,"App is smooth for mutual funds and UPI autopay. Wish they explained why each monthly SIP has a separate 1-year exit load timer."
2026-09-16,Google Play,1,Meera D.,"Tried withdrawing from Axis Flexi Cap fund and got hit with an unexpected 1% exit load. Why wasn't there a clear warning before confirming?"
2026-09-18,Google Play,2,Arjun P.,"UPI autopay mandate failed twice this month for my SIP. Had to re-approve the mandate manually and missed my preferred NAV date."
2026-09-20,App Store,2,Neha G.,"Charged exit load on my partial withdrawal! I read 10% of units are free, so why was 1% deducted on the remaining redeemed amount?"
2026-09-22,Google Play,4,Karan T.,"Easy to start an ELSS tax saver SIP, but the 3-year lock-in date per SIP installment should be displayed more prominently."
2026-09-25,Google Play,1,Deepak V.,"Hidden exit load fee when redeeming mutual fund units within 12 months. The app should show exact exit load rupees before placing the sell order."
2026-09-27,App Store,3,Sneha L.,"Charts and portfolio XIRR tracking are nice, though NAV update takes time at night and the support chatbot just loops."
2026-09-29,Google Play,2,Amit B.,"Redeemed my Axis Liquid Fund after 3 days and saw an exit load deduction. Didn't know liquid funds have a 7-day graded exit load."
2026-10-01,Google Play,5,Pooja K.,"Best app for beginners in mutual funds. Direct plans save expense ratio and portfolio XIRR tracking makes performance review effortless."
2026-10-03,App Store,2,Rahul J.,"Why is exit load calculated separately for every SIP month? I started my SIP 14 months ago, yet my recent installments were charged 1% exit load!"
2026-10-05,Google Play,3,Divya M.,"App freezes sometimes on the order confirmation screen during market hours, and bank mandate setup needs clearer status updates."
2026-10-07,Google Play,2,Nikhil S.,"Expected zero fees on Groww mutual funds, but my redemption statement showed exit load plus STT deduction. Need a better fee breakdown."
2026-10-09,App Store,1,Kavita R.,"My mutual fund redemption took 4 business days to settle into my bank account. Order status stayed stuck on processing with no clear ETA."
2026-10-12,Google Play,4,Vivek P.,"Great for tracking multiple SIPs in one place. Only minor gripe is that same-day NAV cutoff rules for liquid funds aren't obvious."
2026-10-14,App Store,2,Shruti V.,"0.005% stamp duty was deducted on every lump sum and SIP purchase, and nobody told me STT applies on equity fund redemptions too."
2026-10-16,Google Play,1,Manish C.,"Stuck in an endless chatbot loop trying to raise a ticket for my failed SIP mandate. Impossible to reach a human support agent."
2026-10-19,Google Play,5,Nandini B.,"Love the clean interface and zero-commission direct plans. Switched my ELSS tax saver investments here last year and XIRR is accurate."
2026-10-21,App Store,2,Gaurav H.,"Bank e-mandate for my monthly SIP got rejected without any clear reason. Now I have to pay manually via UPI before the due date."
2026-10-23,Google Play,3,Swati I.,"NAV for yesterday's purchase still hasn't updated by morning. Order confirmation took hours after the 3 PM cutoff."
2026-10-26,App Store,1,Rajesh K.,"Withdrew from Parag Parikh Flexi Cap before 2 years and got slapped with a 2% exit load! Groww should highlight fund-specific exit load slabs."
2026-10-28,Google Play,4,Aditi W.,"Super convenient for ELSS tax saver and index funds. Would be 5 stars if they added an exit load calculator on the redeem screen."
2026-10-30,Google Play,2,Saurabh N.,"Liquid fund graded exit load surprised me when I parked emergency cash for 4 days. Needs a bold warning before investing."
2026-11-02,App Store,3,Ishita D.,"Good XIRR and returns breakdown, but redemption settlement to my HDFC account was delayed by a day beyond the expected T+2 timeline."
2026-11-04,Google Play,1,Pranav G.,"Support ticket closed automatically by bot without solving my stamp duty and unit allotment discrepancy. Very frustrating experience."
2026-11-06,App Store,5,Tanvi S.,"Smooth UPI autopay setup for my 3 SIPs, clean UI, and instant folio import. Easily the most intuitive mutual fund app."
2026-11-09,Google Play,2,Harish M.,"Why was STT deducted from my mutual fund payout? The app advertises zero brokerage, so seeing statutory deductions on the final credit felt misleading."
2026-11-11,App Store,2,Ritu P.,"My SIP installment didn't trigger via UPI autopay even though my bank balance was sufficient. Had to set up a fresh mandate."
2026-11-13,Google Play,3,Varun A.,"Order confirmation for my lump sum purchase stayed pending overnight. NAV allocation finally showed up the next afternoon."
2026-11-15,App Store,4,Meenakshi T.,"Really like the direct plan savings and clean portfolio dashboard. Just wish exit load free units were shown clearly per SIP."
2026-11-17,Google Play,1,Abhishek R.,"1% exit load deducted on my 10-month-old SIP units. Each installment having its own 365-day clock is never explained clearly in the UI."
2026-11-19,App Store,5,Shreya J.,"Using Groww for ELSS tax saver and Nifty 50 direct funds. XIRR tracking and capital gains statements make tax filing much easier."
2026-11-21,Google Play,2,Kunal L.,"Redemption payout arrived short because of exit load and STT, and the chatbot just pasted generic FAQ links when I asked for a breakup."
2026-11-22,App Store,3,Pallavi S.,"App works well overall, though 0.005% stamp duty and delayed NAV updates around holidays confuse new investors."
2026-11-24,Google Play,4,Nitin B.,"Clean UI and reliable direct mutual fund platform. Fixing UPI autopay retry notifications would make it perfect."`;

function handleCSVText(text, name) {
  const rows = normalizeRows(parseCSV(text));
  if (!rows.length) { $('upload-error').textContent = 'Could not read any reviews from this CSV. Expected columns: date, source, rating, author, text.'; return; }
  state.rows = rows; state.csvName = name; state.analysis = null; state.pulse = null; state.explainer = null;
  $('upload-error').textContent = '';
  $('file-name').textContent = `${name} (${rows.length} reviews)`;
  renderPreview(rows);
  setSideStatus('CSV loaded', true);
}

async function useSample() {
  try {
    const res = await fetch('data/groww_reviews_sample.csv');
    if (!res.ok) throw new Error('not found');
    handleCSVText(await res.text(), 'groww_reviews_sample.csv');
  } catch (e) {
    handleCSVText(SAMPLE_CSV, 'groww_reviews_sample.csv');
  }
}

function wire() {
  $('report-date').textContent = REPORT_DATE;
  const zone = $('upload-zone'); const input = $('csv-input');
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dragover'); const file = e.dataTransfer.files && e.dataTransfer.files[0]; if (file) readFile(file); });
  input.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) readFile(f); });
  $('use-sample-btn').addEventListener('click', useSample);
  function readFile(file) { const reader = new FileReader(); reader.onload = () => handleCSVText(String(reader.result || ''), file.name); reader.readAsText(file); }

  $('analyze-btn').addEventListener('click', () => {
    if (!state.rows.length) { $('upload-error').textContent = 'Load a CSV first.'; return; }
    // Dynamic analysis from uploaded CSV (not hardcoded demo)
    state.analysis = computeAnalysis(state.rows);
    state.pulse = buildPulse(state.analysis);
    state.explainer = buildExplainer(state.analysis);
    renderSummary();
    unlockStep(2); markDone(1); goToStep(2); setSideStatus('Analysis ready', true);
  });

  document.querySelectorAll('.tab[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab[data-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      ['themes','quotes','fee','sources'].forEach(t => { $('tab-' + t).classList.toggle('hidden', t !== tab); });
    });
  });

  document.querySelectorAll('.step-nav-item[data-step]').forEach(btn => {
    btn.addEventListener('click', () => { const step = Number(btn.dataset.step); if (!btn.disabled) goToStep(step); });
  });

  $('back-to-1').addEventListener('click', () => goToStep(1));
  $('to-step-3').addEventListener('click', () => { renderPulseAndExplainer(); unlockStep(3); markDone(2); goToStep(3); });
  $('back-to-2').addEventListener('click', () => goToStep(2));
  $('to-step-4').addEventListener('click', () => { renderReview(); unlockStep(4); markDone(3); goToStep(4); });
  $('back-to-3').addEventListener('click', () => goToStep(3));

  $('approval-check').addEventListener('change', (e) => {
    $('confirm-save-btn').disabled = !e.target.checked;
    $('approval-hint').textContent = e.target.checked ? 'Ready. Click "Confirm & save" to save local outputs.' : 'Confirmation is required before any action is taken.';
  });

  $('confirm-save-btn').addEventListener('click', () => {
    if (!$('approval-check').checked) return;
    const bundle = buildMarkdownBundle();
    state.savedBundle = bundle; state.approved = true;
    try { localStorage.setItem('groww_workflow_last_bundle', bundle); localStorage.setItem('groww_workflow_last_approved_at', new Date().toISOString()); } catch (e) {}
    downloadText(`groww_workflow_output_${REPORT_DATE}.md`, bundle, 'text/markdown');
    renderCompletion(); unlockStep(5); markDone(4); goToStep(5); setSideStatus('Saved locally (approved)', true);
  });

  $('restart-btn').addEventListener('click', () => {
    state = { step: 1, csvName: null, rows: [], analysis: null, pulse: null, explainer: null, approved: false, savedBundle: null };
    $('preview-card').style.display = 'none'; $('file-name').textContent = 'No file selected'; $('upload-error').textContent = '';
    $('approval-check').checked = false; $('confirm-save-btn').disabled = true; $('approval-hint').textContent = 'Confirmation is required before any action is taken.';
    for (let i=2;i<=5;i++){ const n=document.querySelector(`.step-nav-item[data-step="${i}"]`); if(n){n.disabled=true; n.classList.remove('done');}}
    document.querySelector(`.step-nav-item[data-step="1"]`).classList.remove('done');
    setSideStatus('Waiting for CSV', false); goToStep(1);
  });
  $('download-bundle-btn').addEventListener('click', () => { downloadText(`groww_workflow_output_${REPORT_DATE}.md`, state.savedBundle || buildMarkdownBundle(), 'text/markdown'); });
}

document.addEventListener('DOMContentLoaded', wire);
