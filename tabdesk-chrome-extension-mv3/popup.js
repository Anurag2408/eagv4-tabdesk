const DEFAULT_RULES = [{"id":"rule-research","project":"Research Papers","color":"blue","keywords":["arxiv.org","scholar.google","openreview.net","semanticscholar","paper"]},{"id":"rule-engineering","project":"Engineering & Code","color":"slate","keywords":["github.com","stackoverflow.com","developer.mozilla","npmjs.com","localhost"]},{"id":"rule-docs","project":"Docs & Notes","color":"amber","keywords":["docs.google.com","notion.so","figma.com","linear.app","confluence"]},{"id":"rule-maps","project":"Maps & Geo","color":"green","keywords":["openstreetmap.org","google.com/maps","tomtom.com","earth.google","geojson"]},{"id":"rule-reading","project":"Video & Reading","color":"purple","keywords":["youtube.com","medium.com","news.ycombinator","substack.com"]}];
const INITIAL_SESSIONS = [{"id":"sess-friday-sprint","name":"Friday Mapping Sprint","savedAt":"Dec 26 · 6:15 PM","tabs":[{"title":"SD++: Enhancing Standard Definition Maps using LLMs","url":"https://arxiv.org/abs/2502.02773","domain":"arxiv.org","groupName":"Research Papers"},{"title":"CleanMAP: Confidence-Driven Crowdsourced HD Map Updates","url":"https://arxiv.org/abs/2504.10738","domain":"arxiv.org","groupName":"Research Papers"},{"title":"OpenStreetMap Wiki — Lane Count Tagging","url":"https://wiki.openstreetmap.org/wiki/Key:lanes","domain":"wiki.openstreetmap.org","groupName":"Maps & Geo"}]}];
const INITIAL_INBOX = [{"id":"inbox-1","title":"AutoFed: Personalized Federated Traffic Prediction via Adaptive Prompt","url":"https://arxiv.org/abs/2512.24625","domain":"arxiv.org","bucket":"Tomorrow","project":"Research Papers","done":false,"addedAt":"Dec 27"},{"id":"inbox-2","title":"Chrome Side Panel API Best Practices","url":"https://developer.chrome.com/docs/extensions/reference/api/sidePanel","domain":"developer.chrome.com","bucket":"Today","project":"Engineering & Code","done":true,"addedAt":"Dec 26"},{"id":"inbox-3","title":"Vector Tile Spec — Mapbox / OpenMapTiles","url":"https://github.com/mapbox/vector-tile-spec","domain":"github.com","bucket":"Tomorrow","project":"Maps & Geo","done":false,"addedAt":"Dec 27"}];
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

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
    u.pathname = u.pathname.replace(/\/+$/, '') || '/';
    return (u.origin + u.pathname + u.search).toLowerCase();
  } catch {
    return String(raw || '').trim().toLowerCase();
  }
}

function domainOf(raw) {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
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
  if (/figma|docs\.google|notion|youtube/.test(d)) return 260;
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

async function sweepToInbox() {
  const movable = tabs.filter((t) => /^https?:/i.test(t.url || '') && !t.pinned);
  if (!movable.length) return;
  const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const next = movable.map((t) => {
    const rule = matchRule(t);
    return {
      id: 'inb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      title: t.title || domainOf(t.url),
      url: t.url,
      domain: domainOf(t.url),
      bucket: 'Tomorrow',
      project: rule ? rule.project : 'General',
      done: false,
      addedAt: stamp,
    };
  });
  inbox = [...next, ...inbox];
  await chrome.storage.local.set({ [INBOX_KEY]: inbox });
  showToast('Added ' + movable.length + ' open tabs to Read Tomorrow inbox.');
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
        '<div class="row"><div class="row-main"><div class="row-title">' + esc(t.title || t.url) + '</div><div class="row-meta">' + esc(domainOf(t.url)) + '</div></div></div>'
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
  const pending = inbox.filter((i) => !i.done).length;
  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    '<div class="action-row">' +
    '<button id="btn-sweep" class="btn btn-primary" type="button">Add Open Tabs to Inbox</button>' +
    '<button id="btn-export-md" class="btn" type="button">Copy Markdown</button>' +
    '</div>' +
    '<div class="summary-strip"><span>' + pending + ' to read</span><span>' + (inbox.length - pending) + ' done</span></div>' +
    '<div class="card">' +
    (inbox.length
      ? inbox.map((item) => (
          '<div class="row">' +
          '<input class="check" type="checkbox" data-check="' + esc(item.id) + '"' + (item.done ? ' checked' : '') + ' />' +
          '<div class="row-main"><div class="row-title ' + (item.done ? 'done' : '') + '">' + esc(item.title) + '</div>' +
          '<div class="row-meta">' + esc(item.project) + ' · ' + esc(item.addedAt) + '</div></div>' +
          '<a class="btn" style="text-decoration:none;padding:4px 7px;" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Open</a>' +
          '</div>'
        )).join('')
      : '<div class="empty">Inbox is clear. Add open tabs at day end.</div>') +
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
  const dupBtn = document.getElementById('btn-close-dups');
  if (dupBtn) dupBtn.addEventListener('click', closeDuplicates);
  const susBtn = document.getElementById('btn-suspend-stale');
  if (susBtn) susBtn.addEventListener('click', suspendStale);
  const sweepBtn = document.getElementById('btn-sweep');
  if (sweepBtn) sweepBtn.addEventListener('click', sweepToInbox);
  const mdBtn = document.getElementById('btn-export-md');
  if (mdBtn) {
    mdBtn.addEventListener('click', async () => {
      const md = inbox.map((i) => '- [' + (i.done ? 'x' : ' ') + '] [' + i.title + '](' + i.url + ')').join('\n');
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
}

function render() {
  const main = document.getElementById('main');
  if (!main) return;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === activeView);
  });
  main.innerHTML = activeView === 'groups' ? renderGroups() : activeView === 'cleaner' ? renderCleaner() : renderInbox();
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
