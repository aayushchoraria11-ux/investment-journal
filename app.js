const STORAGE_KEY = 'ij_site_data_v9';
const GH_CONFIG_KEY = 'ij_github_cfg_v1';
const THEME_KEY = 'ij_theme_v1';

// Hard exclusion list requested by owner for FY26 equity trades
const EXCLUDED_SYMBOLS = new Set([
  'HINDMOTORS', 'IOB', 'RVNL', 'RECL', 'RECLTD',
  'PRAJIND', 'PCJ', 'PCJEWELLER', 'RPTECH', 'OLECTRA', 'HFCL'
]);

let state = null;
let originalData = null;
let isEditMode = false;
let currentRoute = { page: 'home', slug: null };
let tradeFilter = 'ALL';
let dragSource = null;

// --- Bootstrap ---
async function init() {
  initTheme();
  await loadData();
  bindGlobalEvents();
  handleRoute();
}

async function loadData() {
  localStorage.removeItem('ij_site_data_v1');
  localStorage.removeItem('ij_site_data_v2');
  localStorage.removeItem('ij_site_data_v3');
  localStorage.removeItem('ij_site_data_v4');
  localStorage.removeItem('ij_site_data_v5');
  localStorage.removeItem('ij_site_data_v6');
  localStorage.removeItem('ij_site_data_v7');
  localStorage.removeItem('ij_site_data_v8');
  const res = await fetch(`./data/site-data.json?t=${Date.now()}`, { cache: 'no-store' });
  originalData = await res.json();
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      state = JSON.parse(saved);
    } catch {
      state = structuredClone(originalData);
    }
  } else {
    state = structuredClone(originalData);
  }
  enforceExclusions();
  syncBrand();
}

function enforceExclusions() {
  if (!state || !Array.isArray(state.trades)) return;
  state.trades = state.trades.filter(t => !EXCLUDED_SYMBOLS.has((t.symbol || '').toUpperCase().trim()));
}

function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function syncBrand() {
  const p = state.profile || {};
  document.getElementById('brand-initials').textContent = p.initials || 'IJ';
  document.getElementById('brand-name').textContent = p.siteTitle || 'Investment & IPO Journal';
  document.getElementById('brand-sub').textContent = p.subtitle || 'Indian Equity Markets';
  document.title = p.siteTitle || 'Investment & IPO Journal';
}

// --- Theme ---
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
  const curr = document.documentElement.getAttribute('data-theme') || 'light';
  const next = curr === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
}

// --- Routing ---
function parseRoute() {
  let raw = window.location.hash.replace(/^#/, '');
  if (!raw || raw === '/') {
    const p = window.location.pathname;
    if (p && p !== '/' && p !== '/index.html') raw = p;
  }
  const parts = raw.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.length === 0) return { page: 'home', slug: null };
  if (parts[0] === 'strategy') return { page: 'strategy', slug: null };
  if (parts[0] === 'trades') return { page: 'trades', slug: null };
  if (parts[0] === 'trade' && parts[1]) return { page: 'trade', slug: parts[1] };
  if (parts[0] === 'ipos') return { page: 'ipos', slug: null };
  if (parts[0] === 'ipo' && parts[1]) return { page: 'ipo', slug: parts[1] };
  if (parts[0] === 'notes') return { page: 'notes', slug: parts[1] || null };
  return { page: 'home', slug: null };
}

function navigate(hashPath) {
  window.location.hash = hashPath;
}

function handleRoute() {
  currentRoute = parseRoute();
  updateNavActive();
  updateEditRibbonControls();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function updateNavActive() {
  const map = {
    home: 'home',
    strategy: 'strategy',
    trades: 'trades',
    trade: 'trades',
    ipos: 'ipos',
    ipo: 'ipos',
    notes: 'notes'
  };
  const activeKey = map[currentRoute.page] || 'home';
  document.querySelectorAll('.nav-link').forEach(a => {
    a.classList.toggle('active', a.dataset.route === activeKey);
  });
}

function updateEditRibbonControls() {
  const ribbon = document.getElementById('edit-ribbon');
  ribbon.classList.toggle('hidden', !isEditMode);
  const onSheet = currentRoute.page === 'ipo' || currentRoute.page === 'trade';
  const onTable = currentRoute.page === 'ipos' || currentRoute.page === 'trades';
  const onNotes = currentRoute.page === 'notes';

  document.getElementById('btn-add-box').classList.toggle('hidden', !(isEditMode && onSheet));
  document.getElementById('btn-add-row').classList.toggle('hidden', !(isEditMode && onTable));
  document.getElementById('btn-add-note').classList.toggle('hidden', !(isEditMode && onNotes));
}

// --- Rendering Views ---
function renderCurrentView() {
  const root = document.getElementById('app');
  if (currentRoute.page === 'home') renderHome(root);
  else if (currentRoute.page === 'strategy') renderStrategy(root);
  else if (currentRoute.page === 'trades') renderTrades(root);
  else if (currentRoute.page === 'trade') renderTradeSheet(root, currentRoute.slug);
  else if (currentRoute.page === 'ipos') renderIpos(root);
  else if (currentRoute.page === 'ipo') renderIpoSheet(root, currentRoute.slug);
  else if (currentRoute.page === 'notes') renderNotes(root);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatNum(val, prefix = '') {
  if (val === null || val === undefined || val === '') return '-';
  const n = Number(val);
  if (Number.isNaN(n)) return esc(val);
  return prefix + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function formatPct(val) {
  if (val === null || val === undefined || val === '') return '-';
  const n = Number(val);
  if (Number.isNaN(n)) return esc(val);
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function buildDirectUrl(hashPath) {
  const cleanOrigin = window.location.origin + window.location.pathname;
  return `${cleanOrigin}#${hashPath}`;
}

function copyShareLink(hashPath) {
  const url = buildDirectUrl(hashPath);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => toast(`Copied direct link: ${hashPath}`));
  } else {
    toast(`Direct link: ${url}`);
  }
}

// === HELPER: UNIQUE STOCK COUNT (TREATS MULTIPLE TRANCHES AS ONE STOCK) ===
function countUniqueStocks(trades) {
  const set = new Set((trades || []).map(t => String(t.symbol || t.slug || '').toUpperCase().trim()).filter(Boolean));
  return set.size;
}

function renderAllocBar(segments) {
  const bar = segments.map(s => `<span class="alloc-seg" style="width:${s.pct}%;background:${s.color};" title="${esc(s.label)}: ${s.pct}%"></span>`).join('');
  const legend = segments.map(s => `<span class="alloc-item"><span class="alloc-dot" style="background:${s.color};"></span>${esc(s.label)} <strong class="tabular">${s.display || (s.pct + '%')}</strong></span>`).join('');
  return `<div class="alloc-bar">${bar}</div><div class="alloc-legend">${legend}</div>`;
}

// === VIEW 0: HOME ===
function renderHome(root) {
  const p = state.profile;
  const uniqueStocks = countUniqueStocks(state.trades);
  const openCount = state.trades.filter(t => t.status === 'Open').length;
  const iposCount = state.ipos.length;
  const allottedCount = state.ipos.filter(i => i.allotted).length;
  const notesCount = state.notes.length;

  const broadAlloc = renderAllocBar([
    { label: 'Secondary Market Holdings', pct: 53.4, color: 'var(--chart-1)' },
    { label: 'Primary IPO Holdings', pct: 46.6, color: 'var(--chart-2)' }
  ]);

  root.innerHTML = `
    <section class="hero-card">
      <div class="hero-top">
        <span class="eyebrow">
          <span class="dot-green"></span>
          <span ${editAttr('profile', 'eyebrow')}>${esc(p.eyebrow)}</span>
        </span>
        <span class="muted" style="font-size:12px;" ${editAttr('profile', 'credential')}>${esc(p.credential)}</span>
      </div>
      <h1 class="hero-title">Investment Approach</h1>
      <p class="hero-bio">Catalyst driven GARP across Indian secondary market equities and primary market IPOs, guided by peer comparison analysis, RHP assisted IPO screening, and active exit discipline.</p>
      <div style="margin-top:12px;">
        <a href="#/strategy" class="btn btn-sm btn-primary">Click here for full strategy &amp; evaluation metrics →</a>
      </div>

      <div class="hero-metrics-split">
        <div class="hero-alloc-box">
          <div class="mini-section-label">Current Portfolio Allocation (Market Value)</div>
          ${broadAlloc}
          <div class="muted" style="font-size:11.5px;margin-top:6px;">Open holdings today. Recycled exit cash is not double counted.</div>
        </div>
        <div class="hero-eval-box">
          <div class="mini-section-label">Overall Evaluation Metrics (Unannualized*)</div>
          <div class="eval-grid-3">
            <div class="eval-kpi">
              <small>Total Return (Unann.)</small>
              <strong class="tabular pos">+20.50%</strong>
              <span>Realized + unrealized</span>
            </div>
            <div class="eval-kpi">
              <small>Overall Hit Rate</small>
              <strong class="tabular">78.3%</strong>
              <span>18 / 23 unique</span>
            </div>
            <div class="eval-kpi">
              <small>Profits Realized</small>
              <strong class="tabular">51.2%</strong>
              <span>Booked in cash</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="portal-grid">
      <a href="#/trades" class="portal-card">
        <div>
          <div class="portal-head">
            <span>01 · SECONDARY MARKET</span>
            <span class="pill">Since Sep 2026</span>
          </div>
          <h2>Secondary Market Equities</h2>
          <p>Pure secondary market FY26 positions with entry dates, portfolio weights, peer comparisons and concise tear sheets.</p>
          <div class="mini-stats">
            <div class="mini-stat"><small>Total Return (Unann.)</small><strong class="tabular pos">+12.56%</strong></div>
            <div class="mini-stat"><small>Payoff Ratio</small><strong class="tabular">5.88x</strong></div>
          </div>
          <div class="muted" style="font-size:12px;margin-top:8px;">${uniqueStocks} unique stocks (${openCount} open · 1 exited tranche)</div>
        </div>
        <div class="portal-cta"><span>Open Secondary Market</span><span>→</span></div>
      </a>

      <a href="#/ipos" class="portal-card">
        <div>
          <div class="portal-head">
            <span>02 · PRIMARY MARKET</span>
            <span class="pill">2 Tables</span>
          </div>
          <h2>IPO Applications &amp; Research</h2>
          <p>Separate Allotted and Not Allotted tables linked to standalone IPO research sheets backed by RHP checks.</p>
          <div class="mini-stats">
            <div class="mini-stat"><small>Hit Rate</small><strong class="tabular pos">91.7%</strong></div>
            <div class="mini-stat"><small>Total Return (Unann.)</small><strong class="tabular pos">+25.23%</strong></div>
          </div>
          <div class="muted" style="font-size:12px;margin-top:8px;">${iposCount} IPOs applied · ${allottedCount} allotted</div>
        </div>
        <div class="portal-cta"><span>Open IPO Tracker</span><span>→</span></div>
      </a>

      <a href="#/notes" class="portal-card">
        <div>
          <div class="portal-head">
            <span>03 · JOURNAL</span>
            <span class="pill">Notes</span>
          </div>
          <h2>Notes &amp; Learnings</h2>
          <p>Two track IPO framework, SBI Funds post mortem, Acutaas anchoring lesson, overlap audit and multiple compression risk controls.</p>
          <div class="mini-stats" style="grid-template-columns:1fr;">
            <div class="mini-stat"><small>Entries</small><strong class="tabular">${notesCount} Notes</strong></div>
          </div>
        </div>
        <div class="portal-cta"><span>Read Notes &amp; Learnings</span><span>→</span></div>
      </a>
    </section>

    <section class="disclaimer-bar">
      <span><strong>*Returns Note:</strong> All returns shown are unannualized (holding period under 1 year, per GIPS standards). <strong>CMPs auto updated EOD daily at 4:30 PM IST (Mon to Fri).</strong></span>
      <span><strong>Note:</strong> Best viewed on desktop for full tables and tear sheets. Personal educational record, not investment advice.</span>
    </section>
  `;
  bindInlineProfileEdits();
}

// === VIEW 0B: DEDICATED STRATEGY & EVALUATION METRICS PAGE ===
function renderStrategy(root) {
  const broadAlloc = renderAllocBar([
    { label: 'Secondary Market Holdings', pct: 53.4, color: 'var(--chart-1)' },
    { label: 'Primary IPO Holdings', pct: 46.6, color: 'var(--chart-2)' }
  ]);
  const eqAlloc = renderAllocBar([
    { label: 'GARP & Catalyst', pct: 73.1, color: 'var(--chart-1)' },
    { label: 'Defensive Anchors', pct: 16.6, color: 'var(--chart-2)' },
    { label: 'Post IPO Secondary', pct: 10.3, color: '#94a3b8' }
  ]);
  const ipoAlloc = renderAllocBar([
    { label: 'Fully Exited (7)', pct: 58.3, color: 'var(--success)', display: '7 IPOs' },
    { label: 'Partial Exit (3)', pct: 25.0, color: '#d97706', display: '3 IPOs' },
    { label: 'Holding (2)', pct: 16.7, color: 'var(--chart-1)', display: '2 IPOs' }
  ]);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="breadcrumb"><a href="#/">Home</a> / Investment Strategy</div>
        <h1 class="page-title">Investment Strategy &amp; Evaluation Metrics</h1>
        <p class="page-sub">Catalyst driven GARP across Indian secondary market equities and primary market IPOs, guided by peer comparison analysis, RHP assisted IPO screening, and active exit discipline.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a href="#/trades" class="btn btn-sm">Open Secondary Book →</a>
        <a href="#/ipos" class="btn btn-sm">Open IPO Book →</a>
      </div>
    </div>

    <div class="panel" style="padding:20px;">
      <div class="hero-metrics-split" style="margin-top:0;padding-top:0;border-top:none;">
        <div class="hero-alloc-box">
          <div class="mini-section-label">Current Portfolio Allocation (Market Value Today)</div>
          ${broadAlloc}
          <div class="muted" style="font-size:12px;margin-top:8px;">Measured on open holdings today (11 secondary market stocks and 5 primary IPO holdings). Recycled cash from completed exits is not double counted.</div>
        </div>
        <div class="hero-eval-box">
          <div class="mini-section-label">Overall Portfolio Evaluation (Unannualized*)</div>
          <div class="eval-grid-3">
            <div class="eval-kpi">
              <small>Total Return (Unann.)</small>
              <strong class="tabular pos">+20.50%</strong>
              <span>Realized + unrealized</span>
            </div>
            <div class="eval-kpi">
              <small>Overall Hit Rate</small>
              <strong class="tabular">78.3%</strong>
              <span>18 / 23 unique stocks</span>
            </div>
            <div class="eval-kpi">
              <small>Profits Realized</small>
              <strong class="tabular">51.2%</strong>
              <span>Booked in cash</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <section class="strategy-grid">
      <div class="panel strategy-card">
        <div class="portal-head">
          <span>01 · SECONDARY MARKET</span>
          <span class="pill">Since Sep 2026</span>
        </div>
        <h2>Secondary Market Strategy: Catalyst Driven GARP &amp; Peer Comparison</h2>
        <ul class="strategy-list">
          <li><strong>Earnings &amp; Margin Inflections:</strong> Focus on businesses where operating leverage, capacity ramps, or clear business catalysts are already visible in quarterly results.</li>
          <li><strong>Peer Comparison Discipline:</strong> Compare P/E, margins, RoE, and growth directly against listed industry peers to judge whether a stock is reasonably priced for its fundamentals, rather than relying on assumption heavy forecasts.</li>
          <li><strong>Defensive Anchors &amp; Exit Discipline:</strong> Pair higher beta growth ideas with steady compounders (HDFC Bank, LT Foods), book profits actively when rerating runs ahead of numbers, and track pre set exit triggers.</li>
        </ul>

        <div class="strategy-subbox">
          <div class="mini-section-label">Secondary Market Category Allocation (Cost Basis)</div>
          ${eqAlloc}
          <div class="muted" style="font-size:11.5px;margin-top:6px;">Sectors: Financials 35.8% · Fertilizers 17.2% · Healthcare 16.2% · Auto Tech 13.8% · Engg 10.3% · FMCG 6.7%</div>
        </div>

        <div class="eval-grid-2" style="margin-top:12px;">
          <div class="eval-kpi">
            <small>Total Return (Unann.)</small>
            <strong class="tabular pos">+12.56%</strong>
            <span>Realized + unrealized (Nifty 500 +7.20%)</span>
          </div>
          <div class="eval-kpi">
            <small>Hit Rate (Secondary Market)</small>
            <strong class="tabular">66.7%</strong>
            <span>8 / 12 trades (7 / 11 unique stocks)</span>
          </div>
          <div class="eval-kpi">
            <small>Payoff Ratio</small>
            <strong class="tabular">5.88x</strong>
            <span>Avg win +17.07% vs avg loss -2.90%</span>
          </div>
          <div class="eval-kpi">
            <small>Open Secondary Profit Factor</small>
            <strong class="tabular">12.40x</strong>
            <span>Gross gain per ₹1 unrealized loss</span>
          </div>
        </div>

        <div class="risk-disclosure-box" style="margin-top:12px;">
          <strong>Portfolio Risk &amp; Concentration Disclosure:</strong>
          <ul>
            <li><b>Valuation &amp; Multiple Risk:</b> 4 open positions trade between 81x and 120x P/E (Sedemac, Pine Labs, Wockhardt, Acutaas). Balanced by close quarterly tracking, partial profit booking on sharp runs, and lower multiple core holdings (HDFC Bank 19x, LT Foods 22x).</li>
            <li><b>Correlated Sector &amp; Group Exposure:</b> Exchanges (BSE + MCX = 23.4% of open cost, shared SEBI F&amp;O regulatory risk) and Ostwal Group Fertilizers (Krishana + MBAPL = 17.2%, shared promoter &amp; NBS subsidy risk).</li>
          </ul>
        </div>
      </div>

      <div class="panel strategy-card">
        <div class="portal-head">
          <span>02 · PRIMARY MARKET</span>
          <span class="pill">53 Applied · 12 Allotted</span>
        </div>
        <h2>IPO Strategy: Two Track IPO Selection &amp; Exit Discipline</h2>
        <ul class="strategy-list">
          <li><strong>Track 1 (Listing Gain / Momentum Plays):</strong> Driven by QIB subscription demand, issue sizing and listing momentum, even on 100% OFS or short earnings track records (e.g., ARCIL, Encube, Ujin, Oravel Stays, BLEL). Exited quickly without turning trades into involuntary holds.</li>
          <li><strong>Track 2 (Fundamental Holds Past Listing):</strong> RHP assisted screening on fresh issue debt reduction, peer multiples and multi year growth (e.g., Karamtara, Jio Platforms, SS Retail, InCred). Managed via partial profit booking and fundamental triggers.</li>
        </ul>

        <div class="strategy-subbox">
          <div class="mini-section-label">Allotted IPO Breakdown by Execution Status (12 Allotted)</div>
          ${ipoAlloc}
          <div class="muted" style="font-size:11.5px;margin-top:6px;">Open IPO holdings today: Jio Platforms (1 sNII lot), Karamtara (1 lot), SS Retail, SBI Funds, InCred (partial).</div>
        </div>

        <div class="eval-grid-2" style="margin-top:12px;">
          <div class="eval-kpi">
            <small>Total Return (Unann.)</small>
            <strong class="tabular pos">+25.23%</strong>
            <span>Realized + unrealized · Retail 11: +30.08%</span>
          </div>
          <div class="eval-kpi">
            <small>Median Return (Unann.)</small>
            <strong class="tabular pos">+27.96%</strong>
            <span>Blended across exits &amp; holds</span>
          </div>
          <div class="eval-kpi">
            <small>IPO Hit Rate</small>
            <strong class="tabular pos">91.7%</strong>
            <span>11 / 12 allotted profitable</span>
          </div>
          <div class="eval-kpi">
            <small>Profits Realized in Cash</small>
            <strong class="tabular">62.2%</strong>
            <span>Payoff Ratio 2.47x</span>
          </div>
        </div>
      </div>
    </section>

    <section class="disclaimer-bar">
      <span><strong>*Methodology &amp; GIPS Note:</strong> All returns shown are unannualized because holding periods are under 1 year (average ~71 days in secondary equities). Allocations reflect current open holdings without double counting recycled exit proceeds. Portfolio rupee values are kept private.</span>
    </section>
  `;
}

function editAttr(scope, key) {
  return isEditMode ? `contenteditable="true" data-edit-scope="${scope}" data-edit-key="${key}"` : '';
}

function bindInlineProfileEdits() {
  if (!isEditMode) return;
  document.querySelectorAll('[data-edit-scope="profile"]').forEach(el => {
    el.addEventListener('blur', () => {
      state.profile[el.dataset.editKey] = el.textContent.trim();
      if (el.dataset.editKey === 'headline') {
        state.profile.siteTitle = el.textContent.trim();
        syncBrand();
      }
      saveLocal();
    });
  });
}

// === VIEW 1: SECONDARY MARKET EQUITIES ===
function renderTrades(root) {
  const rows = state.trades.filter(t => tradeFilter === 'ALL' || t.status.toUpperCase() === tradeFilter);
  const uniqueCount = countUniqueStocks(state.trades);
  const openCount = state.trades.filter(t => t.status === 'Open').length;
  const exitedCount = state.trades.filter(t => t.status === 'Exited').length;
  const eqAlloc = renderAllocBar([
    { label: 'GARP & Catalyst', pct: 73.1, color: 'var(--chart-1)' },
    { label: 'Defensive Anchors', pct: 16.6, color: 'var(--chart-2)' },
    { label: 'Post IPO Secondary', pct: 10.3, color: '#94a3b8' }
  ]);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="breadcrumb"><a href="#/">Home</a> / Secondary Market Equities</div>
        <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
          <h1 class="page-title">Secondary Market Equities</h1>
          <span class="muted" style="font-size:13px;font-weight:500;">Investments started from Sep 2026</span>
        </div>
        <p class="page-sub">Click any company to open or share its research sheet. <a href="#/strategy" style="font-weight:600;">View full strategy →</a></p>
      </div>
      <input type="text" id="trade-search" class="search-input" placeholder="Search stock or sector..." />
    </div>

    <div class="panel section-metrics-card">
      <div class="hero-metrics-split" style="margin-top:0;padding-top:0;border-top:none;">
        <div class="hero-alloc-box">
          <div class="mini-section-label">Secondary Market Category Allocation (11 Open Stocks)</div>
          ${eqAlloc}
        </div>
        <div class="hero-eval-box">
          <div class="mini-section-label">Secondary Market Evaluation Metrics (Unannualized*)</div>
          <div class="eval-grid-4">
            <div class="eval-kpi">
              <small>Total Return (Unann.)</small>
              <strong class="tabular pos">+12.56%</strong>
              <span>Realized + unrealized</span>
            </div>
            <div class="eval-kpi">
              <small>Hit Rate</small>
              <strong class="tabular">66.7%</strong>
              <span>8 / 12 trades (7 / 11 stocks)</span>
            </div>
            <div class="eval-kpi">
              <small>Payoff Ratio</small>
              <strong class="tabular">5.88x</strong>
              <span>Win vs loss size</span>
            </div>
            <div class="eval-kpi">
              <small>Profit Factor</small>
              <strong class="tabular">12.40x</strong>
              <span>Open secondary book</span>
            </div>
          </div>
        </div>
      </div>
      <div class="risk-disclosure-box" style="margin-top:14px;">
        <strong>Portfolio Risk Snapshot:</strong> <b>Valuation Risk:</b> 4 open positions above 80x P/E (balanced by close quarterly tracking, partial profit booking on sharp runs, and lower multiple core holdings HDFC Bank 19x &amp; LT Foods 22x) · <b>Correlated Exposure:</b> Exchanges (BSE + MCX = <b>23.4%</b> open cost, SEBI risk) &amp; Ostwal Fertilizers (Krishana + MBAPL = <b>17.2%</b>, NBS subsidy risk). <i>Primary IPO allotments are tracked strictly under the IPOs tab to avoid double counting.</i>
      </div>
    </div>

    <div class="panel">
      <div class="panel-bar">
        <div class="filter-group">
          <button class="btn btn-sm ${tradeFilter === 'ALL' ? 'btn-primary' : ''}" data-tf="ALL">All (${uniqueCount} Stocks · ${state.trades.length} Trades)</button>
          <button class="btn btn-sm ${tradeFilter === 'OPEN' ? 'btn-primary' : ''}" data-tf="OPEN">Open (${openCount})</button>
          <button class="btn btn-sm ${tradeFilter === 'EXITED' ? 'btn-primary' : ''}" data-tf="EXITED">Exited (${exitedCount})</button>
        </div>
        <span class="muted" style="font-size:12px;">CMPs updated EOD daily at 4:30 PM IST (Mon to Fri)${state.marketUpdatedAt ? ' · Last: ' + esc(state.marketUpdatedAt) : ''} · Returns unannualized</span>
      </div>

      <div class="mobile-scroll-hint">Swipe table horizontally to view all columns →</div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Stock</th>
              <th>Setup</th>
              <th>Status</th>
              <th>Entry / Exit Date</th>
              <th class="num">Weight %</th>
              <th class="num">Entry Avg (₹)</th>
              <th class="num">CMP / Exit (₹)</th>
              <th class="num">Return %</th>
              <th class="num">Sheet</th>
            </tr>
          </thead>
          <tbody id="trades-tbody">
            ${rows.map(t => renderTradeRow(t)).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-tf]').forEach(btn => {
    btn.addEventListener('click', () => {
      tradeFilter = btn.dataset.tf;
      renderTrades(root);
    });
  });

  document.getElementById('trade-search').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#trades-tbody tr').forEach(tr => {
      tr.classList.toggle('hidden', q && !tr.textContent.toLowerCase().includes(q));
    });
  });

  bindTradeTableEvents();
}

function renderTradeRow(t) {
  const retClass = t.returnPct > 0 ? 'pos' : t.returnPct < 0 ? 'neg' : 'muted';
  const targetRoute = t.linkedIpoSlug
    ? `#/ipo/${t.linkedIpoSlug}`
    : (t.linkedTradeSlug ? `#/trade/${t.linkedTradeSlug}` : `#/trade/${t.slug}`);
  const isSheetReady = t.sheetReady || Boolean(t.linkedTradeSlug);
  const sheetLabel = isSheetReady ? 'Open Sheet →' : (t.linkedIpoSlug ? 'Open IPO →' : 'Template →');
  const ce = isEditMode ? 'contenteditable="true"' : '';
  const dateLabel = t.exitDate ? `${t.entryDate || '-'} → ${t.exitDate}` : (t.entryDate || '-');
  const wtLabel = (t.weightPct !== null && t.weightPct !== undefined) ? `${Number(t.weightPct).toFixed(1)}%` : '-';

  return `
    <tr data-slug="${esc(t.slug)}">
      <td>
        <strong ${ce} data-tfield="symbol">${esc(t.symbol)}</strong>
        <div class="muted" style="font-size:11px;">${esc(t.sector)}</div>
      </td>
      <td><span class="pill" style="font-size:11px;">${esc(t.setupTag || t.sector)}</span></td>
      <td><span class="pill" ${ce} data-tfield="status">${esc(t.status)}</span></td>
      <td class="tabular muted" style="font-size:12px;">${esc(dateLabel)}</td>
      <td class="num tabular">${esc(wtLabel)}</td>
      <td class="num tabular" ${ce} data-tfield="entryPrice">${formatNum(t.entryPrice)}</td>
      <td class="num tabular" ${ce} data-tfield="currentOrExitPrice">${formatNum(t.currentOrExitPrice)}</td>
      <td class="num tabular ${retClass}">${formatPct(t.returnPct)}</td>
      <td class="num">
        <span class="row-actions">
          <a href="${targetRoute}" style="font-weight:600;">${sheetLabel}</a>
          <button class="btn btn-sm" data-share="${targetRoute.replace(/^#/, '')}">Share</button>
          ${isEditMode ? `<button class="btn btn-sm btn-danger" data-del-trade="${esc(t.slug)}">×</button>` : ''}
        </span>
      </td>
    </tr>
  `;
}

function bindTradeTableEvents() {
  document.querySelectorAll('[data-share]').forEach(b => {
    b.addEventListener('click', () => copyShareLink(b.dataset.share));
  });
  if (!isEditMode) return;

  document.querySelectorAll('#trades-tbody [data-tfield]').forEach(cell => {
    cell.addEventListener('blur', () => {
      const slug = cell.closest('tr').dataset.slug;
      const item = state.trades.find(x => x.slug === slug);
      if (!item) return;
      const f = cell.dataset.tfield;
      const raw = cell.textContent.replace(/[₹,%\s]/g, '').trim();
      if (f === 'entryPrice' || f === 'currentOrExitPrice') {
        const num = parseFloat(raw);
        if (!Number.isNaN(num)) item[f] = num;
        if (item.entryPrice > 0 && item.currentOrExitPrice > 0) {
          item.returnPct = Number((((item.currentOrExitPrice - item.entryPrice) / item.entryPrice) * 100).toFixed(2));
        }
      } else {
        item[f] = cell.textContent.trim();
      }
      saveLocal();
      renderTrades(document.getElementById('app'));
    });
  });

  document.querySelectorAll('[data-del-trade]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.trades = state.trades.filter(t => t.slug !== btn.dataset.delTrade);
      saveLocal();
      renderTrades(document.getElementById('app'));
      toast('Trade row removed.');
    });
  });
}

// === VIEW 2: IPOs (TWO SEPARATE TABLES, SILENT LOW-GMP + MAX-PROFIT ORDER) ===
function computeIpoProfit(ipo) {
  if (!ipo.ipoPrice || ipo.ipoPrice <= 0) return ipo.profitPct ?? null;
  if (ipo.exitStatus === 'Partial Exit' && ipo.profitPct !== null && ipo.profitPct !== undefined) {
    return Number(ipo.profitPct);
  }
  if (ipo.exitPrice !== null && ipo.exitPrice !== undefined && ipo.exitPrice !== '') {
    return Number((((Number(ipo.exitPrice) - Number(ipo.ipoPrice)) / Number(ipo.ipoPrice)) * 100).toFixed(2));
  }
  if (ipo.allotted && ipo.cmp !== null && ipo.cmp !== undefined && ipo.cmp !== '') {
    return Number((((Number(ipo.cmp) - Number(ipo.ipoPrice)) / Number(ipo.ipoPrice)) * 100).toFixed(2));
  }
  return ipo.profitPct ?? null;
}

function sortByGmpSilent(list) {
  const rankMeta = (ipo) => {
    const ipoP = Number(ipo.ipoPrice) || 0;
    const gmpVal = (ipo.gmp === null || ipo.gmp === undefined || ipo.gmp === '') ? 999999 : Number(ipo.gmp);
    const gmpPct = ipoP > 0 ? (gmpVal / ipoP) * 100 : 999;
    let prof = computeIpoProfit(ipo);
    if (prof === null && ipoP > 0 && ipo.cmp) {
      prof = ((Number(ipo.cmp) - ipoP) / ipoP) * 100;
    }
    const effProf = prof === null ? -999 : Number(prof);
    // Tier 0: Low GMP (<= 20% of issue price) with positive gain -> highest gain first
    // Tier 1: Higher GMP (> 20%) with positive gain -> highest gain first
    // Tier 2: Negative or flat -> lowest GMP % first
    const tier = effProf > 0 ? (gmpPct <= 20 ? 0 : 1) : 2;
    return { tier, effProf, gmpPct, gmpVal };
  };
  return [...list].sort((a, b) => {
    const ma = rankMeta(a);
    const mb = rankMeta(b);
    if (ma.tier !== mb.tier) return ma.tier - mb.tier;
    if (ma.tier < 2) {
      if (mb.effProf !== ma.effProf) return mb.effProf - ma.effProf;
      return ma.gmpPct - mb.gmpPct;
    }
    if (ma.gmpPct !== mb.gmpPct) return ma.gmpPct - mb.gmpPct;
    return mb.effProf - ma.effProf;
  });
}

function renderIpos(root) {
  const allotted = sortByGmpSilent(state.ipos.filter(i => i.allotted));
  const notAllotted = sortByGmpSilent(state.ipos.filter(i => !i.allotted));
  const ipoAlloc = renderAllocBar([
    { label: 'Fully Exited (7)', pct: 58.3, color: 'var(--success)', display: '7 IPOs' },
    { label: 'Partial Exit (3)', pct: 25.0, color: '#d97706', display: '3 IPOs' },
    { label: 'Holding (2)', pct: 16.7, color: 'var(--chart-1)', display: '2 IPOs' }
  ]);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="breadcrumb"><a href="#/">Home</a> / IPO Applications</div>
        <h1 class="page-title">IPO Applications &amp; Research</h1>
        <p class="page-sub">Click any company to view or directly share its research sheet. <a href="#/strategy" style="font-weight:600;">View full strategy →</a></p>
      </div>
      <input type="text" id="ipo-search" class="search-input" placeholder="Search all ${state.ipos.length} IPOs..." />
    </div>

    <div class="panel section-metrics-card">
      <div class="hero-metrics-split" style="margin-top:0;padding-top:0;border-top:none;">
        <div class="hero-alloc-box">
          <div class="mini-section-label">Allotted IPO Outcome Breakdown (12 Allotted)</div>
          ${ipoAlloc}
        </div>
        <div class="hero-eval-box">
          <div class="mini-section-label">IPO Evaluation Metrics (Unannualized*)</div>
          <div class="eval-grid-4">
            <div class="eval-kpi">
              <small>Total Return (Unann.)</small>
              <strong class="tabular pos">+25.23%</strong>
              <span>Realized + unrealized</span>
            </div>
            <div class="eval-kpi">
              <small>Median Return (Unann.)</small>
              <strong class="tabular pos">+27.96%</strong>
              <span>All 12 allotted</span>
            </div>
            <div class="eval-kpi">
              <small>Hit Rate</small>
              <strong class="tabular pos">91.7%</strong>
              <span>11 / 12 allotted</span>
            </div>
            <div class="eval-kpi">
              <small>Profits Realized</small>
              <strong class="tabular">62.2%</strong>
              <span>Payoff 2.47x</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-bar">
        <h2 class="panel-title"><span class="dot-green"></span> IPOs Applied &amp; Allotted (${allotted.length})</h2>
        <span class="muted" style="font-size:12px;">CMPs &amp; 52 wk ranges updated EOD daily at 4:30 PM IST (Mon to Fri)${state.marketUpdatedAt ? ' · Last: ' + esc(state.marketUpdatedAt) : ''}</span>
      </div>
      <div class="mobile-scroll-hint">Swipe table horizontally to view all columns →</div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Company Name</th>
              <th>52-Wk Range (₹)</th>
              <th class="num">IPO Price</th>
              <th class="num">CMP</th>
              <th class="num">Exit Price</th>
              <th class="num">Profit %</th>
              <th class="num">GMP</th>
              <th>Listing Date</th>
              <th class="num">Tear-Sheet</th>
            </tr>
          </thead>
          <tbody id="ipo-allotted-body">
            ${allotted.map(renderIpoRow).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-bar">
        <h2 class="panel-title"><span class="dot-muted"></span> IPOs Applied &amp; Not Allotted (${notAllotted.length})</h2>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Company Name</th>
              <th>52-Wk Range (₹)</th>
              <th class="num">IPO Price</th>
              <th class="num">CMP</th>
              <th class="num">Exit Price</th>
              <th class="num">Profit %</th>
              <th class="num">GMP</th>
              <th>Listing Date</th>
              <th class="num">Tear-Sheet</th>
            </tr>
          </thead>
          <tbody id="ipo-not-allotted-body">
            ${notAllotted.map(renderIpoRow).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('ipo-search').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#ipo-allotted-body tr, #ipo-not-allotted-body tr').forEach(tr => {
      tr.classList.toggle('hidden', q && !tr.textContent.toLowerCase().includes(q));
    });
  });

  bindIpoTableEvents();
}

function renderIpoRow(ipo) {
  const profit = computeIpoProfit(ipo);
  const pClass = profit > 0 ? 'pos' : profit < 0 ? 'neg' : 'muted';
  const gmpClass = Number(ipo.gmp) < 0 ? 'neg' : '';
  const ce = isEditMode ? 'contenteditable="true"' : '';
  const exitStatus = ipo.exitStatus || '';
  let exitCellHtml = formatNum(ipo.exitPrice, '₹');
  if (!isEditMode && ipo.allotted) {
    if (exitStatus === 'Holding') {
      exitCellHtml = '<span class="pill" style="background:rgba(14,116,144,0.1);color:#0e7490;">Holding</span>';
    } else if (exitStatus === 'Partial Exit' && ipo.exitPrice != null) {
      exitCellHtml = `${formatNum(ipo.exitPrice, '₹')} <span class="pill" style="margin-left:4px;font-size:10px;padding:1px 5px;background:rgba(180,83,9,0.12);color:#b45309;">Partial</span>`;
    }
  }

  return `
    <tr data-slug="${esc(ipo.slug)}">
      <td>
        <strong ${ce} data-ifield="company">${esc(ipo.company)}</strong>
      </td>
      <td class="tabular muted" ${ce} data-ifield="range52w">${esc(ipo.range52w || '-')}</td>
      <td class="num tabular" ${ce} data-ifield="ipoPrice">${formatNum(ipo.ipoPrice, '₹')}</td>
      <td class="num tabular" ${ce} data-ifield="cmp">${formatNum(ipo.cmp, '₹')}</td>
      <td class="num tabular muted" ${ce} data-ifield="exitPrice">${exitCellHtml}</td>
      <td class="num tabular ${pClass}">${formatPct(profit)}</td>
      <td class="num tabular ${gmpClass}" ${ce} data-ifield="gmp">${formatNum(ipo.gmp, '₹')}</td>
      <td class="tabular muted" ${ce} data-ifield="listingDate">${esc(ipo.listingDate || '-')}</td>
      <td class="num">
        <span class="row-actions">
          <a href="#/ipo/${esc(ipo.slug)}" style="font-weight:600;">${ipo.sheetReady ? 'Open →' : 'Template →'}</a>
          <button class="btn btn-sm" data-share="/ipo/${esc(ipo.slug)}">Share</button>
          ${isEditMode ? `<button class="btn btn-sm" data-flip-allot="${esc(ipo.slug)}" title="Move between Allotted and Not Allotted">${ipo.allotted ? 'To Not Allot' : 'To Allotted'}</button>` : ''}
          ${isEditMode ? `<button class="btn btn-sm btn-danger" data-del-ipo="${esc(ipo.slug)}">×</button>` : ''}
        </span>
      </td>
    </tr>
  `;
}

function bindIpoTableEvents() {
  document.querySelectorAll('[data-share]').forEach(b => {
    b.addEventListener('click', () => copyShareLink(b.dataset.share));
  });
  if (!isEditMode) return;

  document.querySelectorAll('[data-ifield]').forEach(cell => {
    cell.addEventListener('blur', () => {
      const slug = cell.closest('tr').dataset.slug;
      const item = state.ipos.find(x => x.slug === slug);
      if (!item) return;
      const f = cell.dataset.ifield;
      const raw = cell.textContent.replace(/[₹,\s]/g, '').trim();
      if (f === 'ipoPrice' || f === 'cmp' || f === 'exitPrice' || f === 'gmp') {
        item[f] = raw === '-' || raw === '' || isNaN(Number(raw)) ? null : Number(raw);
      } else {
        item[f] = cell.textContent.trim();
      }
      saveLocal();
      renderIpos(document.getElementById('app'));
    });
  });

  document.querySelectorAll('[data-flip-allot]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = state.ipos.find(x => x.slug === btn.dataset.flipAllot);
      if (item) {
        item.allotted = !item.allotted;
        saveLocal();
        renderIpos(document.getElementById('app'));
        toast(`Moved ${item.company} to ${item.allotted ? 'Allotted' : 'Not Allotted'}.`);
      }
    });
  });

  document.querySelectorAll('[data-del-ipo]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.ipos = state.ipos.filter(x => x.slug !== btn.dataset.delIpo);
      saveLocal();
      renderIpos(document.getElementById('app'));
      toast('IPO row removed.');
    });
  });
}

// === DYNAMIC SVG INTRA-FIRM CHART BUILDER ===
function buildIntraChartSvg(chart) {
  if (!chart || !chart.bars || chart.bars.length === 0) return '';
  const bars = chart.bars;
  const line = chart.line || [];
  const maxBar = Math.max(...bars.map(b => b.value)) * 1.15 || 100;
  const minLine = line.length ? Math.min(...line.map(l => l.value)) : 0;
  const maxLine = line.length ? Math.max(...line.map(l => l.value)) : 100;
  const lineSpan = Math.max(maxLine - minLine, 1);

  const xs = bars.length === 3 ? [78, 162, 246] : bars.map((_, i) => 64 + i * (192 / Math.max(bars.length - 1, 1)));
  const barRects = bars.map((b, i) => {
    const h = Math.max(16, Math.round((b.value / maxBar) * 78));
    const y = 110 - h;
    const op = (0.35 + (i / Math.max(bars.length - 1, 1)) * 0.5).toFixed(2);
    return `
      <rect x="${xs[i] - 15}" y="${y}" width="30" height="${h}" rx="3" fill="var(--chart-1)" opacity="${op}" />
      <text x="${xs[i]}" y="104" text-anchor="middle" font-size="12" font-weight="${i === bars.length - 1 ? '700' : '500'}" fill="var(--text)">${esc(b.display)}</text>
      <text x="${xs[i]}" y="128" text-anchor="middle" font-size="12" fill="var(--text-muted)">${esc(b.label)}</text>
    `;
  }).join('');

  let lineSvg = '';
  if (line.length === bars.length) {
    const pts = line.map((pt, i) => {
      const y = Math.round(74 - ((pt.value - minLine) / lineSpan) * 40);
      return { x: xs[i], y, display: pt.display };
    });
    const poly = pts.map(p => `${p.x},${p.y}`).join(' ');
    lineSvg = `
      <polyline fill="none" stroke="var(--chart-2)" stroke-width="2.5" points="${poly}" />
      ${pts.map(p => `
        <circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--chart-2)" />
        <text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--chart-2)">${esc(p.display)}</text>
      `).join('')}
    `;
  }

  return `
    <svg viewBox="0 0 320 142" style="width:100%;height:auto;display:block;" role="img" aria-label="${esc(chart.title || 'Trend chart')}">
      <line x1="32" y1="22" x2="292" y2="22" stroke="var(--border)" stroke-dasharray="3 3" />
      <line x1="32" y1="66" x2="292" y2="66" stroke="var(--border)" stroke-dasharray="3 3" />
      <line x1="32" y1="110" x2="292" y2="110" stroke="var(--border)" />
      ${barRects}
      ${lineSvg}
    </svg>
  `;
}

// === VIEW 3A: IPO 1-PAGE TEAR-SHEET ===
function ensureIpoCards(ipo) {
  if (Array.isArray(ipo.cards) && ipo.cards.length > 0) return ipo.cards;
  ipo.cards = [
    { id: 'c1', span: 1, accent: '', title: '01. BUSINESS OVERVIEW', html: `<p>Core products, revenue mix, manufacturing/service scale and main markets for ${esc(ipo.company)}.</p>` },
    { id: 'c2', span: 1, accent: '', title: '02. INDUSTRY OUTLOOK (TO FY30)', html: `<p>Expected sector growth through FY30 and primary demand drivers from the RHP industry section.</p>` },
    { id: 'c3', span: 1, accent: 'accent-green', title: '03. INVESTMENT THESIS (BY PRICE IMPACT)', html: `<ol><li><b>Primary driver:</b> Key catalyst or competitive strength.</li><li><b>Peer valuation:</b> How issue P/E stacks up against listed peers.</li></ol>` },
    { id: 'c4', span: 1, accent: 'accent-red', title: '04. RISKS TO THESIS (RHP, BY PRICE IMPACT)', html: `<ol><li><b>Top risk:</b> Biggest threat to earnings or share price from RHP risk factors.</li><li><b>Second risk:</b> Margin, customer concentration or execution risk.</li></ol>` },
    { id: 'c5', span: 2, accent: '', title: '05. INTRA-FIRM TREND & PEER COMPARISON', html: `<p>Add FY24 to FY26 financials trend and inter-firm peer comparison table here.</p>` },
    { id: 'c6', span: 1, accent: '', title: '06A. FINANCIALS & KPIs (₹ Cr)', html: `<p>Add restated Revenue, EBITDA, PAT, RoE and Debt/Equity from RHP / Chittorgarh.</p>` },
    { id: 'c7', span: 1, accent: '', title: '06B. SUBSCRIPTION & OBJECTS OF ISSUE', html: `<p>Add QIB / NII / Retail subscription multiples and fresh issue vs OFS breakdown.</p>` }
  ];
  return ipo.cards;
}

function renderIpoSheet(root, slug) {
  const ipo = state.ipos.find(i => i.slug === slug);
  if (!ipo) {
    root.innerHTML = `<div class="panel" style="padding:24px;"><h2>IPO not found</h2><a href="#/ipos" class="btn">← Back to IPOs</a></div>`;
    return;
  }
  const cards = ensureIpoCards(ipo);
  const kpi = ipo.kpi || {
    priceSub: ipo.ipoPrice ? `Issue Price` : '-',
    issueSize: '-',
    issueSizeSub: '-',
    listingSub: 'NSE / BSE',
    issueType: 'Mainboard',
    issueTypeSub: '-',
    preIpoPe: '-',
    preIpoPeSub: '-'
  };
  const profit = (ipo.ipoPrice && ipo.exitPrice)
    ? Number((((ipo.exitPrice - ipo.ipoPrice) / ipo.ipoPrice) * 100).toFixed(2))
    : ipo.profitPct;
  const ce = isEditMode ? 'contenteditable="true"' : '';

  root.innerHTML = `
    <div class="sheet-actions no-print">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <a href="#/ipos" class="btn btn-sm">← Back to IPOs</a>
        <span class="muted" style="font-size:12px;">Standalone link: <code class="tabular">#/ipo/${esc(ipo.slug)}</code></span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm" id="btn-copy-sheet-link">Copy Firm Link</button>
        <button class="btn btn-sm btn-primary" id="btn-print-pdf">Export 1-Page PDF</button>
      </div>
    </div>

    <article class="tear-sheet">
      <div class="sheet-masthead">
        <div>
          <div class="sheet-kicker">EQUITY RESEARCH · INITIAL PUBLIC OFFERING</div>
          <h1 class="sheet-title" ${ce} data-sheet-meta="company">${esc(ipo.company).toUpperCase()} <span>| IPO RESEARCH</span></h1>
        </div>
        <div class="sheet-meta-right">
          <div style="font-weight:700;color:var(--text);" ${ce} data-sheet-meta="reportDate">${esc(ipo.reportDate || ipo.listingDate || '')}</div>
          <div>${esc(ipo.exchange || 'NSE / BSE Mainboard')}</div>
        </div>
      </div>

      <div class="kpi-strip kpi-strip-5">
        <div class="kpi-cell">
          <div class="kpi-label">IPO Price</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="ipoPrice">${formatNum(ipo.ipoPrice, '₹')}</div>
          <div class="kpi-sub" ${ce} data-sheet-kpi="priceSub">${esc(kpi.priceSub)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Issue Size</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="issueSize">${esc(kpi.issueSize)}</div>
          <div class="kpi-sub" ${ce} data-sheet-kpi="issueSizeSub">${esc(kpi.issueSizeSub)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Listing Date</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="listingDate">${esc(ipo.listingDate || '-')}</div>
          <div class="kpi-sub" ${ce} data-sheet-kpi="listingSub">${esc(kpi.listingSub)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Issue Type</div>
          <div class="kpi-value" ${ce} data-sheet-kpi="issueType">${esc(kpi.issueType)}</div>
          <div class="kpi-sub" ${ce} data-sheet-kpi="issueTypeSub">${esc(kpi.issueTypeSub)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Pre-IPO P/E</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="preIpoPe">${esc(kpi.preIpoPe)}</div>
          <div class="kpi-sub" ${ce} data-sheet-kpi="preIpoPeSub">${esc(kpi.preIpoPeSub)}</div>
        </div>
      </div>

      <div id="sheet-cards-grid" class="cards-grid"></div>

      <div class="sheet-footer">
        <div>
          <strong>Sources:</strong>
          ${(ipo.sources && ipo.sources.length)
            ? ipo.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')
            : `<a href="https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=11" target="_blank" rel="noopener">SEBI RHP Filings</a> · <a href="https://www.chittorgarh.com/" target="_blank" rel="noopener">Chittorgarh IPO Data</a>`
          }
        </div>
        <span>${esc(ipo.reportDate || ipo.listingDate || '')}</span>
      </div>

      <details class="outcome-drawer no-print">
        <summary>Personal Application Outcome (Hidden from 1-Page PDF)</summary>
        <div class="outcome-grid">
          <div><div class="muted">Status</div><strong>${ipo.allotted ? 'Allotted' : 'Not Allotted'}</strong></div>
          <div><div class="muted">Exit Price</div><strong class="tabular">${formatNum(ipo.exitPrice, '₹')}</strong></div>
          <div><div class="muted">Profit %</div><strong class="tabular ${profit > 0 ? 'pos' : profit < 0 ? 'neg' : ''}">${formatPct(profit)}</strong></div>
          <div><div class="muted">52-Wk Range</div><strong class="tabular">${esc(ipo.range52w || '-')}</strong></div>
        </div>
      </details>
    </article>
  `;

  document.getElementById('btn-copy-sheet-link').addEventListener('click', () => copyShareLink(`/ipo/${ipo.slug}`));
  document.getElementById('btn-print-pdf').addEventListener('click', () => window.print());
  renderSheetCards('ipo', ipo);
  bindSheetMetaEdits(ipo, 'ipo');
}

// === VIEW 3B: EQUITY TRADE 1-PAGE CHEAT SHEET ===
function ensureTradeCards(trade) {
  if (Array.isArray(trade.cards) && trade.cards.length > 0) return trade.cards;
  trade.cards = [
    { id: 'tc1', span: 1, accent: 'accent-green', title: '01. INVESTMENT THESIS (BY PRICE IMPACT)', html: `<ol><li><b>Core driver:</b> Main reason for taking this position in ${esc(trade.symbol)}.</li><li><b>Catalyst:</b> Expected trigger or peer valuation support.</li></ol>` },
    { id: 'tc2', span: 1, accent: 'accent-red', title: '02. RISKS TO THESIS (BY PRICE IMPACT)', html: `<ol><li><b>Top risk:</b> Biggest threat to earnings or multiple.</li><li><b>Secondary risk:</b> Industry cycle or competition risk.</li></ol>` },
    { id: 'tc3', span: 2, accent: '', title: '03. INTRA-FIRM TREND & PEER COMPARISON', html: `<p>Add intra-firm financial trend chart and inter-firm peer comparison table here.</p>` },
    { id: 'tc4', span: 2, accent: '', title: '04. EXIT TRIGGERS / WHAT I AM WATCHING', html: `<p>Clear conditions under which to trim or exit this trade.</p>` }
  ];
  return trade.cards;
}

function renderTradeSheet(root, slug) {
  const trade = state.trades.find(t => t.slug === slug);
  if (!trade) {
    root.innerHTML = `<div class="panel" style="padding:24px;"><h2>Trade not found</h2><a href="#/trades" class="btn">← Back to FY26 Trades</a></div>`;
    return;
  }
  ensureTradeCards(trade);
  const retClass = trade.returnPct > 0 ? 'pos' : trade.returnPct < 0 ? 'neg' : '';
  const ce = isEditMode ? 'contenteditable="true"' : '';

  root.innerHTML = `
      <div class="sheet-actions no-print">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <a href="#/trades" class="btn btn-sm">← Back to Secondary Market</a>
          <span class="muted" style="font-size:12px;">Standalone link: <code class="tabular">#/trade/${esc(trade.slug)}</code></span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm" id="btn-copy-sheet-link">Copy Stock Link</button>
          <button class="btn btn-sm btn-primary" id="btn-print-pdf">Export 1-Page PDF</button>
        </div>
      </div>

      <article class="tear-sheet">
      <div class="sheet-masthead">
        <div>
          <div class="sheet-kicker">SECONDARY MARKET RESEARCH · ${esc(trade.sector).toUpperCase()}${trade.setupTag ? ' · ' + esc(trade.setupTag).toUpperCase() : ''}</div>
          <h1 class="sheet-title">${esc(trade.companyName || trade.symbol).toUpperCase()} <span>(NSE: ${esc(trade.symbol)})</span></h1>
        </div>
        <div class="sheet-meta-right">
          <span class="pill">${esc(trade.status)} · ${esc(trade.entryDate || 'FY26')}${trade.weightPct ? ' · Weight ' + Number(trade.weightPct).toFixed(1) + '%' : ''}</span>
        </div>
      </div>

      <div class="kpi-strip kpi-strip-5">
        <div class="kpi-cell">
          <div class="kpi-label">Entry Avg (${esc(trade.entryDate || 'FY26')})</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="entryPrice">${formatNum(trade.entryPrice, '₹')}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">${trade.status === 'Exited' ? 'Exit Price' : 'Current Price'}</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="currentOrExitPrice">${formatNum(trade.currentOrExitPrice, '₹')}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Return (Unann.)</div>
          <div class="kpi-value tabular ${retClass}">${formatPct(trade.returnPct)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">Secondary Book Weight</div>
          <div class="kpi-value tabular">${trade.weightPct ? Number(trade.weightPct).toFixed(1) + '%' : '-'}</div>
          <div class="kpi-sub">${esc(trade.setupTag || '')}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-label">${esc(trade.peLabel || 'TTM P/E')}</div>
          <div class="kpi-value tabular" ${ce} data-sheet-kpi="peSummary">${esc(trade.peSummary || '-')}</div>
        </div>
      </div>

      <div id="sheet-cards-grid" class="cards-grid"></div>

      <div class="sheet-footer">
        <div>
          <strong>Sources:</strong>
          ${(trade.sources && trade.sources.length)
            ? trade.sources.map(s => `<a href="${esc(s.url)}" ${s.url.startsWith('#') ? '' : 'target="_blank" rel="noopener"'}>${esc(s.label)}</a>`).join(' · ')
            : `<a href="https://www.screener.in/" target="_blank" rel="noopener">Screener.in</a> · Company Filings`
          }
          · <a href="https://github.com/aayushchoraria11-ux/investment-journal/commits/main/data/site-data.json" target="_blank" rel="noopener">View GitHub revision history</a>
        </div>
        <span>${esc(trade.asOf || 'FY26 Equity Journal')}</span>
      </div>
    </article>
  `;

  document.getElementById('btn-copy-sheet-link').addEventListener('click', () => copyShareLink(`/trade/${trade.slug}`));
  document.getElementById('btn-print-pdf').addEventListener('click', () => window.print());
  renderSheetCards('trade', trade);
  bindSheetMetaEdits(trade, 'trade');
}

function bindSheetMetaEdits(record, type) {
  if (!isEditMode) return;
  document.querySelectorAll('[data-sheet-kpi]').forEach(el => {
    el.addEventListener('blur', () => {
      const key = el.dataset.sheetKpi;
      const val = el.textContent.trim();
      if (type === 'ipo') {
        if (key === 'ipoPrice') record.ipoPrice = parseFloat(val.replace(/[₹,\s]/g, '')) || record.ipoPrice;
        else if (key === 'listingDate') record.listingDate = val;
        else {
          record.kpi = record.kpi || {};
          record.kpi[key] = val;
        }
      } else {
        if (key === 'entryPrice' || key === 'currentOrExitPrice') {
          const n = parseFloat(val.replace(/[₹,\s]/g, ''));
          if (!Number.isNaN(n)) record[key] = n;
          if (record.entryPrice > 0 && record.currentOrExitPrice > 0) {
            record.returnPct = Number((((record.currentOrExitPrice - record.entryPrice) / record.entryPrice) * 100).toFixed(2));
          }
        } else {
          record[key] = val;
        }
      }
      saveLocal();
    });
  });
}

// === MODULAR DRAG-AND-DROP CARD RENDERER ===
function renderSheetCards(recordType, record) {
  const grid = document.getElementById('sheet-cards-grid');
  grid.innerHTML = '';

  record.cards.forEach((card, idx) => {
    const el = document.createElement('div');
    el.className = `sheet-card ${card.span === 2 ? 'span-2' : ''} ${card.accent || ''}`;
    el.draggable = isEditMode;

    let bodyHtml = card.html || '';
    if (card.type === 'comparison' && card.chart) {
      bodyHtml = `
        <div class="comparison-split">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
              <strong style="color:var(--text);">${esc(card.chart.title)}</strong>
              <span class="muted">${esc(card.chart.period)}</span>
            </div>
            ${buildIntraChartSvg(card.chart)}
          </div>
          <div>
            <div style="font-size:12px;font-weight:700;color:var(--text);margin-bottom:6px;">${esc(card.peerTitle || 'Peer Comparison')}</div>
            <div class="table-wrap">${card.peerTableHtml || ''}</div>
            ${card.takeaway ? `<p class="takeaway-line">${card.takeaway}</p>` : ''}
          </div>
        </div>
      `;
    }

    el.innerHTML = `
      <div class="card-head">
        <h3 ${isEditMode ? 'contenteditable="true"' : ''} data-card-title="${idx}">${esc(card.title)}</h3>
        ${isEditMode ? `
          <div class="card-controls no-print">
            <button class="btn btn-sm" data-card-span="${idx}" title="Toggle half or full width">${card.span === 2 ? '1/2' : 'Full'}</button>
            <button class="btn btn-sm btn-danger" data-card-del="${idx}" title="Remove box">×</button>
            <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
          </div>
        ` : ''}
      </div>
      <div class="card-body" ${isEditMode && card.type !== 'comparison' ? 'contenteditable="true"' : ''} data-card-body="${idx}">
        ${bodyHtml}
      </div>
    `;

    if (isEditMode) {
      el.addEventListener('dragstart', () => { dragSource = idx; el.classList.add('dragging'); });
      el.addEventListener('dragend', () => {
        el.classList.remove('dragging');
        grid.querySelectorAll('.sheet-card').forEach(c => c.classList.remove('drag-over'));
      });
      el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drag-over'); });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', e => {
        e.preventDefault();
        if (dragSource !== null && dragSource !== idx) {
          const moved = record.cards.splice(dragSource, 1)[0];
          record.cards.splice(idx, 0, moved);
          dragSource = null;
          saveLocal();
          renderSheetCards(recordType, record);
          toast('Card reordered.');
        }
      });

      // Persist inline card edits
      const titleEl = el.querySelector(`[data-card-title="${idx}"]`);
      titleEl.addEventListener('blur', () => {
        record.cards[idx].title = titleEl.textContent.trim();
        saveLocal();
      });

      const bodyEl = el.querySelector(`[data-card-body="${idx}"]`);
      if (card.type !== 'comparison') {
        bodyEl.addEventListener('blur', () => {
          record.cards[idx].html = bodyEl.innerHTML;
          saveLocal();
        });
      } else {
        const takeawayEl = bodyEl.querySelector('.takeaway-line');
        if (takeawayEl) {
          takeawayEl.contentEditable = 'true';
          takeawayEl.addEventListener('blur', () => {
            record.cards[idx].takeaway = takeawayEl.innerHTML;
            saveLocal();
          });
        }
      }

      el.querySelector(`[data-card-span="${idx}"]`).addEventListener('click', () => {
        record.cards[idx].span = record.cards[idx].span === 2 ? 1 : 2;
        saveLocal();
        renderSheetCards(recordType, record);
      });

      el.querySelector(`[data-card-del="${idx}"]`).addEventListener('click', () => {
        record.cards.splice(idx, 1);
        saveLocal();
        renderSheetCards(recordType, record);
        toast('Box removed.');
      });
    }

    grid.appendChild(el);
  });
}

// === VIEW 4: NOTES & LEARNINGS ===
function renderNotes(root) {
  const ce = isEditMode ? 'contenteditable="true"' : '';
  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="breadcrumb"><a href="#/">Home</a> / Notes &amp; Learnings</div>
        <h1 class="page-title">Notes &amp; Market Learnings</h1>
        <p class="page-sub">Short takeaways from RHP readings, peer studies and trade reviews.</p>
      </div>
      ${isEditMode ? `<button id="notes-inline-add" class="btn btn-primary">+ Write New Note</button>` : ''}
    </div>

    <div class="notes-grid">
      ${state.notes.map((n, idx) => `
        <article class="note-card" data-note-idx="${idx}">
          <div class="note-meta">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="pill" ${ce} data-nfield="tag">${esc(n.tag)}</span>
              <span class="muted" ${ce} data-nfield="date">${esc(n.date)}</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm" data-share="/notes/${esc(n.id)}">Share</button>
              ${isEditMode ? `<button class="btn btn-sm btn-danger" data-del-note="${idx}">Delete</button>` : ''}
            </div>
          </div>
          <h2 ${ce} data-nfield="title">${esc(n.title)}</h2>
          <p ${ce} data-nfield="body">${esc(n.body)}</p>
        </article>
      `).join('')}
    </div>
  `;

  document.querySelectorAll('[data-share]').forEach(b => {
    b.addEventListener('click', () => copyShareLink(b.dataset.share));
  });

  if (!isEditMode) return;
  const addBtn = document.getElementById('notes-inline-add');
  if (addBtn) addBtn.addEventListener('click', addNewNote);

  document.querySelectorAll('.note-card [data-nfield]').forEach(el => {
    el.addEventListener('blur', () => {
      const idx = Number(el.closest('.note-card').dataset.noteIdx);
      state.notes[idx][el.dataset.nfield] = el.textContent.trim();
      saveLocal();
    });
  });

  document.querySelectorAll('[data-del-note]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.notes.splice(Number(btn.dataset.delNote), 1);
      saveLocal();
      renderNotes(root);
      toast('Note deleted.');
    });
  });
}

// === OWNER ACTIONS ===
function addBoxToActiveSheet() {
  const rec = currentRoute.page === 'ipo'
    ? state.ipos.find(i => i.slug === currentRoute.slug)
    : state.trades.find(t => t.slug === currentRoute.slug);
  if (!rec) return;
  rec.cards = rec.cards || [];
  rec.cards.push({
    id: 'box-' + Date.now(),
    span: 1,
    accent: '',
    title: 'CUSTOM NOTE',
    html: '<p>Click here to write your analysis or add quick metrics.</p>'
  });
  saveLocal();
  renderCurrentView();
  toast('Added new draggable box.');
}

function addRowToActiveTable() {
  if (currentRoute.page === 'trades') {
    const sym = prompt('Stock symbol (e.g. HDFCBANK):');
    if (!sym) return;
    const clean = sym.trim().toUpperCase();
    if (EXCLUDED_SYMBOLS.has(clean)) {
      toast(`${clean} is on your exclusion list.`);
      return;
    }
    state.trades.unshift({
      slug: clean.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      symbol: clean,
      companyName: clean,
      sector: 'Sector',
      status: 'Open',
      entryPrice: 0,
      currentOrExitPrice: 0,
      returnPct: 0,
      sheetReady: false
    });
    saveLocal();
    renderCurrentView();
    toast(`Added ${clean}. Click any cell to edit.`);
  } else if (currentRoute.page === 'ipos') {
    const name = prompt('IPO Company Name:');
    if (!name) return;
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    state.ipos.push({
      slug,
      company: name.trim(),
      allotted: true,
      range52w: '-',
      ipoPrice: null,
      exitPrice: null,
      profitPct: null,
      gmp: 0,
      listingDate: '-',
      sheetReady: false
    });
    saveLocal();
    renderCurrentView();
    toast(`Added ${name.trim()} to Allotted table.`);
  }
}

function addNewNote() {
  const today = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  state.notes.unshift({
    id: 'note-' + Date.now(),
    tag: 'Research',
    date: today,
    title: 'New Learning Note',
    body: 'Click here to write your key takeaway or lesson.'
  });
  saveLocal();
  renderCurrentView();
  toast('Created new note.');
}

function downloadJsonBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'site-data.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Downloaded site-data.json');
}

const OWNER_REPO = 'aayushchoraria11-ux/investment-journal';

// === GITHUB 1-CLICK LIVE PUBLISH & OWNER VERIFICATION ===
async function verifyGitHubOwnerToken(token) {
  if (!token) return false;
  try {
    const res = await fetch(`https://api.github.com/repos/${OWNER_REPO}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json'
      }
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.permissions && (data.permissions.push || data.permissions.admin || data.permissions.maintain));
  } catch {
    return false;
  }
}

function openPublishModal() {
  const modal = document.getElementById('publish-modal');
  const savedCfg = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || '{}');
  document.getElementById('gh-repo').value = savedCfg.repo || OWNER_REPO;
  document.getElementById('gh-branch').value = savedCfg.branch || 'main';
  if (savedCfg.token) document.getElementById('gh-token').value = savedCfg.token;
  document.getElementById('publish-status').classList.add('hidden');
  modal.classList.remove('hidden');
}

async function publishToGitHub(e) {
  e.preventDefault();
  const repo = document.getElementById('gh-repo').value.trim();
  const branch = document.getElementById('gh-branch').value.trim() || 'main';
  const token = document.getElementById('gh-token').value.trim();
  const message = document.getElementById('gh-message').value.trim() || 'Update journal data';
  const statusEl = document.getElementById('publish-status');

  localStorage.setItem(GH_CONFIG_KEY, JSON.stringify({ repo, branch, token }));
  statusEl.classList.remove('hidden');
  statusEl.textContent = 'Pushing updated data/site-data.json to GitHub...';

  try {
    const apiUrl = `https://api.github.com/repos/${repo}/contents/data/site-data.json`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };

    let sha = undefined;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const jsonStr = JSON.stringify(state, null, 2);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = '';
    bytes.forEach(b => (binary += String.fromCharCode(b)));
    const content = btoa(binary);

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ message, content, branch, ...(sha ? { sha } : {}) })
    });

    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub API returned ${putRes.status}`);
    }

    originalData = structuredClone(state);
    statusEl.textContent = 'Published! Your live public website will refresh automatically in ~20 seconds.';
    toast('Changes published live to GitHub!');
  } catch (err) {
    statusEl.textContent = `Publish failed: ${err.message}. You can use "Download JSON Instead" as a backup.`;
  }
}

// --- Events & Toast ---
function bindGlobalEvents() {
  window.addEventListener('hashchange', handleRoute);
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

  const openAuthModal = (msg = '') => {
    const modal = document.getElementById('owner-auth-modal');
    const st = document.getElementById('auth-status');
    const inp = document.getElementById('auth-gh-token');
    const savedCfg = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || '{}');
    inp.value = savedCfg.token || '';
    if (msg) {
      st.textContent = msg;
      st.classList.remove('hidden');
    } else {
      st.classList.add('hidden');
    }
    modal.classList.remove('hidden');
    setTimeout(() => inp.focus(), 50);
  };

  const closeAuthModal = () => {
    document.getElementById('owner-auth-modal').classList.add('hidden');
  };

  const requestOwnerToggle = async () => {
    if (isEditMode) {
      isEditMode = false;
      updateEditRibbonControls();
      renderCurrentView();
      toast('Exited Edit Mode.');
      return;
    }
    const savedCfg = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || '{}');
    if (savedCfg.token) {
      toast('Verifying owner access...');
      const ok = await verifyGitHubOwnerToken(savedCfg.token);
      if (ok) {
        isEditMode = true;
        updateEditRibbonControls();
        renderCurrentView();
        toast('Owner Edit Mode enabled.');
        return;
      }
      openAuthModal('Saved token could not be verified. Please enter a valid GitHub PAT.');
      return;
    }
    openAuthModal();
  };

  document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
  document.getElementById('cancel-auth-modal').addEventListener('click', closeAuthModal);
  document.getElementById('owner-auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const token = document.getElementById('auth-gh-token').value.trim();
    const st = document.getElementById('auth-status');
    st.classList.remove('hidden');
    st.textContent = 'Verifying repository write access with GitHub...';
    const ok = await verifyGitHubOwnerToken(token);
    if (!ok) {
      st.textContent = 'Access denied. Token must have write permission on aayushchoraria11-ux/investment-journal.';
      return;
    }
    const savedCfg = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || '{}');
    localStorage.setItem(GH_CONFIG_KEY, JSON.stringify({
      repo: savedCfg.repo || OWNER_REPO,
      branch: savedCfg.branch || 'main',
      token
    }));
    closeAuthModal();
    isEditMode = true;
    updateEditRibbonControls();
    renderCurrentView();
    toast('Owner verified. Edit Mode enabled.');
  });

  document.getElementById('btn-exit-edit').addEventListener('click', requestOwnerToggle);

  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      requestOwnerToggle();
    }
  });

  // Support secret bookmark ?edit=1 (still requires verified GitHub PAT)
  if (new URLSearchParams(window.location.search).get('edit') === '1') {
    requestOwnerToggle();
  }

  document.getElementById('btn-add-box').addEventListener('click', addBoxToActiveSheet);
  document.getElementById('btn-add-row').addEventListener('click', addRowToActiveTable);
  document.getElementById('btn-add-note').addEventListener('click', addNewNote);
  document.getElementById('btn-export-json').addEventListener('click', downloadJsonBackup);
  document.getElementById('btn-reset-local').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state = structuredClone(originalData);
    enforceExclusions();
    syncBrand();
    renderCurrentView();
    toast('Discarded unsaved local edits.');
  });

  document.getElementById('btn-publish-github').addEventListener('click', openPublishModal);
  document.getElementById('close-publish-modal').addEventListener('click', () => {
    document.getElementById('publish-modal').classList.add('hidden');
  });
  document.getElementById('btn-download-fallback').addEventListener('click', downloadJsonBackup);
  document.getElementById('publish-form').addEventListener('submit', publishToGitHub);
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

init();
