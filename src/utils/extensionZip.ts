import JSZip from 'jszip';
import type { ResearchPaper, TriageStatus } from '../types/paper';

const ICON_URL = '/src/assets/images/geo_extension_icon_1798370524223.jpg';

async function renderIconBlob(size: number, img: HTMLImageElement | null): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context for extension icon.');
  }

  if (img) {
    ctx.drawImage(img, 0, 0, size, size);
  } else {
    // Crisp fallback icon matching the GeoDigest brand mark
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = Math.max(1.5, size * 0.06);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI, false);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, size * 0.06);
    ctx.beginPath();
    ctx.moveTo(size / 2, size * 0.22);
    ctx.lineTo(size * 0.74, size * 0.44);
    ctx.lineTo(size / 2, size * 0.74);
    ctx.lineTo(size * 0.26, size * 0.44);
    ctx.closePath();
    ctx.stroke();
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Failed to export ${size}px icon.`));
    }, 'image/png');
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function buildExtensionCss(): string {
  return `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --ink: #0f172a;
  --muted: #475569;
  --subtle: #64748b;
  --border: #e2e8f0;
  --accent: #2563eb;
  --accent-hover: #1d4ed8;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
  line-height: 1.5;
}

body.popup-mode {
  width: 400px;
  height: 580px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

body.sidepanel-mode {
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topbar {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
  letter-spacing: -0.02em;
}

.brand img {
  width: 20px;
  height: 20px;
  border-radius: 4px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.panel-btn {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.panel-btn:hover {
  color: var(--ink);
  border-color: #cbd5e1;
}

.panel-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

.sync-bar {
  background: var(--bg);
  border-bottom: 1px solid var(--border);
  padding: 5px 16px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  color: var(--subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.sync-bar.error {
  background: #fef2f2;
  color: #b91c1c;
}

.auto-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
}

.auto-toggle input {
  width: 12px;
  height: 12px;
  accent-color: var(--accent);
}

.source-badge {
  font-size: 10px;
  color: var(--accent);
  font-weight: 500;
}

.controls {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 10px 16px;
  flex-shrink: 0;
}

.search-input {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 7px 10px;
  font-size: 12px;
  color: var(--ink);
  background: var(--bg);
  outline: none;
  margin-bottom: 8px;
}

.search-input:focus {
  border-color: var(--accent);
  background: var(--surface);
}

.tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.tabs::-webkit-scrollbar {
  display: none;
}

.tab {
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}

.tab.active {
  background: var(--ink);
  color: #ffffff;
}

.tab:not(.active):hover {
  background: #f1f5f9;
  color: var(--ink);
}

.scroll-area {
  flex: 1;
  overflow-y: auto;
  background: var(--surface);
}

.paper-row {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  transition: background 140ms ease;
}

.paper-row:hover {
  background: var(--bg);
}

.paper-meta {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  color: var(--subtle);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.paper-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.35;
  margin-bottom: 4px;
}

.paper-impact {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.4;
}

.detail {
  padding: 14px 16px 24px;
}

.back-btn {
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  margin-bottom: 12px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.detail-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.3;
  margin-bottom: 6px;
  color: var(--ink);
}

.section {
  border-top: 1px solid var(--border);
  padding-top: 10px;
  margin-top: 12px;
}

.section-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--subtle);
  margin-bottom: 4px;
}

.section-text {
  font-size: 12.5px;
  color: var(--ink);
  line-height: 1.5;
}

.decision-box {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
  margin-top: 12px;
  padding: 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.btn-primary {
  background: var(--accent);
  color: #ffffff;
  text-decoration: none;
  padding: 7px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  border: none;
  cursor: pointer;
}

.btn-primary:hover {
  background: var(--accent-hover);
}

.btn-secondary {
  background: var(--surface);
  color: var(--ink);
  text-decoration: none;
  padding: 7px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid var(--border);
  cursor: pointer;
}

.btn-secondary:hover {
  background: #f1f5f9;
}

.footer {
  background: var(--bg);
  border-top: 1px solid var(--border);
  padding: 8px 16px;
  font-size: 11px;
  color: var(--subtle);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}

.empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--subtle);
  font-size: 12px;
}
`;
}

function buildPopupHtml(mode: 'popup' | 'sidepanel'): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>GeoDigest</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body class="${mode}-mode">
    <header class="topbar">
      <div class="brand">
        <img src="icons/icon48.png" alt="GeoDigest" />
        <span>GeoDigest</span>
      </div>
      <div class="header-actions">
        <button id="refresh-btn" class="panel-btn" type="button" title="Fetch latest papers from arXiv">Refresh</button>
        ${
          mode === 'popup'
            ? '<button id="open-sidepanel" class="panel-btn" type="button">Side Panel</button>'
            : ''
        }
      </div>
    </header>
    <div id="sync-bar" class="sync-bar">
      <span id="sync-status">Checking arXiv…</span>
      <label class="auto-toggle" title="Automatically fetch fresh papers from arXiv whenever the extension opens">
        <input id="auto-refresh" type="checkbox" checked />
        <span>Auto-refresh</span>
      </label>
    </div>
    <div id="controls" class="controls">
      <input id="search" class="search-input" type="search" placeholder="Filter by topic, arXiv ID, or impact..." />
      <div id="tabs" class="tabs"></div>
    </div>
    <main id="content" class="scroll-area"></main>
    <footer class="footer">
      <span id="status-count">10 papers</span>
      <span>Live arXiv · FL · Meta · LLM</span>
    </footer>
    <script src="popup.js"></script>
  </body>
</html>
`;
}

function buildPopupJs(): string {
  return `const TABS = ['All', 'Federated Learning', 'Meta-Learning', 'LLMs & Maps', 'Saved'];
const STORAGE_KEYS = ['geodigest_triage', 'geodigest_cached_papers', 'geodigest_last_sync', 'geodigest_auto_refresh'];

const ARXIV_QUERIES = [
  {
    pillar: 'Federated Learning',
    limit: 3,
    query: 'all:"federated learning" AND (all:"traffic prediction" OR all:"road network" OR all:"HD map" OR all:OpenStreetMap OR all:POI OR all:satellite)',
  },
  {
    pillar: 'Meta-Learning',
    limit: 3,
    query: '(all:"HD map" OR all:"vector map" OR all:"map construction" OR all:"road extraction" OR (all:"few-shot" AND all:"map")) AND (all:autonomous OR all:satellite OR all:OpenStreetMap OR all:"building footprint")',
  },
  {
    pillar: 'LLMs & Maps',
    limit: 4,
    query: '(all:"large language model" OR all:"LLM" OR all:"multimodal LLM") AND (all:OpenStreetMap OR all:"HD map" OR all:"route instructions" OR all:"road network" OR all:"navigation" OR all:"street map")',
  },
];

let papers = [];
let triage = {};
let activeTab = 'All';
let query = '';
let selectedPaperId = null;
let autoRefresh = true;
let lastSyncText = 'Bundled snapshot';
let syncError = false;
let isSyncing = false;

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

function loadState() {
  return new Promise((resolve) => {
    if (hasChromeStorage()) {
      chrome.storage.local.get(STORAGE_KEYS, (result) => {
        triage = result.geodigest_triage || {};
        autoRefresh = result.geodigest_auto_refresh !== false;
        resolve({
          cachedPapers: Array.isArray(result.geodigest_cached_papers) ? result.geodigest_cached_papers : null,
          lastSync: result.geodigest_last_sync || null,
        });
      });
    } else {
      try {
        triage = JSON.parse(localStorage.getItem('geodigest_triage') || '{}');
        autoRefresh = localStorage.getItem('geodigest_auto_refresh') !== 'false';
        const cached = JSON.parse(localStorage.getItem('geodigest_cached_papers') || 'null');
        const lastSync = localStorage.getItem('geodigest_last_sync');
        resolve({ cachedPapers: Array.isArray(cached) ? cached : null, lastSync });
      } catch {
        resolve({ cachedPapers: null, lastSync: null });
      }
    }
  });
}

function persistState(patch) {
  if (hasChromeStorage()) {
    chrome.storage.local.set(patch);
  } else {
    Object.keys(patch).forEach((k) => {
      localStorage.setItem(k, typeof patch[k] === 'string' ? patch[k] : JSON.stringify(patch[k]));
    });
  }
}

function saveTriage(paperId, status) {
  triage[paperId] = status;
  persistState({ geodigest_triage: triage });
}

function cleanText(raw) {
  return String(raw || '').replace(/\\s+/g, ' ').trim();
}

function splitSentences(text) {
  return cleanText(text).match(/[^.!?]+[.!?]+/g) || [cleanText(text)];
}

function inferImpactDomain(text) {
  const t = text.toLowerCase();
  if (/hd map|vector map|map construction|map update|openstreetmap|osm|road extraction|building footprint|crowdsourced map|lane|polygon/.test(t)) return 'Map Building';
  if (/route|routing|navigation|traffic|eta|landmark|turn-by-turn|mobility|transit|congestion/.test(t)) return 'Routing & Traffic';
  if (/flood|wildfire|earthquake|disaster|hazard|climate|crop|forest|satellite|earth observation/.test(t)) return 'Climate & Safety';
  return 'Privacy & Equity';
}

function inferHumanBenefit(domain, pillar) {
  if (domain === 'Map Building') {
    return 'Keeps digital road, lane, and building maps fresher and cheaper to maintain—bringing Google/TomTom-grade accuracy to more regions.';
  }
  if (domain === 'Routing & Traffic') {
    return 'Makes turn-by-turn directions clearer, commutes faster, and road navigation more trustworthy for everyday travelers.';
  }
  if (domain === 'Climate & Safety') {
    return 'Strengthens global base-map freshness, environmental monitoring, and safer road resilience.';
  }
  if (pillar === 'Federated Learning') {
    return 'Enables collaborative traffic and mapping improvements without pooling raw user locations or private regional maps.';
  }
  return 'Improves map coverage and accuracy equitably for underrepresented cities and rural roads.';
}

function inferComplexity(text) {
  const t = text.toLowerCase();
  if (/survey|review|benchmark|overview|guideline/.test(t)) return 'Accessible';
  if (/theorem|convergence|bound|optimization|gradient|theoretical|hessian/.test(t)) return 'Deep Technical';
  return 'Applied';
}

function formatMonthYear(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || '').slice(0, 7);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatSyncTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently updated';
  return 'Live arXiv · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function parseArxivFeed(xmlText, pillar) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const entries = Array.from(doc.getElementsByTagName('entry'));
  return entries.map((entry) => {
    const rawId = cleanText(entry.getElementsByTagName('id')[0]?.textContent || '');
    const idMatch = rawId.match(/arxiv\\.org\\/abs\\/([^v\\s]+)(v\\d+)?/i);
    const bareId = idMatch ? idMatch[1] : rawId.split('/').pop() || String(Date.now());
    const url = 'https://arxiv.org/abs/' + bareId;
    const pdfUrl = 'https://arxiv.org/pdf/' + bareId;
    const title = cleanText(entry.getElementsByTagName('title')[0]?.textContent || 'Untitled Paper');
    const summary = cleanText(entry.getElementsByTagName('summary')[0]?.textContent || '');
    const published = cleanText(entry.getElementsByTagName('published')[0]?.textContent || '');
    const authorNodes = Array.from(entry.getElementsByTagName('author'));
    const authorNames = authorNodes
      .map((node) => cleanText(node.getElementsByTagName('name')[0]?.textContent || ''))
      .filter(Boolean);
    const authors =
      authorNames.length > 4
        ? authorNames.slice(0, 4).join(', ') + ' et al.'
        : authorNames.join(', ') || 'See arXiv page';

    const sentences = splitSentences(summary);
    const executiveSummary = sentences.slice(0, 3).join(' ').trim() || summary;
    const oneLineImpact = (sentences[0] || title).slice(0, 140).trim();
    const keyResult =
      sentences.find((s) => /outperform|improv|achiev|gain|reduc|acc|f1|benchmark|percent|%/i.test(s)) ||
      sentences[sentences.length - 1] ||
      'Review the paper abstract and results table on arXiv.';

    const combined = title + ' ' + summary;
    const impactDomain = inferImpactDomain(combined);
    const complexity = inferComplexity(combined);
    const wordCount = summary.split(/\\s+/).length;
    const readingTimeMin = Math.max(8, Math.min(25, Math.round(10 + wordCount / 30)));

    return {
      id: 'arxiv-' + bareId.replace(/[^a-z0-9]/gi, '-'),
      title,
      shortTitle: title.length > 42 ? title.slice(0, 42).trim() + '…' : title,
      authors,
      institution: 'arXiv Preprint',
      publishedDate: formatMonthYear(published),
      publishedSort: published ? published.slice(0, 10) : '2026-01-01',
      arxivId: 'arXiv:' + bareId,
      url,
      pdfUrl,
      pillar,
      impactDomain,
      readingTimeMin,
      complexity,
      oneLineImpact,
      executiveSummary,
      humanBenefit: inferHumanBenefit(impactDomain, pillar),
      methodSummary: sentences.slice(1, 3).join(' ').trim() || 'See methodology section on arXiv.',
      keyResult: keyResult.trim(),
      readIf: 'You follow recent ' + pillar + ' advances applied to ' + impactDomain.toLowerCase() + ' mapping.',
      skipIf: 'You only need production-hardened libraries rather than recent preprint methods.',
      limitation: 'Fresh preprint summary parsed automatically from arXiv metadata; verify benchmarks and code links in the PDF.',
      datasetsOrBenchmarks: 'Verify datasets in arXiv PDF',
    };
  });
}

async function fetchLiveArxivPapers() {
  const results = await Promise.all(
    ARXIV_QUERIES.map(async (cfg) => {
      const apiUrl =
        'https://export.arxiv.org/api/query?search_query=' +
        encodeURIComponent(cfg.query) +
        '&sortBy=submittedDate&sortOrder=descending&max_results=8';
      const resp = await fetch(apiUrl, { cache: 'no-store' });
      if (!resp.ok) throw new Error('arXiv responded with HTTP ' + resp.status);
      const xml = await resp.text();
      return { cfg, entries: parseArxivFeed(xml, cfg.pillar) };
    })
  );

  const seen = new Set();
  const picked = [];
  for (const { cfg, entries } of results) {
    let added = 0;
    for (const item of entries) {
      if (seen.has(item.arxivId)) continue;
      seen.add(item.arxivId);
      picked.push(item);
      added += 1;
      if (added >= cfg.limit) break;
    }
  }

  picked.sort((a, b) => b.publishedSort.localeCompare(a.publishedSort));
  return picked.slice(0, 10).map((p, idx) => Object.assign({}, p, { rank: idx + 1 }));
}

function updateSyncUi() {
  const bar = document.getElementById('sync-bar');
  const statusEl = document.getElementById('sync-status');
  const btn = document.getElementById('refresh-btn');
  const toggle = document.getElementById('auto-refresh');

  if (toggle) toggle.checked = autoRefresh;
  if (btn) {
    btn.disabled = isSyncing;
    btn.textContent = isSyncing ? 'Updating…' : 'Refresh';
  }
  if (bar) {
    bar.className = syncError ? 'sync-bar error' : 'sync-bar';
  }
  if (statusEl) {
    statusEl.textContent = isSyncing ? 'Searching arXiv for newest papers…' : lastSyncText;
  }
}

async function runLiveRefresh() {
  if (isSyncing) return;
  isSyncing = true;
  syncError = false;
  updateSyncUi();

  try {
    const fresh = await fetchLiveArxivPapers();
    if (fresh.length > 0) {
      papers = fresh;
      const nowIso = new Date().toISOString();
      lastSyncText = formatSyncTime(nowIso);
      persistState({
        geodigest_cached_papers: fresh,
        geodigest_last_sync: nowIso,
      });
      if (selectedPaperId && !papers.some((p) => p.id === selectedPaperId)) {
        selectedPaperId = null;
      }
    } else {
      throw new Error('No entries returned from arXiv.');
    }
  } catch (err) {
    syncError = true;
    lastSyncText = 'Offline — showing cached digest';
  } finally {
    isSyncing = false;
    updateSyncUi();
    render();
  }
}

function getFiltered() {
  const q = query.trim().toLowerCase();
  return papers.filter((p) => {
    const st = triage[p.id] || 'unread';
    if (activeTab === 'Saved' && st !== 'saved') return false;
    if (activeTab !== 'All' && activeTab !== 'Saved' && p.pillar !== activeTab) return false;
    if (!q) return true;
    return [p.title, p.authors, p.pillar, p.impactDomain, p.oneLineImpact, p.arxivId]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
}

function renderTabs() {
  const tabsEl = document.getElementById('tabs');
  tabsEl.innerHTML = TABS.map(
    (tab) =>
      '<button type="button" class="tab ' +
      (tab === activeTab ? 'active' : '') +
      '" data-tab="' +
      esc(tab) +
      '">' +
      esc(tab === 'Federated Learning' ? 'Federated' : tab === 'Meta-Learning' ? 'Meta' : tab) +
      '</button>'
  ).join('');
  tabsEl.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-tab');
      selectedPaperId = null;
      render();
    });
  });
}

function renderList(filtered) {
  const content = document.getElementById('content');
  if (filtered.length === 0) {
    content.innerHTML = '<div class="empty">No matching papers in this view.</div>';
    return;
  }
  content.innerHTML = filtered
    .map((p) => {
      const st = triage[p.id] || 'unread';
      const stLabel = st === 'saved' ? ' · Saved' : st === 'read' ? ' · Read' : st === 'skipped' ? ' · Skipped' : '';
      return (
        '<article class="paper-row" data-id="' + esc(p.id) + '">' +
        '<div class="paper-meta">' +
        '<span>' + String(p.rank).padStart(2, '0') + '.</span>' +
        '<span>' + esc(p.pillar) + '</span>' +
        '<span>·</span>' +
        '<span>' + esc(p.publishedDate) + '</span>' +
        '<span>·</span>' +
        '<span>' + esc(p.readingTimeMin) + ' min</span>' +
        (stLabel ? '<span style="color:#2563eb;font-weight:600;">' + stLabel + '</span>' : '') +
        '</div>' +
        '<div class="paper-title">' + esc(p.title) + '</div>' +
        '<div class="paper-impact">' + esc(p.oneLineImpact) + '</div>' +
        '</article>'
      );
    })
    .join('');

  content.querySelectorAll('.paper-row').forEach((row) => {
    row.addEventListener('click', () => {
      selectedPaperId = row.getAttribute('data-id');
      render();
    });
  });
}

function renderDetail(paper) {
  const content = document.getElementById('content');
  const st = triage[paper.id] || 'unread';
  content.innerHTML =
    '<div class="detail">' +
    '<button id="back-btn" type="button" class="back-btn">← Back to Top 10</button>' +
    '<div class="paper-meta">' +
    '<span>' + String(paper.rank).padStart(2, '0') + '.</span>' +
    '<span>' + esc(paper.pillar) + '</span>' +
    '<span>·</span>' +
    '<span>' + esc(paper.arxivId) + '</span>' +
    '<span>·</span>' +
    '<span>' + esc(paper.publishedDate) + '</span>' +
    '</div>' +
    '<h1 class="detail-title">' + esc(paper.title) + '</h1>' +
    '<div class="paper-impact" style="margin-bottom:8px;">' + esc(paper.authors) + '</div>' +
    '<div class="section"><div class="section-label">Executive Summary</div><p class="section-text">' + esc(paper.executiveSummary) + '</p></div>' +
    '<div class="section"><div class="section-label">Human Benefit</div><p class="section-text">' + esc(paper.humanBenefit) + '</p></div>' +
    '<div class="section"><div class="section-label">Key Result</div><p class="section-text">' + esc(paper.keyResult) + '</p></div>' +
    '<div class="decision-box">' +
    '<div><div class="section-label" style="color:#15803d;">Read if</div><p class="section-text">' + esc(paper.readIf) + '</p></div>' +
    '<div><div class="section-label" style="color:#b45309;">Skip if</div><p class="section-text">' + esc(paper.skipIf) + '</p></div>' +
    '</div>' +
    '<div class="section"><div class="section-label">Limitation</div><p class="section-text">' + esc(paper.limitation) + '</p></div>' +
    '<div class="actions">' +
    '<a class="btn-primary" href="' + esc(paper.url) + '" target="_blank" rel="noopener noreferrer">Open on arXiv</a>' +
    '<a class="btn-secondary" href="' + esc(paper.pdfUrl) + '" target="_blank" rel="noopener noreferrer">PDF</a>' +
    '<button id="save-btn" type="button" class="btn-secondary">' + (st === 'saved' ? 'Saved' : 'Save') + '</button>' +
    '<button id="read-btn" type="button" class="btn-secondary">' + (st === 'read' ? 'Marked Read' : 'Mark Read') + '</button>' +
    '</div>' +
    '</div>';

  document.getElementById('back-btn').addEventListener('click', () => {
    selectedPaperId = null;
    render();
  });
  document.getElementById('save-btn').addEventListener('click', () => {
    saveTriage(paper.id, st === 'saved' ? 'unread' : 'saved');
    render();
  });
  document.getElementById('read-btn').addEventListener('click', () => {
    saveTriage(paper.id, st === 'read' ? 'unread' : 'read');
    render();
  });
}

function render() {
  const controls = document.getElementById('controls');
  const statusEl = document.getElementById('status-count');
  renderTabs();
  const filtered = getFiltered();
  const selected = selectedPaperId ? papers.find((p) => p.id === selectedPaperId) : null;

  if (selected) {
    controls.style.display = 'none';
    renderDetail(selected);
  } else {
    controls.style.display = 'block';
    renderList(filtered);
  }
  const readCount = papers.filter((p) => triage[p.id] === 'read').length;
  const savedCount = papers.filter((p) => triage[p.id] === 'saved').length;
  statusEl.textContent = readCount + ' read · ' + savedCount + ' saved';
}

async function init() {
  const [{ cachedPapers, lastSync }, res] = await Promise.all([
    loadState(),
    fetch('papers.json'),
  ]);
  const bundled = await res.json();
  papers = cachedPapers && cachedPapers.length > 0 ? cachedPapers : bundled;
  lastSyncText = lastSync ? formatSyncTime(lastSync) : 'Bundled snapshot';

  document.getElementById('search').addEventListener('input', (e) => {
    query = e.target.value || '';
    selectedPaperId = null;
    render();
  });

  document.getElementById('refresh-btn').addEventListener('click', () => {
    runLiveRefresh();
  });

  document.getElementById('auto-refresh').addEventListener('change', (e) => {
    autoRefresh = Boolean(e.target.checked);
    persistState({ geodigest_auto_refresh: autoRefresh });
  });

  const sideBtn = document.getElementById('open-sidepanel');
  if (sideBtn) {
    sideBtn.addEventListener('click', async () => {
      if (typeof chrome !== 'undefined' && chrome.sidePanel && chrome.windows) {
        const win = await chrome.windows.getCurrent();
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      }
    });
  }

  updateSyncUi();
  render();

  if (autoRefresh) {
    runLiveRefresh();
  }
}

init();
`;
}

function buildBackgroundJs(): string {
  return `chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
});
`;
}

export async function downloadChromeExtensionZip(
  papers: ResearchPaper[],
  triage: Record<string, TriageStatus>
): Promise<void> {
  const zip = new JSZip();

  const manifest = {
    manifest_version: 3,
    name: 'GeoDigest — Geospatial AI Research Reader',
    version: '1.1.0',
    description:
      'Live Top 10 recent studies in Federated Learning, Meta-Learning, and LLMs for geospatial mapping and human benefit, auto-refreshed from arXiv.',
    permissions: ['storage', 'sidePanel'],
    host_permissions: ['https://export.arxiv.org/*'],
    background: {
      service_worker: 'background.js',
    },
    action: {
      default_title: 'GeoDigest — Geospatial AI Top 10',
      default_popup: 'popup.html',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('background.js', buildBackgroundJs());
  zip.file('popup.css', buildExtensionCss());
  zip.file('popup.html', buildPopupHtml('popup'));
  zip.file('sidepanel.html', buildPopupHtml('sidepanel'));
  zip.file('popup.js', buildPopupJs());
  zip.file('papers.json', JSON.stringify(papers, null, 2));
  zip.file('initial-triage.json', JSON.stringify(triage, null, 2));
  zip.file(
    'README.txt',
    [
      'GeoDigest — Chrome Extension (Manifest V3)',
      '==========================================',
      '',
      'How live fetching works:',
      '- Every time you open GeoDigest, it shows your cached list immediately for zero delay,',
      '  then automatically queries the public arXiv API (export.arxiv.org) for the newest',
      '  Federated Learning, Meta-Learning, and LLM geospatial research papers.',
      '- No API key or running local server is required.',
      '- You can click "Refresh" anytime or uncheck "Auto-refresh" to stay on the cached list.',
      '- If offline, GeoDigest keeps showing your last cached papers automatically.',
      '',
      'How to install in Google Chrome / Arc / Edge / Brave:',
      '1. Unzip this folder somewhere permanent on your computer.',
      '2. Open chrome://extensions in your browser.',
      '3. Toggle on "Developer mode" (top right).',
      '4. Click "Load unpacked" and select the unzipped GeoDigest folder.',
      '5. Pin GeoDigest to your toolbar. Click the icon for the Popup view, or click "Side Panel"',
      '   inside the popup to keep it docked next to arXiv or Google Maps.',
    ].join('\n')
  );

  const iconImg = await loadImage(ICON_URL);
  const [icon16, icon48, icon128] = await Promise.all([
    renderIconBlob(16, iconImg),
    renderIconBlob(48, iconImg),
    renderIconBlob(128, iconImg),
  ]);

  zip.file('icons/icon16.png', icon16);
  zip.file('icons/icon48.png', icon48);
  zip.file('icons/icon128.png', icon128);

  const blob = await zip.generateAsync({ type: 'blob' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'geodigest-chrome-extension-mv3.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
