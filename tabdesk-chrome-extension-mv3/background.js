const LAST_ACTIVE_KEY = 'tabdesk_last_active';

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
