const DEFAULT_RULES = [{"id":"rule-research","project":"Research Papers","color":"blue","keywords":["arxiv.org","scholar.google","openreview.net","semanticscholar","paper"]},{"id":"rule-engineering","project":"Engineering & Code","color":"slate","keywords":["github.com","stackoverflow.com","developer.mozilla","npmjs.com","localhost"]},{"id":"rule-docs","project":"Docs & Notes","color":"amber","keywords":["docs.google.com","notion.so","figma.com","linear.app","confluence"]},{"id":"rule-maps","project":"Maps & Geo","color":"green","keywords":["openstreetmap.org","google.com/maps","tomtom.com","earth.google","geojson"]},{"id":"rule-reading","project":"Video & Reading","color":"purple","keywords":["youtube.com","medium.com","news.ycombinator","substack.com"]}];
const INITIAL_SESSIONS = [{"id":"sess-friday-sprint","name":"Friday Mapping Sprint","savedAt":"Dec 26 · 6:15 PM","tabs":[{"title":"SD++: Enhancing Standard Definition Maps using LLMs","url":"https://arxiv.org/abs/2502.02773","domain":"arxiv.org","groupName":"Research Papers"},{"title":"CleanMAP: Confidence-Driven Crowdsourced HD Map Updates","url":"https://arxiv.org/abs/2504.10738","domain":"arxiv.org","groupName":"Research Papers"},{"title":"OpenStreetMap Wiki — Lane Count Tagging","url":"https://wiki.openstreetmap.org/wiki/Key:lanes","domain":"wiki.openstreetmap.org","groupName":"Maps & Geo"}]}];
const INITIAL_INBOX = [{"id":"inbox-1","title":"AutoFed: Personalized Federated Traffic Prediction via Adaptive Prompt","url":"https://arxiv.org/abs/2512.24625","domain":"arxiv.org","bucket":"Tomorrow","project":"Research Papers","done":false,"addedAt":"Dec 27"},{"id":"inbox-2","title":"Chrome Side Panel API Best Practices","url":"https://developer.chrome.com/docs/extensions/reference/api/sidePanel","domain":"developer.chrome.com","bucket":"Today","project":"Engineering & Code","done":true,"addedAt":"Dec 26"},{"id":"inbox-3","title":"Vector Tile Spec — Mapbox / OpenMapTiles","url":"https://github.com/mapbox/vector-tile-spec","domain":"github.com","bucket":"Tomorrow","project":"Maps & Geo","done":false,"addedAt":"Dec 27"}];
const SERVER = 'http://127.0.0.1:8765';
const MAX_AI_TABS = 30;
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

async function addToInbox(chosen) {
  const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const existing = new Set(inbox.map((i) => normUrl(i.url)));
  const added = [];
  for (const t of chosen) {
    const key = normUrl(t.url);
    if (existing.has(key)) continue;
    existing.add(key);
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
  return added.length;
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
  bindAiEvents();
}

let aiServer = null; // reply from /status, or null when the server is not running
let aiModel = '';
let aiBusy = false;
let aiAbort = null;
let aiStreamText = '';
let aiAttempt = 0;
let aiNotice = '';
let aiRetryLogs = [];
let aiError = '';
let aiResult = null;
let aiSentUrls = new Map();
let aiKeepOpen = new Set(); // close candidates the user has unticked
let aiConfirming = false;
let aiBreakFirst = false;

async function checkServer() {
  try {
    const res = await fetch(SERVER + '/status');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    aiServer = await res.json();
    if (!aiModel) aiModel = aiServer.models[0].id;
  } catch {
    aiServer = null;
  }
  if (activeView === 'ai') render();
}

// Sends the tabs to the local server and passes on each event as it arrives. Returns the result event.
async function requestTriage(body, signal, onEvent) {
  let res;
  try {
    res = await fetch(SERVER + '/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    aiServer = null;
    throw new Error('The TabDesk server is not running.');
  }
  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    throw new Error(typeof info.detail === 'string' ? info.detail : 'Server returned HTTP ' + res.status);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error('The server stopped before the reply was complete.');
    const lines = (buffer + value).split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const ev = JSON.parse(line);
      if (ev.type === 'error') throw new Error(ev.message);
      if (ev.type === 'result') return ev;
      onEvent(ev);
    }
  }
}

function setStream(text) {
  aiStreamText = text;
  const box = document.getElementById('ai-stream-out');
  if (box) { box.textContent = text; box.scrollTop = box.scrollHeight; }
}

const secs = (ms) => (ms === null ? '-' : (ms / 1000).toFixed(2) + ' s');

function describeError(err) {
  return err && err.name === 'AbortError' ? 'Stopped.' : (err && err.message) || 'AI request failed.';
}

function onTriageEvent(ev) {
  if (ev.type === 'delta') {
    aiNotice = '';
    setStream(aiStreamText + ev.text);
    return;
  }
  if (ev.type === 'attempt') {
    aiAttempt = ev.attempt;
    if (ev.attempt > 1) aiStreamText += '\n\n--- Retry with the errors above ---\n';
  } else if (ev.type === 'invalid') {
    aiRetryLogs.push(ev);
  } else if (ev.type === 'wait') {
    aiNotice = 'Waiting ' + Math.round(ev.seconds) + 's: ' + ev.message;
  }
  render();
}

async function runAiPlanStream() {
  if (aiBusy || !aiServer) return;
  aiBusy = true;
  aiAbort = new AbortController();
  aiStreamText = '';
  aiAttempt = 1;
  aiNotice = '';
  aiRetryLogs = [];
  aiError = '';
  aiResult = null;
  aiConfirming = false;
  aiKeepOpen = new Set();
  render();
  try {
    await refreshTabs();
    const webTabs = tabs.filter((t) => t.id && !t.pinned && /^https?:/i.test(t.url || '')).slice(0, MAX_AI_TABS);
    if (!webTabs.length) throw new Error('No open web tabs to organize.');
    aiSentUrls = new Map(webTabs.map((t) => [String(t.id), t.url]));
    aiResult = await requestTriage({
      model: aiModel,
      breakFirst: aiBreakFirst,
      tabs: webTabs.map((t) => ({
        id: String(t.id),
        title: t.title || domainOf(t.url),
        url: t.url,
        // The active tab is in use now, so it is always the copy to keep.
        lastActiveHoursAgo: t.active ? 0 : Number(hoursIdle(t).toFixed(1)),
        estMemoryMb: estMb(t),
        suspended: Boolean(t.discarded),
      })),
    }, aiAbort.signal, onTriageEvent);
    if (!aiResult.finalValid) aiError = 'Both replies failed validation, so there is no plan to apply.';
  } catch (err) {
    aiError = describeError(err);
  } finally {
    aiBusy = false;
    aiNotice = '';
    render();
  }
}

// A tab may have been closed, moved or navigated since the plan was made.
function planTabs(ids) {
  return ids.map((id) => tabs.find((t) => String(t.id) === id && t.url === aiSentUrls.get(id) && !t.pinned)).filter(Boolean);
}

async function reviewAiPlan() {
  await refreshTabs();
  aiConfirming = true;
  render();
}

async function applyAiPlan() {
  if (!aiResult || !aiResult.plan) return;
  const plan = aiResult.plan;
  // Only close tabs the user was shown and left ticked.
  const approved = new Set([...document.querySelectorAll('[data-close]')].filter((el) => el.checked).map((el) => el.getAttribute('data-close')));
  await refreshTabs();
  let grouped = 0;
  let failed = 0;
  for (const grp of plan.groups) {
    const ids = planTabs(grp.tabIds).map((t) => t.id);
    if (!ids.length) continue;
    try {
      const gid = await chrome.tabs.group({ tabIds: ids });
      await chrome.tabGroups.update(gid, { title: grp.name, color: CHROME_COLORS[grp.color] });
      grouped += 1;
    } catch { failed += 1; }
  }
  const saved = await addToInbox(planTabs(plan.readTomorrowIds));
  for (const t of planTabs(plan.suspendCandidateIds)) {
    if (t.active || t.discarded) continue;
    try { await chrome.tabs.discard(t.id); } catch { failed += 1; }
  }
  let closed = 0;
  for (const t of planTabs(plan.closeCandidateIds)) {
    if (t.active || !approved.has(String(t.id))) continue;
    try { await chrome.tabs.remove(t.id); closed += 1; } catch { failed += 1; }
  }
  aiResult = null;
  aiConfirming = false;
  await refreshTabs();
  showToast('Applied: ' + grouped + ' groups, ' + saved + ' saved to inbox, ' + closed + ' closed' + (failed ? ', ' + failed + ' failed' : '') + '.');
}

function bindAiEvents() {
  const on = (id, type, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(type, fn);
  };
  on('btn-check-server', 'click', checkServer);
  on('ai-model-sel', 'change', (e) => { aiModel = e.target.value; render(); });
  on('chk-sim-fail', 'change', (e) => { aiBreakFirst = e.target.checked; });
  on('btn-run-ai', 'click', runAiPlanStream);
  on('btn-stop-ai', 'click', () => aiAbort.abort());
  on('btn-review-ai', 'click', reviewAiPlan);
  on('btn-cancel-ai', 'click', () => { aiConfirming = false; render(); });
  on('btn-apply-ai', 'click', applyAiPlan);
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('change', () => {
      const id = el.getAttribute('data-close');
      if (el.checked) aiKeepOpen.delete(id);
      else aiKeepOpen.add(id);
    });
  });
}

function renderAiPlan() {
  if (!aiResult || !aiResult.plan) return '';
  const plan = aiResult.plan;
  const titles = (ids) => planTabs(ids).map((t) => esc(t.title || t.url)).join(' · ') || 'none';
  const line = (label, html) => '<div class="row"><div class="row-main"><div class="row-meta">' + label + '</div><div class="wrap">' + html + '</div></div></div>';
  const closing = planTabs(plan.closeCandidateIds).filter((t) => !t.active);
  return (
    '<div class="card"><div class="card-head"><span>Validated Plan</span>' +
    (aiConfirming ? '' : '<button id="btn-review-ai" class="btn btn-primary btn-xs" type="button">Review &amp; Apply</button>') + '</div>' +
    line('Summary', esc(plan.summary)) +
    plan.groups.map((g) => line('Group: ' + esc(g.name), titles(g.tabIds))).join('') +
    line('Save to inbox', titles(plan.readTomorrowIds)) +
    line('Suspend', titles(plan.suspendCandidateIds)) +
    (aiConfirming
      ? '<div class="row"><div class="row-main"><div class="row-meta">' + (closing.length ? 'These tabs will be closed. Untick any to keep.' : 'No tabs will be closed.') + '</div>' +
        closing.map((t) => '<label class="opt-label wrap"><input type="checkbox" data-close="' + esc(t.id) + '"' + (aiKeepOpen.has(String(t.id)) ? '' : ' checked') + ' />' + esc(t.title || t.url) + '</label>').join('') +
        '</div></div><div class="picker-foot"><button id="btn-cancel-ai" class="btn" type="button">Cancel</button><button id="btn-apply-ai" class="btn btn-primary" type="button">Apply Plan</button></div>'
      : line('Close', titles(plan.closeCandidateIds))) +
    '</div>'
  );
}

function renderAi() {
  const off = aiBusy ? ' disabled' : '';
  const setup = (title, text) => '<div class="card"><div class="warn-box"><strong>' + title + '</strong> ' + text + '</div>' +
    '<div class="picker-foot"><code>python -m server</code><button id="btn-check-server" class="btn btn-xs" type="button">Check Again</button></div></div>';
  const serverHtml = !aiServer
    ? setup('The TabDesk server is not running.', 'Start it in a terminal, in the project folder with its virtual environment active:')
    : !aiServer.hasKey
      ? setup('The server has no Gemini API key.', 'Stop it, set GEMINI_API_KEY, then start it again:')
      : '';
  const ready = Boolean(aiServer && aiServer.hasKey);

  const logsHtml = aiRetryLogs.map((l) => {
    const recovered = Boolean(aiResult && aiResult.finalValid);
    const shown = l.errors.slice(0, 6).join(' · ') + (l.errors.length > 6 ? ' · and ' + (l.errors.length - 6) + ' more' : '');
    return '<div class="' + (recovered ? 'ok-box' : 'warn-box') + '"><strong>Reply ' + l.attempt + ' failed validation' +
      (recovered ? ', fixed by the retry:' : l.willRetry ? ', retrying once:' : ':') + '</strong> ' + esc(shown) + '</div>';
  }).join('');

  const metaHtml = aiResult
    ? '<div class="summary-strip"><span>' + (aiResult.finalValid ? 'Valid JSON' : 'Invalid') + ' · ' + aiResult.attempts + (aiResult.attempts > 1 ? ' replies' : ' reply') + '</span><span>First token ' + secs(aiResult.ttftMs) + ' · total ' + secs(aiResult.latencyMs) + ' · $' + aiResult.costUsd.toFixed(5) + '</span></div>'
    : '';

  const share = (n, total) => Math.round((n / total) * 100) + '%';
  const ev = aiServer && aiServer.eval;
  const evalHtml = ev && ev.runs
    ? ev.summary.map((s) => (
        '<div class="row"><div class="row-main"><div class="row-title">' + esc(s.model) + ' · ' + s.runs + ' runs</div><div class="row-meta wrap">' +
        (s.runs
          ? 'Success ' + share(s.success, s.runs) + ' · valid JSON ' + share(s.firstValid, s.runs) + ' first try, ' + share(s.finalValid, s.runs) + ' after retry · ' + secs(s.latencyMs) + ' · $' + s.costPerRun.toFixed(5) + ' per run'
          : 'Not run yet') +
        '</div></div></div>'
      )).join('')
    : '<div class="empty">' + (ev ? 'Not run yet. In a terminal, run:<br /><code>python -m server.evaluate</code>' : 'Start the server to see results.') + '</div>';

  return (
    (toastMessage ? '<div class="toast">' + esc(toastMessage) + '</div>' : '') +
    serverHtml +
    '<div class="card pad">' +
    '<select id="ai-model-sel" class="select-sm" aria-label="Model"' + off + '>' +
    (aiServer ? aiServer.models : []).map((m) => '<option value="' + esc(m.id) + '"' + (aiModel === m.id ? ' selected' : '') + '>' + esc(m.label) + '</option>').join('') +
    '</select>' +
    '<label class="opt-label"><input id="chk-sim-fail" type="checkbox"' + (aiBreakFirst ? ' checked' : '') + off + ' />Test retry loop (cuts the first reply short on purpose)</label>' +
    (aiBusy
      ? '<button id="btn-stop-ai" class="btn btn-dark" type="button">Stop (streaming reply ' + aiAttempt + ')</button>'
      : '<button id="btn-run-ai" class="btn btn-primary" type="button"' + (ready ? '' : ' disabled') + '>Stream AI Triage Plan</button>') +
    '<div class="row-meta wrap">Sends the titles and addresses of up to ' + MAX_AI_TABS + ' open tabs to Google, without query strings.</div>' +
    '</div>' +
    metaHtml +
    '<div class="card"><div class="card-head"><span>Live Stream</span><span class="row-meta">' + esc(aiModel) + '</span></div>' +
    (aiError ? '<div class="err-box">' + esc(aiError) + '</div>' : '') +
    (aiNotice ? '<div class="warn-box">' + esc(aiNotice) + '</div>' : '') +
    logsHtml +
    '<pre id="ai-stream-out" class="stream-box">' + esc(aiStreamText || (aiBusy ? 'Waiting for the first token...' : 'The reply appears here as it arrives.')) + '</pre></div>' +
    renderAiPlan() +
    '<div class="card"><div class="card-head"><span>2-Model Baseline Eval</span><span class="row-meta">' + (ev ? ev.runs + '/' + ev.total + ' runs' : '') + '</span></div>' +
    evalHtml +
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
      if (activeView === 'ai') checkServer();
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
