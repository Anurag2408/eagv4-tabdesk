import JSZip from 'jszip';
import type { GroupingRule, InboxItem, SavedSession } from '../types/tabdesk';
import { TABDESK_ICON_URL } from '../data/tabdeskSeed';
import { BASELINE_TASKS } from '../data/tabdeskAi';

async function renderIconBlob(size: number, img: HTMLImageElement | null): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas for TabDesk icon.');

  if (img) {
    ctx.drawImage(img, 0, 0, size, size);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(size * 0.34, size * 0.24, size * 0.44, size * 0.32);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(size * 0.22, size * 0.36, size * 0.46, size * 0.36);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Failed to render ${size}px TabDesk icon.`));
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

function buildBackgroundJs(): string {
  return `const LAST_ACTIVE_KEY = 'tabdesk_last_active';

async function recordTabActivity(tabId) {
  if (!tabId || tabId < 0) return;
  try {
    const data = await chrome.storage.local.get([LAST_ACTIVE_KEY]);
    const map = data[LAST_ACTIVE_KEY] || {};
    map[String(tabId)] = Date.now();
    await chrome.storage.local.set({ [LAST_ACTIVE_KEY]: map });
  } catch {}
}

async function seedExistingTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    const data = await chrome.storage.local.get([LAST_ACTIVE_KEY]);
    const map = data[LAST_ACTIVE_KEY] || {};
    const now = Date.now();
    tabs.forEach((t) => {
      if (t.id && !map[String(t.id)]) {
        map[String(t.id)] = t.lastAccessed || now;
      }
    });
    await chrome.storage.local.set({ [LAST_ACTIVE_KEY]: map });
  } catch {}
}

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
  seedExistingTabs();
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  recordTabActivity(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'complete') {
    recordTabActivity(tabId);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    const data = await chrome.storage.local.get([LAST_ACTIVE_KEY]);
    const map = data[LAST_ACTIVE_KEY] || {};
    delete map[String(tabId)];
    await chrome.storage.local.set({ [LAST_ACTIVE_KEY]: map });
  } catch {}
});
`;
}

function buildCss(): string {
  return `* { box-sizing: border-box; margin: 0; padding: 0; }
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
  font-size: 12.5px;
  line-height: 1.45;
}
body.popup-mode {
  width: 400px;
  height: 580px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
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
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}
.brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
.brand img { width: 20px; height: 20px; border-radius: 4px; }
.nav-tabs {
  display: flex;
  background: #f1f5f9;
  padding: 4px;
  gap: 4px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.nav-tab {
  flex: 1;
  border: none;
  background: transparent;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}
.nav-tab.active {
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.scroll-area { flex: 1; overflow-y: auto; padding: 12px 14px 20px; }
.summary-strip {
  display: flex;
  justify-content: space-between;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--subtle);
  padding-bottom: 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--border);
}
.action-row { display: flex; gap: 6px; margin-bottom: 12px; flex-wrap: wrap; }
.btn {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink);
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.btn:hover { background: #f1f5f9; }
.btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn-primary:hover { background: var(--accent-hover); }
.btn-dark { background: var(--ink); border-color: var(--ink); color: #fff; }
.btn-dark:hover { background: #1e293b; }
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 8px;
  overflow: hidden;
}
.card-head {
  padding: 8px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border);
  background: #f8fafc;
  font-size: 12px;
  font-weight: 600;
}
.row {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.row:last-child { border-bottom: none; }
.row-title { font-size: 12px; font-weight: 500; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; color: var(--subtle); }
.row-main { min-width: 0; flex: 1; }
.empty { padding: 24px 12px; text-align: center; color: var(--subtle); font-size: 12px; }
.input {
  flex: 1;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  background: var(--surface);
}
.footer {
  background: var(--surface);
  border-top: 1px solid var(--border);
  padding: 7px 14px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  color: var(--subtle);
  display: flex;
  justify-content: space-between;
  flex-shrink: 0;
}
.check { width: 14px; height: 14px; accent-color: var(--accent); cursor: pointer; }
.done { text-decoration: line-through; color: #94a3b8; }
.toast {
  margin-bottom: 10px;
  padding: 7px 10px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  font-size: 11px;
  color: #1e40af;
}
.picker-list { max-height: 150px; overflow-y: auto; }
.picker-row {
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.picker-row:last-child { border-bottom: none; }
.picker-row:hover { background: #f8fafc; }
.picker-foot {
  padding: 7px 10px;
  background: #f8fafc;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.opt-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--muted);
  cursor: pointer;
}
.link-btn {
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}
.link-btn:hover { text-decoration: underline; }
.link-btn.muted { color: var(--subtle); }
.filter-row { display: flex; gap: 4px; margin-bottom: 8px; align-items: center; justify-content: space-between; }
.filter-group { display: flex; gap: 4px; }
.filter-pill {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.filter-pill.active { background: var(--ink); border-color: var(--ink); color: #fff; }
.btn-xs { padding: 3px 6px; font-size: 10.5px; }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.toggle-title { cursor: pointer; }
.saved-tag { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; color: var(--accent); flex-shrink: 0; }
.stream-box {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  line-height: 1.45;
  background: #f8fafc;
  color: var(--ink);
  padding: 9px 10px;
  max-height: 170px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.warn-box {
  padding: 7px 10px;
  background: #fffbeb;
  border-bottom: 1px solid #fde68a;
  font-size: 11px;
  color: #92400e;
}
.ok-box {
  padding: 7px 10px;
  background: #f0fdf4;
  border-bottom: 1px solid #bbf7d0;
  font-size: 11px;
  color: #166534;
}
.err-box {
  padding: 7px 10px;
  background: #fef2f2;
  border-bottom: 1px solid #fecaca;
  font-size: 11px;
  color: #991b1b;
}
.select-sm {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 11.5px;
  background: var(--surface);
  color: var(--ink);
}
`;
}

function buildHtml(mode: 'popup' | 'sidepanel'): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TabDesk</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body class="${mode}-mode">
    <header class="topbar">
      <div class="brand">
        <img src="icons/icon48.png" alt="TabDesk" />
        <span>TabDesk</span>
      </div>
      ${
        mode === 'popup'
          ? '<button id="sidepanel-btn" class="btn" type="button">Side Panel</button>'
          : '<span style="font-size:11px;color:#64748b;">Workspace</span>'
      }
    </header>
    <nav class="nav-tabs">
      <button class="nav-tab active" data-view="groups" type="button">Groups</button>
      <button class="nav-tab" data-view="cleaner" type="button">Cleaner</button>
      <button class="nav-tab" data-view="inbox" type="button">Inbox</button>
      <button class="nav-tab" data-view="ai" type="button">AI Triage</button>
    </nav>
    <main id="main" class="scroll-area"></main>
    <footer class="footer">
      <span id="foot-tabs">0 tabs</span>
      <span>Local · AI via proxy</span>
    </footer>
    <script src="popup.js"></script>
  </body>
</html>
`;
}

function buildPopupJs(
  defaultRules: GroupingRule[],
  initialSessions: SavedSession[],
  initialInbox: InboxItem[],
  apiBaseUrl: string
): string {
  return `const DEFAULT_RULES = ${JSON.stringify(defaultRules)};
const INITIAL_SESSIONS = ${JSON.stringify(initialSessions)};
const INITIAL_INBOX = ${JSON.stringify(initialInbox)};
const BASELINE_TASKS = ${JSON.stringify(BASELINE_TASKS)};
const DEFAULT_API_BASE = ${JSON.stringify(apiBaseUrl)};
const LAST_ACTIVE_KEY = 'tabdesk_last_active';
const SESSIONS_KEY = 'tabdesk_sessions';
const INBOX_KEY = 'tabdesk_inbox';
const RULES_KEY = 'tabdesk_rules';

const CHROME_COLORS = {
  blue: 'blue',
  slate: 'grey',
  green: 'green',
  amber: 'yellow',
  purple: 'purple',
  cyan: 'cyan',
};

let activeView = 'groups';
let tabs = [];
let lastActiveMap = {};
let sessions = [];
let inbox = [];
let rules = [];
let toastMessage = '';
let staleHours = 24;
let selectedInboxIds = new Set();
let closeSelectedAfterSave = false;
let inboxFilter = 'all';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHref(raw) {
  try {
    const u = new URL(raw);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
  } catch {
    return '#';
  }
}

function normUrl(raw) {
  try {
    const u = new URL(raw);
    u.hash = '';
    const drop = [];
    u.searchParams.forEach((_, k) => {
      if (/^(utm_|fbclid|gclid|ref|source|mc_)/i.test(k)) drop.push(k);
    });
    drop.forEach((k) => u.searchParams.delete(k));
    u.pathname = u.pathname.replace(/\\/+$/, '') || '/';
    return (u.origin + u.pathname + u.search).toLowerCase();
  } catch {
    return String(raw || '').trim().toLowerCase();
  }
}

function domainOf(raw) {
  try {
    return new URL(raw).hostname.replace(/^www\\./, '');
  } catch {
    return 'web';
  }
}

function matchRule(tab) {
  const text = (domainOf(tab.url) + ' ' + (tab.url || '') + ' ' + (tab.title || '')).toLowerCase();
  for (const rule of rules) {
    if ((rule.keywords || []).some((kw) => kw && text.includes(kw.toLowerCase()))) {
      return rule;
    }
  }
  return null;
}

function estMb(tab) {
  if (tab.discarded) return 0;
  const d = domainOf(tab.url);
  if (/figma|docs\\.google|notion|youtube/.test(d)) return 260;
  if (/github|maps|openstreetmap/.test(d)) return 180;
  return 110;
}

function hoursIdle(tab) {
  const ts = tab.lastAccessed || lastActiveMap[String(tab.id)] || Date.now();
  return Math.max(0, (Date.now() - ts) / 3600000);
}

function showToast(msg) {
  toastMessage = msg;
  render();
  setTimeout(() => {
    if (toastMessage === msg) {
      toastMessage = '';
      render();
    }
  }, 3200);
}

async function refreshTabs() {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    tabs = await chrome.tabs.query({ currentWindow: true });
    const data = await chrome.storage.local.get([LAST_ACTIVE_KEY, SESSIONS_KEY, INBOX_KEY, RULES_KEY]);
    lastActiveMap = data[LAST_ACTIVE_KEY] || {};
    sessions = Array.isArray(data[SESSIONS_KEY]) ? data[SESSIONS_KEY] : INITIAL_SESSIONS;
    inbox = Array.isArray(data[INBOX_KEY]) ? data[INBOX_KEY] : INITIAL_INBOX;
    rules = Array.isArray(data[RULES_KEY]) ? data[RULES_KEY] : DEFAULT_RULES;
  }
  const foot = document.getElementById('foot-tabs');
  if (foot) {
    const ram = tabs.reduce((sum, t) => sum + estMb(t), 0);
    foot.textContent = tabs.length + ' tabs · ~' + ram + ' MB';
  }
}

async function autoGroupTabs() {
  const buckets = new Map();
  for (const t of tabs) {
    if (!t.id || t.pinned || !/^https?:/i.test(t.url || '')) continue;
    const rule = matchRule(t);
    const label = rule ? rule.project : 'General';
    const color = rule ? (CHROME_COLORS[rule.color] || 'blue') : 'grey';
    if (!buckets.has(label)) buckets.set(label, { color, ids: [] });
    buckets.get(label).ids.push(t.id);
  }
  let count = 0;
  for (const [title, info] of buckets.entries()) {
    if (info.ids.length < 1) continue;
    const groupId = await chrome.tabs.group({ tabIds: info.ids });
    await chrome.tabGroups.update(groupId, { title, color: info.color, collapsed: info.ids.length > 3 });
    count += 1;
  }
  await refreshTabs();
  showToast('Grouped open tabs into ' + count + ' project groups.');
}

async function saveCurrentSession(name) {
  const cleanName = (name || '').trim() || ('Session ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
  const snapshot = {
    id: 'sess-' + Date.now(),
    name: cleanName,
    savedAt: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    tabs: tabs
      .filter((t) => /^https?:/i.test(t.url || ''))
      .map((t) => ({ title: t.title || domainOf(t.url), url: t.url, domain: domainOf(t.url), groupName: null })),
  };
  sessions = [snapshot, ...sessions].slice(0, 20);
  await chrome.storage.local.set({ [SESSIONS_KEY]: sessions });
  showToast('Saved "' + cleanName + '" (' + snapshot.tabs.length + ' tabs).');
}

async function restoreSession(id) {
  const found = sessions.find((s) => s.id === id);
  if (!found) return;
  for (const t of found.tabs) {
    await chrome.tabs.create({ url: t.url, active: false });
  }
  await refreshTabs();
  showToast('Restored ' + found.tabs.length + ' tabs from "' + found.name + '".');
}

function getDuplicates() {
  const seen = new Map();
  const dups = [];
  const sorted = [...tabs].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  for (const t of sorted) {
    if (!/^https?:/i.test(t.url || '')) continue;
    const key = normUrl(t.url);
    if (seen.has(key)) dups.push(t);
    else seen.set(key, t);
  }
  return dups;
}

function getStaleTabs() {
  return tabs.filter((t) => !t.active && !t.pinned && !t.discarded && hoursIdle(t) >= staleHours);
}

async function closeDuplicates() {
  const dups = getDuplicates();
  if (!dups.length) return;
  await chrome.tabs.remove(dups.map((t) => t.id));
  await refreshTabs();
  showToast('Closed ' + dups.length + ' duplicate tabs.');
}

async function suspendStale() {
  const stale = getStaleTabs();
  for (const t of stale) {
    if (t.id) {
      try { await chrome.tabs.discard(t.id); } catch {}
    }
  }
  await refreshTabs();
  showToast('Suspended ' + stale.length + ' stale tabs to free RAM.');
}

async function saveSingleTabToInbox(tabId) {
  const t = tabs.find((x) => x.id === tabId);
  if (!t || !/^https?:/i.test(t.url || '')) return;
  const key = normUrl(t.url);
  if (inbox.some((i) => normUrl(i.url) === key)) {
    showToast('Already saved in Daily Inbox.');
    return;
  }
  const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const rule = matchRule(t);
  inbox = [
    {
      id: 'inb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      title: t.title || domainOf(t.url),
      url: t.url,
      domain: domainOf(t.url),
      bucket: 'Tomorrow',
      project: rule ? rule.project : 'General',
      done: false,
      addedAt: stamp,
    },
    ...inbox,
  ];
  await chrome.storage.local.set({ [INBOX_KEY]: inbox });
  showToast('Saved "' + (t.title || domainOf(t.url)) + '" to Daily Inbox.');
}

async function saveSelectedToInbox() {
  const chosen = tabs.filter(
    (t) => t.id && selectedInboxIds.has(String(t.id)) && /^https?:/i.test(t.url || '')
  );
  if (!chosen.length) return;
  const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const existingKeys = new Set(inbox.map((i) => normUrl(i.url)));
  const added = [];
  for (const t of chosen) {
    const key = normUrl(t.url);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    const rule = matchRule(t);
    added.push({
      id: 'inb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      title: t.title || domainOf(t.url),
      url: t.url,
      domain: domainOf(t.url),
      bucket: 'Tomorrow',
      project: rule ? rule.project : 'General',
      done: false,
      addedAt: stamp,
    });
  }
  if (added.length) {
    inbox = [...added, ...inbox];
    await chrome.storage.local.set({ [INBOX_KEY]: inbox });
  }
  const toClose = chosen.map((t) => t.id).filter(Boolean);
  selectedInboxIds.clear();
  if (closeSelectedAfterSave && toClose.length) {
    await chrome.tabs.remove(toClose);
    await refreshTabs();
    showToast('Saved ' + added.length + ' tab(s) & closed ' + toClose.length + '.');
  } else if (!added.length) {
    showToast('Selected tabs are already in Daily Inbox.');
  } else {
    showToast('Saved ' + added.length + ' selected tab(s) to Daily Inbox.');
  }
}

function renderGroups() {
  const buckets = new Map();
  tabs.forEach((t) => {
    const rule = matchRule(t);
    const key = rule ? rule.project : 'General';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(t);
  });

  const groupCards = Array.from(buckets.entries())
    .map(([name, items]) => (
      '<div class="card">' +
      '<div class="card-head"><span>' + esc(name) + '</span><span class="row-meta">' + items.length + ' tabs</span></div>' +
      items.slice(0, 5).map((t) => (
        '<div class="row">' +
        '<div class="row-main"><div class="row-title">' + esc(t.title || t.url) + '</div><div class="row-meta">' + esc(domainOf(t.url)) + '</div></div>' +
        (/^https?:/i.test(t.url || '') && t.id ? '<button class="btn btn-xs" data-save-inbox="' + esc(t.id) + '" type="button" title="Save to Daily Inbox">+ Inbox</button>' : '') +
        '</div>'
      )).join('') +
      '</div>'
    )).join('');

  const sessionCards = sessions.length
    ? sessions.map((s) => (
        '<div class="row"><div class="row-main"><div class="row-title">' + esc(s.name) + '</div><div class="row-meta">' + esc(s.savedAt) + ' · ' + s.tabs.length + ' tabs</div></div>' +
        '<button class="btn" data-restore="' + esc(s.id) + '" type="button">Restore</button></div>'
      )).join('')
    : '<div class="empty">No saved sessions yet.</div>';

  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    '<div class="action-row">' +
    '<button id="btn-group" class="btn btn-primary" type="button">Auto-Group Tabs</button>' +
    '<input id="session-name" class="input" type="text" placeholder="Session name..." />' +
    '<button id="btn-save-sess" class="btn btn-dark" type="button">Save</button>' +
    '</div>' +
    '<div class="summary-strip"><span>Detected projects: ' + buckets.size + '</span><span>' + tabs.length + ' open tabs</span></div>' +
    groupCards +
    '<div class="card"><div class="card-head"><span>Saved Sessions</span><span class="row-meta">' + sessions.length + '</span></div>' + sessionCards + '</div>'
  );
}

function renderCleaner() {
  const dups = getDuplicates();
  const stale = getStaleTabs();
  const dupMb = dups.reduce((s, t) => s + estMb(t), 0);
  const staleMb = stale.reduce((s, t) => s + estMb(t), 0);

  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    '<div class="summary-strip"><span>Reclaimable: ~' + (dupMb + staleMb) + ' MB</span><span>Threshold: ' + staleHours + 'h</span></div>' +
    '<div class="action-row">' +
    '<button id="btn-close-dups" class="btn btn-primary" type="button"' + (dups.length ? '' : ' disabled') + '>Close Duplicates (' + dups.length + ')</button>' +
    '<button id="btn-suspend-stale" class="btn btn-dark" type="button"' + (stale.length ? '' : ' disabled') + '>Suspend Stale (' + stale.length + ')</button>' +
    '</div>' +
    '<div class="card"><div class="card-head"><span>Duplicate URLs</span><span class="row-meta">~' + dupMb + ' MB</span></div>' +
    (dups.length
      ? dups.map((t) => '<div class="row"><div class="row-main"><div class="row-title">' + esc(t.title || t.url) + '</div><div class="row-meta">' + esc(domainOf(t.url)) + ' · ~' + estMb(t) + ' MB</div></div></div>').join('')
      : '<div class="empty">Zero duplicate tabs detected.</div>') +
    '</div>' +
    '<div class="card"><div class="card-head"><span>Stale Tabs (' + staleHours + 'h+)</span><span class="row-meta">~' + staleMb + ' MB</span></div>' +
    (stale.length
      ? stale.map((t) => '<div class="row"><div class="row-main"><div class="row-title">' + esc(t.title || t.url) + '</div><div class="row-meta">' + Math.round(hoursIdle(t)) + 'h idle · ~' + estMb(t) + ' MB</div></div></div>').join('')
      : '<div class="empty">No stale tabs past ' + staleHours + 'h.</div>') +
    '</div>'
  );
}

function renderInbox() {
  const selectableTabs = tabs.filter((t) => t.id && /^https?:/i.test(t.url || '') && !t.pinned);
  const existingKeys = new Set(inbox.map((i) => normUrl(i.url)));
  const selectedCount = selectableTabs.filter((t) => selectedInboxIds.has(String(t.id))).length;
  const pending = inbox.filter((i) => !i.done).length;
  const doneCount = inbox.length - pending;
  const visible =
    inboxFilter === 'pending'
      ? inbox.filter((i) => !i.done)
      : inboxFilter === 'done'
        ? inbox.filter((i) => i.done)
        : inbox;

  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    '<div class="card">' +
    '<div class="card-head"><span>Select Open Tabs (' + selectedCount + ')</span>' +
    '<span style="display:flex;gap:8px;">' +
    '<button id="btn-sel-all" class="link-btn" type="button">All</button>' +
    '<button id="btn-sel-none" class="link-btn muted" type="button">None</button>' +
    '</span></div>' +
    (selectableTabs.length
      ? '<div class="picker-list">' +
        selectableTabs.map((t) => {
          const isSel = selectedInboxIds.has(String(t.id));
          const inList = existingKeys.has(normUrl(t.url));
          return (
            '<label class="picker-row">' +
            '<input class="check" type="checkbox" data-pick="' + esc(t.id) + '"' + (isSel ? ' checked' : '') + ' />' +
            '<div class="row-main"><div class="row-title">' + esc(t.title || t.url) + '</div><div class="row-meta">' + esc(domainOf(t.url)) + '</div></div>' +
            (inList ? '<span class="saved-tag">Saved</span>' : '') +
            '</label>'
          );
        }).join('') +
        '</div>' +
        '<div class="picker-foot">' +
        '<label class="opt-label"><input id="chk-close-saved" type="checkbox"' + (closeSelectedAfterSave ? ' checked' : '') + ' />Close after saving</label>' +
        '<button id="btn-save-selected" class="btn btn-primary" type="button"' + (selectedCount ? '' : ' disabled') + '>Save Selected (' + selectedCount + ')</button>' +
        '</div>'
      : '<div class="empty">No open web tabs to pick from.</div>') +
    '</div>' +
    '<div class="filter-row">' +
    '<div class="filter-group">' +
    '<button class="filter-pill' + (inboxFilter === 'all' ? ' active' : '') + '" data-filter="all" type="button">All (' + inbox.length + ')</button>' +
    '<button class="filter-pill' + (inboxFilter === 'pending' ? ' active' : '') + '" data-filter="pending" type="button">To Read (' + pending + ')</button>' +
    '<button class="filter-pill' + (inboxFilter === 'done' ? ' active' : '') + '" data-filter="done" type="button">Done (' + doneCount + ')</button>' +
    '</div>' +
    '<button id="btn-export-md" class="btn btn-xs" type="button">Copy MD</button>' +
    '</div>' +
    '<div class="card">' +
    '<div class="card-head"><span>Read Tomorrow</span>' +
    '<button id="btn-clear-done" class="link-btn muted" type="button"' + (doneCount ? '' : ' disabled') + '>Clear Done</button>' +
    '</div>' +
    (visible.length
      ? visible.map((item) => (
          '<div class="row">' +
          '<input class="check" type="checkbox" data-check="' + esc(item.id) + '"' + (item.done ? ' checked' : '') + ' />' +
          '<div class="row-main toggle-title" data-toggle="' + esc(item.id) + '"><div class="row-title ' + (item.done ? 'done' : '') + '">' + esc(item.title) + '</div>' +
          '<div class="row-meta">' + esc(item.project) + ' · ' + esc(item.addedAt) + (item.done ? ' · Done' : '') + '</div></div>' +
          '<a class="btn btn-xs" style="text-decoration:none;" href="' + esc(safeHref(item.url)) + '" target="_blank" rel="noopener noreferrer">Open</a>' +
          '<button class="btn btn-xs" data-del-inbox="' + esc(item.id) + '" type="button" title="Remove">×</button>' +
          '</div>'
        )).join('')
      : '<div class="empty">No items in this view. Select tabs above to save for later.</div>') +
    '</div>'
  );
}

function bindViewEvents() {
  const grpBtn = document.getElementById('btn-group');
  if (grpBtn) grpBtn.addEventListener('click', autoGroupTabs);
  const saveBtn = document.getElementById('btn-save-sess');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const inp = document.getElementById('session-name');
      saveCurrentSession(inp ? inp.value : '');
    });
  }
  document.querySelectorAll('[data-restore]').forEach((el) => {
    el.addEventListener('click', () => restoreSession(el.getAttribute('data-restore')));
  });
  document.querySelectorAll('[data-save-inbox]').forEach((el) => {
    el.addEventListener('click', () => saveSingleTabToInbox(Number(el.getAttribute('data-save-inbox'))));
  });
  const dupBtn = document.getElementById('btn-close-dups');
  if (dupBtn) dupBtn.addEventListener('click', closeDuplicates);
  const susBtn = document.getElementById('btn-suspend-stale');
  if (susBtn) susBtn.addEventListener('click', suspendStale);
  const selAllBtn = document.getElementById('btn-sel-all');
  if (selAllBtn) {
    selAllBtn.addEventListener('click', () => {
      tabs.forEach((t) => {
        if (t.id && /^https?:/i.test(t.url || '') && !t.pinned) selectedInboxIds.add(String(t.id));
      });
      render();
    });
  }
  const selNoneBtn = document.getElementById('btn-sel-none');
  if (selNoneBtn) {
    selNoneBtn.addEventListener('click', () => {
      selectedInboxIds.clear();
      render();
    });
  }
  document.querySelectorAll('[data-pick]').forEach((el) => {
    el.addEventListener('change', () => {
      const id = el.getAttribute('data-pick');
      if (el.checked) selectedInboxIds.add(id);
      else selectedInboxIds.delete(id);
      render();
    });
  });
  const closeChk = document.getElementById('chk-close-saved');
  if (closeChk) {
    closeChk.addEventListener('change', () => {
      closeSelectedAfterSave = closeChk.checked;
    });
  }
  const saveSelBtn = document.getElementById('btn-save-selected');
  if (saveSelBtn) saveSelBtn.addEventListener('click', saveSelectedToInbox);
  document.querySelectorAll('[data-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      inboxFilter = el.getAttribute('data-filter');
      render();
    });
  });
  const clearDoneBtn = document.getElementById('btn-clear-done');
  if (clearDoneBtn) {
    clearDoneBtn.addEventListener('click', async () => {
      inbox = inbox.filter((i) => !i.done);
      await chrome.storage.local.set({ [INBOX_KEY]: inbox });
      render();
    });
  }
  const mdBtn = document.getElementById('btn-export-md');
  if (mdBtn) {
    mdBtn.addEventListener('click', async () => {
      const md = inbox.map((i) => '- [' + (i.done ? 'x' : ' ') + '] [' + i.title + '](' + i.url + ')').join('\\n');
      try { await navigator.clipboard.writeText(md); } catch {}
      showToast('Copied inbox checklist as Markdown.');
    });
  }
  document.querySelectorAll('[data-check]').forEach((el) => {
    el.addEventListener('change', async () => {
      const id = el.getAttribute('data-check');
      inbox = inbox.map((i) => (i.id === id ? Object.assign({}, i, { done: el.checked }) : i));
      await chrome.storage.local.set({ [INBOX_KEY]: inbox });
      render();
    });
  });
  document.querySelectorAll('[data-toggle]').forEach((el) => {
    el.addEventListener('click', async () => {
      const id = el.getAttribute('data-toggle');
      inbox = inbox.map((i) => (i.id === id ? Object.assign({}, i, { done: !i.done }) : i));
      await chrome.storage.local.set({ [INBOX_KEY]: inbox });
      render();
    });
  });
  document.querySelectorAll('[data-del-inbox]').forEach((el) => {
    el.addEventListener('click', async () => {
      const id = el.getAttribute('data-del-inbox');
      inbox = inbox.filter((i) => i.id !== id);
      await chrome.storage.local.set({ [INBOX_KEY]: inbox });
      render();
    });
  });
  const aiSel = document.getElementById('ai-model-sel');
  if (aiSel) aiSel.addEventListener('change', () => { aiModel = aiSel.value; });
  const simChk = document.getElementById('chk-sim-fail');
  if (simChk) simChk.addEventListener('change', () => { aiSimulateBadFirst = simChk.checked; });
  const runAiBtn = document.getElementById('btn-run-ai');
  if (runAiBtn) runAiBtn.addEventListener('click', runAiPlanStream);
  const applyAiBtn = document.getElementById('btn-apply-ai');
  if (applyAiBtn) applyAiBtn.addEventListener('click', applyAiPlan);
  const evalBtn = document.getElementById('btn-run-eval');
  if (evalBtn) evalBtn.addEventListener('click', runPluginBenchmark);
  const copyMdBtn = document.getElementById('btn-copy-eval-md');
  if (copyMdBtn) copyMdBtn.addEventListener('click', copyPluginBenchmarkMd);
}

let aiModel = 'gemini-3.5-flash-lite';
let aiStreaming = false;
let aiStreamText = '';
let aiAttempt = 0;
let aiRetryLogs = [];
let aiError = '';
let aiResult = null;
let aiSimulateBadFirst = false;
let evalRunning = false;
let evalProgress = '';
let evalRows = [];

const EVAL_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];

async function callAiPlanSse(bodyObj, onChunk, onWarn, onAttempt) {
  const endpoint = DEFAULT_API_BASE.replace(/\\/+$/, '') + '/api/tabdesk/ai-plan';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
  });
  if (!res.ok) throw new Error('Proxy returned HTTP ' + res.status);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completion = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\\n\\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.split('\\n').find((l) => l.startsWith('data:'));
      if (!line) continue;
      const ev = JSON.parse(line.slice(5).trim());
      if (ev.type === 'attempt_start') onAttempt && onAttempt(ev.attempt || 1);
      else if (ev.type === 'delta') onChunk && onChunk(String(ev.text || ''));
      else if (ev.type === 'validation_error') onWarn && onWarn(ev);
      else if (ev.type === 'error') throw new Error(ev.message || 'AI streaming failed.');
      else if (ev.type === 'complete') completion = ev;
    }
  }
  if (!completion) throw new Error('Stream ended before completion.');
  return completion;
}

async function runAiPlanStream() {
  const webTabs = tabs.filter((t) => t.id && /^https?:/i.test(t.url || ''));
  if (!webTabs.length || aiStreaming || evalRunning) return;
  aiStreaming = true;
  aiStreamText = '';
  aiAttempt = 1;
  aiRetryLogs = [];
  aiError = '';
  aiResult = null;
  render();

  const payloadTabs = webTabs.slice(0, 30).map((t) => ({
    id: String(t.id),
    title: t.title || domainOf(t.url),
    url: t.url || '',
    domain: domainOf(t.url),
    lastActiveHoursAgo: Number(hoursIdle(t).toFixed(1)),
    estMemoryMb: estMb(t),
    suspended: Boolean(t.discarded),
  }));

  try {
    aiResult = await callAiPlanSse(
      { model: aiModel, tabs: payloadTabs, simulateFailureOnce: aiSimulateBadFirst },
      (chunk) => {
        aiStreamText += chunk;
        const box = document.getElementById('ai-stream-out');
        if (box) { box.textContent = aiStreamText; box.scrollTop = box.scrollHeight; }
      },
      (ev) => {
        aiRetryLogs.push({ attempt: ev.attempt, errors: ev.errors || [], willRetry: Boolean(ev.willRetry) });
        render();
      },
      (att) => {
        aiAttempt = att;
        if (att > 1) aiStreamText += '\\n\\n--- Retry Attempt ' + att + ' ---\\n';
      }
    );
  } catch (err) {
    aiError = err && err.message ? err.message : 'Could not reach AI proxy.';
  } finally {
    aiStreaming = false;
    render();
  }
}

function summarizePluginEval() {
  return EVAL_MODELS.map((m) => {
    const list = evalRows.filter((r) => r.model === m);
    if (!list.length) return { model: m, n: 0, ok: 0, valid: 0, lat: 0, cost: 0 };
    const doneLats = list.map((r) => r.latencyMs).filter((v) => v > 0);
    return {
      model: m,
      n: list.length,
      ok: Math.round((list.filter((r) => r.success).length / list.length) * 100),
      valid: Math.round((list.filter((r) => r.finalValid).length / list.length) * 100),
      lat: doneLats.length ? Math.round(doneLats.reduce((s, v) => s + v, 0) / doneLats.length) : 0,
      cost: list.reduce((s, r) => s + r.estCostUsd, 0),
    };
  });
}

async function runPluginBenchmark() {
  if (evalRunning || aiStreaming) return;
  evalRunning = true;
  evalRows = [];
  const total = EVAL_MODELS.length * BASELINE_TASKS.length;
  let idx = 0;
  render();
  try {
    for (const m of EVAL_MODELS) {
      for (const task of BASELINE_TASKS) {
        idx += 1;
        evalProgress = 'Running ' + idx + '/' + total + ': ' + task.name + ' (' + m + ')';
        render();
        try {
          const r = await callAiPlanSse({ model: m, tabs: task.tabs, goal: task.goal });
          evalRows.push({ model: m, task: task.name, success: Boolean(r.success), finalValid: Boolean(r.finalValid), latencyMs: r.latencyMs || 0, estCostUsd: r.estCostUsd || 0 });
        } catch {
          evalRows.push({ model: m, task: task.name, success: false, finalValid: false, latencyMs: 0, estCostUsd: 0 });
        }
      }
    }
    evalProgress = 'Completed ' + total + ' runs.';
  } finally {
    evalRunning = false;
    render();
  }
}

async function copyPluginBenchmarkMd() {
  const sums = summarizePluginEval().filter((s) => s.n > 0);
  if (!sums.length) return;
  const md = [
    '| Model | Runs | Success | Valid JSON | Avg Latency | Est. Cost |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...sums.map((s) => '| ' + s.model + ' | ' + s.n + ' | ' + s.ok + '% | ' + s.valid + '% | ' + s.lat + ' ms | $' + s.cost.toFixed(5) + ' |'),
  ].join('\\n');
  try { await navigator.clipboard.writeText(md); } catch {}
  showToast('Copied benchmark table as Markdown.');
}

async function applyAiPlan() {
  if (!aiResult || !aiResult.plan) return;
  const plan = aiResult.plan;
  let groupedCount = 0;
  for (const grp of (plan.groups || [])) {
    const ids = (grp.tabIds || []).map((id) => Number(id)).filter((n) => Number.isFinite(n) && tabs.some((t) => t.id === n && !t.pinned));
    if (!ids.length) continue;
    try {
      const gid = await chrome.tabs.group({ tabIds: ids });
      await chrome.tabGroups.update(gid, { title: grp.name, color: CHROME_COLORS[grp.color] || 'blue' });
      groupedCount += 1;
    } catch {}
  }
  const readSet = new Set((plan.readTomorrowIds || []).map(String));
  const existing = new Set(inbox.map((i) => normUrl(i.url)));
  const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const toAdd = [];
  for (const t of tabs) {
    if (!readSet.has(String(t.id))) continue;
    const key = normUrl(t.url);
    if (existing.has(key)) continue;
    existing.add(key);
    const rule = matchRule(t);
    toAdd.push({
      id: 'inb-ai-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      title: t.title || domainOf(t.url),
      url: t.url,
      domain: domainOf(t.url),
      bucket: 'Tomorrow',
      project: rule ? rule.project : 'General',
      done: false,
      addedAt: stamp,
    });
  }
  if (toAdd.length) {
    inbox = [...toAdd, ...inbox];
    await chrome.storage.local.set({ [INBOX_KEY]: inbox });
  }
  for (const idStr of (plan.suspendCandidateIds || [])) {
    const num = Number(idStr);
    if (Number.isFinite(num) && tabs.some((t) => t.id === num && !t.active && !t.pinned)) {
      try { await chrome.tabs.discard(num); } catch {}
    }
  }
  const closeIds = (plan.closeCandidateIds || []).map((id) => Number(id)).filter((n) => Number.isFinite(n) && tabs.some((t) => t.id === n && !t.pinned));
  if (closeIds.length) {
    try { await chrome.tabs.remove(closeIds); } catch {}
  }
  await refreshTabs();
  showToast('Applied AI plan: ' + groupedCount + ' groups, ' + toAdd.length + ' saved to inbox.');
}

function renderAi() {
  const errHtml = aiError ? '<div class="err-box">' + esc(aiError) + '</div>' : '';
  const warnHtml = aiRetryLogs.map((l) => {
    const recovered = Boolean(aiResult && aiResult.finalValid && l.willRetry);
    return (
      '<div class="' + (recovered ? 'ok-box' : 'warn-box') + '"><strong>' +
      (recovered
        ? 'Attempt ' + l.attempt + ' failed — auto-recovered on Attempt ' + aiResult.attempts + ':'
        : 'Attempt ' + l.attempt + ' failed' + (l.willRetry ? ' (retrying once):' : ':')) +
      '</strong> ' + esc((l.errors || []).join(' · ')) + '</div>'
    );
  }).join('');

  const metaHtml = aiResult
    ? '<div class="summary-strip"><span>' + (aiResult.finalValid ? 'Valid JSON' : 'Invalid') + ' · ' + aiResult.attempts + ' attempt(s)</span><span>' + (aiResult.ttftMs || '-') + 'ms / ' + aiResult.latencyMs + 'ms</span></div>'
    : '<div class="summary-strip"><span>Schema-validated JSON</span><span>Auto-retry ×1</span></div>';

  const planHtml = aiResult && aiResult.plan
    ? '<div class="card">' +
      '<div class="card-head"><span>Validated Plan</span><button id="btn-apply-ai" class="btn btn-primary btn-xs" type="button">Apply Plan</button></div>' +
      '<div class="row"><div class="row-main"><div class="row-title" style="white-space:normal;">' + esc(aiResult.plan.summary) + '</div>' +
      '<div class="row-meta">' + (aiResult.plan.groups || []).length + ' groups · ' + (aiResult.plan.readTomorrowIds || []).length + ' inbox · ' + (aiResult.plan.closeCandidateIds || []).length + ' close · ' + (aiResult.plan.suspendCandidateIds || []).length + ' suspend</div></div></div>' +
      '</div>'
    : '';

  const evalSums = summarizePluginEval();
  const evalRowsHtml = evalSums.map((s) => (
    '<div class="row">' +
    '<div class="row-main"><div class="row-title">' + esc(s.model) + '</div>' +
    '<div class="row-meta">' + (s.n ? s.ok + '% ok · ' + s.valid + '% JSON · ' + s.lat + 'ms · $' + s.cost.toFixed(5) : 'Not run yet') + '</div></div>' +
    '</div>'
  )).join('');

  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    '<div class="card" style="padding:10px;display:flex;flex-direction:column;gap:8px;">' +
    '<select id="ai-model-sel" class="select-sm"' + (aiStreaming || evalRunning ? ' disabled' : '') + '>' +
    '<option value="gemini-3.5-flash-lite"' + (aiModel === 'gemini-3.5-flash-lite' ? ' selected' : '') + '>Gemini Flash Lite (gemini-3.5-flash-lite)</option>' +
    '<option value="gemini-4-hydrogen"' + (aiModel === 'gemini-4-hydrogen' ? ' selected' : '') + '>Gemini 4 Hydrogen (gemini-4-hydrogen)</option>' +
    '</select>' +
    '<label class="opt-label"><input id="chk-sim-fail" type="checkbox"' + (aiSimulateBadFirst ? ' checked' : '') + (aiStreaming || evalRunning ? ' disabled' : '') + ' />Test retry loop (bad Attempt 1)</label>' +
    '<button id="btn-run-ai" class="btn btn-primary" type="button"' + (aiStreaming || evalRunning ? ' disabled' : '') + '>' + (aiStreaming ? 'Streaming Attempt ' + aiAttempt + '...' : 'Stream AI Triage Plan') + '</button>' +
    '</div>' +
    metaHtml +
    '<div class="card">' +
    '<div class="card-head"><span>Live Stream</span><span class="row-meta">' + esc(aiModel) + '</span></div>' +
    errHtml + warnHtml +
    '<pre id="ai-stream-out" class="stream-box">' + esc(aiStreamText || 'Click "Stream AI Triage Plan" to stream schema-validated JSON from the server proxy.') + '</pre>' +
    '</div>' +
    planHtml +
    '<div class="card">' +
    '<div class="card-head"><span>2-Model Baseline Eval</span>' +
    '<span style="display:flex;gap:6px;">' +
    (evalRows.length ? '<button id="btn-copy-eval-md" class="btn btn-xs" type="button">Copy MD</button>' : '') +
    '<button id="btn-run-eval" class="btn btn-dark btn-xs" type="button"' + (evalRunning || aiStreaming ? ' disabled' : '') + '>' + (evalRunning ? 'Running...' : 'Run Eval') + '</button>' +
    '</span></div>' +
    (evalProgress ? '<div class="row"><span class="row-meta">' + esc(evalProgress) + '</span></div>' : '') +
    evalRowsHtml +
    '</div>'
  );
}

function render() {
  const main = document.getElementById('main');
  if (!main) return;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === activeView);
  });
  main.innerHTML =
    activeView === 'groups'
      ? renderGroups()
      : activeView === 'cleaner'
        ? renderCleaner()
        : activeView === 'inbox'
          ? renderInbox()
          : renderAi();
  bindViewEvents();
}

async function init() {
  await refreshTabs();
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeView = btn.getAttribute('data-view');
      render();
    });
  });
  const spBtn = document.getElementById('sidepanel-btn');
  if (spBtn) {
    spBtn.addEventListener('click', async () => {
      if (typeof chrome !== 'undefined' && chrome.sidePanel && chrome.windows) {
        const win = await chrome.windows.getCurrent();
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      }
    });
  }
  render();
}

init();
`;
}

export async function downloadTabdeskExtensionZip(
  rules: GroupingRule[],
  sessions: SavedSession[],
  inbox: InboxItem[],
  apiBaseUrl: string = 'http://localhost:3000',
  resultsMarkdown?: string | null
): Promise<void> {
  const zip = new JSZip();
  const normalizedBase = apiBaseUrl.replace(/\/+$/, '');
  const hostPatterns = Array.from(
    new Set([`${normalizedBase}/*`, 'http://localhost:3000/*'])
  );

  const manifest = {
    manifest_version: 3,
    name: 'TabDesk — Tab & Workspace Manager',
    version: '2.0.0',
    description:
      'Auto-group tabs by project, clean duplicate and 24h+ stale tabs, selective Daily Inbox, and streaming AI Triage (JSON schema + automatic retry).',
    permissions: ['tabs', 'tabGroups', 'storage', 'sidePanel'],
    host_permissions: hostPatterns,
    background: {
      service_worker: 'background.js',
    },
    action: {
      default_title: 'TabDesk — Tab & Workspace Manager',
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
  zip.file('popup.css', buildCss());
  zip.file('popup.html', buildHtml('popup'));
  zip.file('sidepanel.html', buildHtml('sidepanel'));
  zip.file('popup.js', buildPopupJs(rules, sessions, inbox, normalizedBase));
  if (resultsMarkdown) {
    zip.file('RESULTS.md', resultsMarkdown);
  }
  zip.file(
    'README.txt',
    [
      'TabDesk — Tab & Workspace Manager (Chrome Extension MV3 v2.0)',
      '=============================================================',
      '',
      'Privacy: Core grouping, cleaner & Daily Inbox run 100% locally. Optional AI Triage',
      `streams schema-validated JSON via server proxy (${normalizedBase}/api/tabdesk/ai-plan).`,
      'No API keys are ever stored inside this extension.',
      '',
      'Features:',
      '1. Auto Tab Grouper: Clusters open tabs into collapsible Chrome tab groups by project/domain.',
      '   Save and restore full workspace sessions with one click.',
      '2. Duplicate & Stale Tab Cleaner: Detects normalized duplicate URLs (ignoring utm_* params)',
      '   and tabs idle 24+ hours with estimated memory footprint. Safely closes duplicates or uses',
      '   native chrome.tabs.discard() to suspend stale tabs without losing URLs.',
      '3. Daily Tab Inbox ("Read Tomorrow"): Selectively pick open tabs to save (with optional',
      '   close-after-saving) so you can close Chrome and resume reading later. Click any checkbox',
      '   or title to strike through finished reads, clear completed items, or export as Markdown.',
      '4. AI Triage (Streaming + JSON Schema Validation + Retry + Eval): Connects to Gemini',
      '   Flash Lite (gemini-3.5-flash-lite) and Gemini 4 Hydrogen (gemini-4-hydrogen), streams',
      '   replies live via SSE, validates JSON against a strict schema, retries once with the',
      '   exact error on failure, runs the 2-model baseline eval, and applies plans to Chrome tabs.',
      '',
      'How to install:',
      '1. Unzip this folder.',
      '2. Open chrome://extensions and turn on Developer mode.',
      '3. Click "Load unpacked" and select the extracted folder.',
      '4. Pin TabDesk to your Chrome toolbar.',
    ].join('\n')
  );

  const iconImg = await loadImage(TABDESK_ICON_URL);
  const [icon16, icon48, icon128] = await Promise.all([
    renderIconBlob(16, iconImg),
    renderIconBlob(48, iconImg),
    renderIconBlob(128, iconImg),
  ]);
  zip.file('icons/icon16.png', icon16);
  zip.file('icons/icon48.png', icon48);
  zip.file('icons/icon128.png', icon128);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tabdesk-chrome-extension-mv3.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
