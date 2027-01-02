import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FolderKanban,
  Inbox,
  Layers,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import type { TabdeskAiPlan } from '../data/tabdeskAi';
import { TabDeskAiPanel } from './TabDeskAiPanel';
import {
  DEFAULT_GROUPING_RULES,
  INITIAL_INBOX,
  INITIAL_OPEN_TABS,
  INITIAL_SESSIONS,
  TABDESK_ICON_URL,
  extractDomain,
  matchProjectGroup,
  normalizeUrl,
} from '../data/tabdeskSeed';
import type {
  BrowserTabItem,
  GroupingRule,
  InboxItem,
  SavedSession,
  TabGroupColor,
} from '../types/tabdesk';
import { downloadTabdeskExtensionZip } from '../utils/tabdeskZip';

interface TabDeskViewProps {
  onDownloadTrigger?: number;
}

const STORAGE_KEYS = {
  tabs: 'tabdesk_sim_tabs_v1',
  rules: 'tabdesk_sim_rules_v1',
  sessions: 'tabdesk_sim_sessions_v1',
  inbox: 'tabdesk_sim_inbox_v1',
};

const COLOR_DOT_MAP: Record<TabGroupColor, string> = {
  blue: '#2563EB',
  slate: '#475569',
  green: '#15803D',
  amber: '#B45309',
  purple: '#7E22CE',
  cyan: '#0E7490',
};

const TABDESK_FILES = [
  { name: 'manifest.json', desc: 'MV3 config: tabs, tabGroups, storage, sidePanel & proxy host permission' },
  { name: 'background.js', desc: 'Tracks tab activity timestamps locally for 24h+ stale detection' },
  { name: 'popup.html / popup.css', desc: '400px toolbar popup & docked side panel with live AI stream view' },
  { name: 'popup.js', desc: 'Groups, cleaner, selective inbox & SSE streaming AI Triage (validated JSON + retry)' },
  { name: 'sidepanel.html', desc: 'Persistent sidebar view for day-end triage & AI planning' },
  { name: 'RESULTS.md', desc: 'Exported 2-model baseline benchmark table (when run before download)' },
  { name: 'icons/icon16,48,128.png', desc: 'Layered TabDesk browser toolbar icons' },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

type DeskMode = 'groups' | 'cleaner' | 'inbox' | 'ai';

export function TabDeskView({ onDownloadTrigger = 0 }: TabDeskViewProps) {
  const [tabs, setTabs] = useState<BrowserTabItem[]>(() =>
    loadJson(STORAGE_KEYS.tabs, INITIAL_OPEN_TABS)
  );
  const [rules, setRules] = useState<GroupingRule[]>(() =>
    loadJson(STORAGE_KEYS.rules, DEFAULT_GROUPING_RULES)
  );
  const [sessions, setSessions] = useState<SavedSession[]>(() =>
    loadJson(STORAGE_KEYS.sessions, INITIAL_SESSIONS)
  );
  const [inbox, setInbox] = useState<InboxItem[]>(() =>
    loadJson(STORAGE_KEYS.inbox, INITIAL_INBOX)
  );

  const [mode, setMode] = useState<DeskMode>('groups');
  const [popupMode, setPopupMode] = useState<DeskMode>('groups');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [undoTabs, setUndoTabs] = useState<BrowserTabItem[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Grouper controls
  const [newSessionName, setNewSessionName] = useState('');
  const [newRuleProject, setNewRuleProject] = useState('');
  const [newRuleKeyword, setNewRuleKeyword] = useState('');

  // Cleaner controls
  const [stripTracking, setStripTracking] = useState(true);
  const [staleThreshold, setStaleThreshold] = useState<number>(24);

  // Inbox controls
  const [inboxFilter, setInboxFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [selectedInboxTabIds, setSelectedInboxTabIds] = useState<Record<string, boolean>>({});
  const [closeOnSweep, setCloseOnSweep] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');

  // Zip & benchmark state
  const [isPackaging, setIsPackaging] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [benchmarkResultsMd, setBenchmarkResultsMd] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tabs, JSON.stringify(tabs));
      localStorage.setItem(STORAGE_KEYS.rules, JSON.stringify(rules));
      localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions));
      localStorage.setItem(STORAGE_KEYS.inbox, JSON.stringify(inbox));
    } catch {
      // Ignore storage quota errors
    }
  }, [tabs, rules, sessions, inbox]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  // Trigger download from top-bar primary CTA if incremented
  useEffect(() => {
    if (onDownloadTrigger > 0) {
      handleDownloadZip();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDownloadTrigger]);

  // Derived Duplicate & Stale analysis
  const { duplicates, dupKeepIds } = useMemo(() => {
    const seen = new Map<string, BrowserTabItem>();
    const dupList: BrowserTabItem[] = [];
    const keepIds = new Set<string>();
    const sorted = [...tabs].sort((a, b) => a.lastActiveHoursAgo - b.lastActiveHoursAgo);
    for (const tab of sorted) {
      const key = normalizeUrl(tab.url, stripTracking);
      if (seen.has(key)) {
        dupList.push(tab);
      } else {
        seen.set(key, tab);
        keepIds.add(tab.id);
      }
    }
    return { duplicates: dupList, dupKeepIds: keepIds };
  }, [tabs, stripTracking]);

  const staleTabs = useMemo(
    () => tabs.filter((t) => !t.suspended && t.lastActiveHoursAgo >= staleThreshold),
    [tabs, staleThreshold]
  );

  const totalActiveRamMb = useMemo(
    () => tabs.reduce((sum, t) => sum + (t.suspended ? 0 : t.estMemoryMb), 0),
    [tabs]
  );
  const suspendedCount = useMemo(() => tabs.filter((t) => t.suspended).length, [tabs]);
  const dupRamMb = useMemo(
    () => duplicates.reduce((sum, t) => sum + (t.suspended ? 0 : t.estMemoryMb), 0),
    [duplicates]
  );
  const staleRamMb = useMemo(
    () => staleTabs.reduce((sum, t) => sum + t.estMemoryMb, 0),
    [staleTabs]
  );

  // Grouped tabs view
  const groupedEntries = useMemo(() => {
    const map = new Map<string, { color: TabGroupColor; items: BrowserTabItem[] }>();
    for (const t of tabs) {
      const key = t.groupName || 'Ungrouped';
      const rule = rules.find((r) => r.project === key);
      const color: TabGroupColor = rule ? rule.color : 'slate';
      if (!map.has(key)) map.set(key, { color, items: [] });
      map.get(key)!.items.push(t);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === 'Ungrouped') return 1;
      if (b === 'Ungrouped') return -1;
      return a.localeCompare(b);
    });
  }, [tabs, rules]);

  const filteredInbox = useMemo(() => {
    if (inboxFilter === 'pending') return inbox.filter((i) => !i.done);
    if (inboxFilter === 'done') return inbox.filter((i) => i.done);
    return inbox;
  }, [inbox, inboxFilter]);

  const pendingInboxCount = inbox.filter((i) => !i.done).length;
  const doneInboxCount = inbox.length - pendingInboxCount;
  const selectedTabsForInbox = useMemo(
    () => tabs.filter((t) => Boolean(selectedInboxTabIds[t.id])),
    [tabs, selectedInboxTabIds]
  );
  const inboxUrlKeys = useMemo(
    () => new Set(inbox.map((i) => normalizeUrl(i.url, true))),
    [inbox]
  );

  // Actions
  const handleAutoGroup = () => {
    setUndoTabs(tabs);
    const updated = tabs.map((t) => {
      const rule = matchProjectGroup(t, rules);
      return { ...t, groupName: rule ? rule.project : 'General' };
    });
    setTabs(updated);
    const uniqueCount = new Set(updated.map((t) => t.groupName)).size;
    showNotice(`Grouped ${tabs.length} open tabs into ${uniqueCount} project groups.`);
  };

  const handleUngroupAll = () => {
    setUndoTabs(tabs);
    setTabs((prev) => prev.map((t) => ({ ...t, groupName: null })));
    setCollapsedGroups({});
    showNotice('Ungrouped all tabs.');
  };

  const handleSaveSession = (customName?: string, subset?: BrowserTabItem[]) => {
    const source = subset ?? tabs;
    if (source.length === 0) return;
    const label =
      (customName ?? newSessionName).trim() ||
      `Workspace · ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
    const snap: SavedSession = {
      id: `sess-${Date.now()}`,
      name: label,
      savedAt: new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
      tabs: source.map((t) => ({
        title: t.title,
        url: t.url,
        domain: t.domain,
        groupName: t.groupName,
      })),
    };
    setSessions((prev) => [snap, ...prev]);
    if (!customName) setNewSessionName('');
    showNotice(`Saved "${label}" (${source.length} tabs).`);
  };

  const handleRestoreSession = (session: SavedSession) => {
    const restored: BrowserTabItem[] = session.tabs.map((t, i) => ({
      id: `restored-${Date.now()}-${i}`,
      title: t.title,
      url: t.url,
      domain: t.domain,
      groupName: t.groupName,
      lastActiveHoursAgo: 0.1,
      estMemoryMb: 120,
      suspended: false,
    }));
    setTabs((prev) => [...restored, ...prev]);
    showNotice(`Restored ${restored.length} tabs from "${session.name}".`);
  };

  const handleCloseGroup = (groupName: string) => {
    setUndoTabs(tabs);
    const remaining = tabs.filter((t) => (t.groupName || 'Ungrouped') !== groupName);
    const removedCount = tabs.length - remaining.length;
    setTabs(remaining);
    showNotice(`Closed "${groupName}" (${removedCount} tabs).`);
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const project = newRuleProject.trim();
    const keyword = newRuleKeyword.trim().toLowerCase();
    if (!project || !keyword) return;
    setRules((prev) => {
      const existing = prev.find((r) => r.project.toLowerCase() === project.toLowerCase());
      if (existing) {
        return prev.map((r) =>
          r.id === existing.id && !r.keywords.includes(keyword)
            ? { ...r, keywords: [...r.keywords, keyword] }
            : r
        );
      }
      return [
        ...prev,
        {
          id: `rule-${Date.now()}`,
          project,
          color: 'cyan',
          keywords: [keyword],
        },
      ];
    });
    setNewRuleProject('');
    setNewRuleKeyword('');
    showNotice(`Added rule: "${keyword}" → ${project}. Click Auto-Group to apply.`);
  };

  const handleCloseDuplicates = () => {
    if (duplicates.length === 0) return;
    setUndoTabs(tabs);
    setTabs((prev) => prev.filter((t) => dupKeepIds.has(t.id)));
    showNotice(`Closed ${duplicates.length} duplicate tabs (~${dupRamMb} MB estimated freed).`);
  };

  const handleSuspendStale = () => {
    if (staleTabs.length === 0) return;
    setUndoTabs(tabs);
    const staleIds = new Set(staleTabs.map((t) => t.id));
    setTabs((prev) => prev.map((t) => (staleIds.has(t.id) ? { ...t, suspended: true } : t)));
    showNotice(`Suspended ${staleTabs.length} stale tabs (~${staleRamMb} MB estimated freed).`);
  };

  const handleToggleSuspend = (tabId: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, suspended: !t.suspended } : t)));
  };

  const handleCloseTab = (tabId: string) => {
    setUndoTabs(tabs);
    setTabs((prev) => prev.filter((t) => t.id !== tabId));
  };

  const handleUndo = () => {
    if (!undoTabs) return;
    setTabs(undoTabs);
    setUndoTabs(null);
    showNotice('Restored previous tab state.');
  };

  const toggleSelectInboxTab = (tabId: string) => {
    setSelectedInboxTabIds((prev) => ({
      ...prev,
      [tabId]: !prev[tabId],
    }));
  };

  const handleSelectAllInboxTabs = () => {
    const next: Record<string, boolean> = {};
    for (const t of tabs) next[t.id] = true;
    setSelectedInboxTabIds(next);
  };

  const handleClearInboxSelection = () => {
    setSelectedInboxTabIds({});
  };

  const handleSaveSingleToInbox = (tab: BrowserTabItem) => {
    const key = normalizeUrl(tab.url, true);
    if (inboxUrlKeys.has(key)) {
      showNotice(`"${tab.title}" is already in Daily Inbox.`);
      return;
    }
    const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const rule = matchProjectGroup(tab, rules);
    const entry: InboxItem = {
      id: `inb-${Date.now()}-${tab.id}`,
      title: tab.title,
      url: tab.url,
      domain: tab.domain,
      bucket: 'Tomorrow',
      project: rule ? rule.project : tab.groupName || 'General',
      done: false,
      addedAt: stamp,
    };
    setInbox((prev) => [entry, ...prev]);
    showNotice(`Saved "${tab.title}" to Daily Inbox.`);
  };

  const handleSaveSelectedToInbox = () => {
    if (selectedTabsForInbox.length === 0) return;
    const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const existingKeys = new Set(inbox.map((i) => normalizeUrl(i.url, true)));
    const added: InboxItem[] = [];

    for (const t of selectedTabsForInbox) {
      const key = normalizeUrl(t.url, true);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      const rule = matchProjectGroup(t, rules);
      added.push({
        id: `inb-${Date.now()}-${t.id}`,
        title: t.title,
        url: t.url,
        domain: t.domain,
        bucket: 'Tomorrow',
        project: rule ? rule.project : t.groupName || 'General',
        done: false,
        addedAt: stamp,
      });
    }

    if (added.length > 0) {
      setInbox((prev) => [...added, ...prev]);
    }

    const selectedIds = new Set(selectedTabsForInbox.map((t) => t.id));
    setSelectedInboxTabIds({});

    if (closeOnSweep) {
      setUndoTabs(tabs);
      setTabs((prev) => prev.filter((t) => !selectedIds.has(t.id)));
      showNotice(
        `Saved ${added.length} selected tab${added.length === 1 ? '' : 's'} to Daily Inbox & closed ${selectedIds.size}.`
      );
    } else if (added.length === 0) {
      showNotice('Selected tabs are already in your Daily Inbox.');
    } else {
      showNotice(
        `Saved ${added.length} selected tab${added.length === 1 ? '' : 's'} to Daily Inbox.`
      );
    }
  };

  const handleToggleInboxDone = (itemId: string) => {
    setInbox((prev) => prev.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)));
  };

  const handleAddManualInbox = (e: React.FormEvent) => {
    e.preventDefault();
    const url = manualUrl.trim();
    if (!url) return;
    const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const title = manualTitle.trim() || extractDomain(safeUrl);
    const rule = matchProjectGroup({ url: safeUrl, title, domain: extractDomain(safeUrl) }, rules);
    setInbox((prev) => [
      {
        id: `inb-${Date.now()}`,
        title,
        url: safeUrl,
        domain: extractDomain(safeUrl),
        bucket: 'Tomorrow',
        project: rule ? rule.project : 'General',
        done: false,
        addedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      },
      ...prev,
    ]);
    setManualTitle('');
    setManualUrl('');
    showNotice('Added link to Read Tomorrow inbox.');
  };

  const handleCopyMarkdown = async () => {
    const md = inbox
      .map((i) => `- [${i.done ? 'x' : ' '}] [${i.title}](${i.url}) — ${i.project}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(md);
      showNotice('Copied inbox checklist as Markdown.');
    } catch {
      showNotice('Clipboard unavailable in this browser context.');
    }
  };

  const handleResetDemo = () => {
    setTabs(INITIAL_OPEN_TABS);
    setRules(DEFAULT_GROUPING_RULES);
    setSessions(INITIAL_SESSIONS);
    setInbox(INITIAL_INBOX);
    setCollapsedGroups({});
    setSelectedInboxTabIds({});
    setUndoTabs(null);
    showNotice('Reset demo workspace back to 17 sample browser tabs.');
  };

  const handleApplyAiPlan = (plan: TabdeskAiPlan) => {
    setUndoTabs(tabs);
    const groupByTab = new Map<string, string>();
    for (const grp of plan.groups) {
      for (const id of grp.tabIds) {
        groupByTab.set(id, grp.name);
      }
    }
    const closeSet = new Set(plan.closeCandidateIds);
    const suspendSet = new Set(plan.suspendCandidateIds);
    const readSet = new Set(plan.readTomorrowIds);

    const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const existingKeys = new Set(inbox.map((i) => normalizeUrl(i.url, true)));
    const addedInbox: InboxItem[] = [];
    for (const t of tabs) {
      if (!readSet.has(t.id)) continue;
      const key = normalizeUrl(t.url, true);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      addedInbox.push({
        id: `inb-ai-${Date.now()}-${t.id}`,
        title: t.title,
        url: t.url,
        domain: t.domain,
        bucket: 'Tomorrow',
        project: groupByTab.get(t.id) ?? t.groupName ?? 'General',
        done: false,
        addedAt: stamp,
      });
    }
    if (addedInbox.length > 0) {
      setInbox((prev) => [...addedInbox, ...prev]);
    }

    setTabs((prev) =>
      prev
        .filter((t) => !closeSet.has(t.id))
        .map((t) => ({
          ...t,
          groupName: groupByTab.get(t.id) ?? t.groupName,
          suspended: suspendSet.has(t.id) ? true : t.suspended,
        }))
    );

    showNotice(
      `Applied AI plan: ${plan.groups.length} groups, ${closeSet.size} closed, ${suspendSet.size} suspended, ${addedInbox.length} saved to Daily Inbox.`
    );
  };

  const handleDownloadZip = async () => {
    setIsPackaging(true);
    try {
      await downloadTabdeskExtensionZip(
        rules,
        sessions,
        inbox,
        window.location.origin,
        benchmarkResultsMd
      );
      showNotice('Downloaded tabdesk-chrome-extension-mv3.zip');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not package TabDesk zip.');
    } finally {
      setIsPackaging(false);
    }
  };

  return (
    <div>
      {/* Hero Split */}
      <section className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="max-w-[1200px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="text-xs font-mono text-[#475569] mb-4">
                Chrome Extension · Manifest V3 · 100% Local & Private
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#0F172A] tracking-tight leading-[1.1] text-balance max-w-2xl">
                Tame tab overload locally, one workspace at a time.
              </h1>
              <p className="text-base text-[#334155] leading-relaxed mt-5 max-w-xl">
                Auto-group messy tabs into collapsible project workspaces, safely close duplicates
                and suspend 24h+ stale tabs to reclaim memory, and sweep links into a daily Read
                Tomorrow checklist before closing Chrome.
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-8">
                <a
                  href="#tabdesk-workbench"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Try Live Workbench
                </a>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isPackaging}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPackaging ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Download TabDesk (.zip)
                </button>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Demo Tabs
                </button>
              </div>

              {notice && (
                <div className="mt-5 inline-flex items-center gap-3 text-xs font-mono bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] rounded-lg px-3.5 py-2 max-w-xl">
                  <span>{notice}</span>
                  {undoTabs && (
                    <button
                      type="button"
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 underline font-semibold shrink-0 cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      Undo
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Live Compact Chrome Extension Popup Preview */}
            <div className="lg:col-span-5 flex flex-col">
              <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden flex flex-col h-full max-h-[460px] w-full">
                {/* Browser Address Bar */}
                <div className="bg-[#F1F5F9] border-b border-[#E2E8F0] px-3.5 py-2 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                  </div>
                  <div className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-md px-2.5 py-1 text-[11px] font-mono text-[#64748B] truncate">
                    chrome-extension://tabdesk
                  </div>
                  {!iconFailed ? (
                    <img
                      src={TABDESK_ICON_URL}
                      alt="TabDesk icon"
                      referrerPolicy="no-referrer"
                      onError={() => setIconFailed(true)}
                      className="w-5 h-5 rounded object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      T
                    </div>
                  )}
                </div>

                {/* Popup Header */}
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    {!iconFailed ? (
                      <img
                        src={TABDESK_ICON_URL}
                        alt="TabDesk"
                        referrerPolicy="no-referrer"
                        onError={() => setIconFailed(true)}
                        className="w-5 h-5 rounded object-cover"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center">
                        T
                      </div>
                    )}
                    <span className="font-display text-sm font-semibold text-[#0F172A]">
                      TabDesk
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {tabs.length} open · ~{(totalActiveRamMb / 1000).toFixed(1)} GB
                  </span>
                </div>

                {/* Mini Segmented Switcher */}
                <div className="p-2 bg-[#F1F5F9] border-b border-[#E2E8F0] grid grid-cols-3 gap-1 shrink-0">
                  {(
                    [
                      ['groups', 'Groups'],
                      ['cleaner', 'Cleaner'],
                      ['inbox', 'Inbox'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPopupMode(id)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        popupMode === id
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Popup Body */}
                <div className="flex-1 overflow-y-auto slim-scroll p-3.5 space-y-2.5">
                  {popupMode === 'groups' && (
                    <>
                      <button
                        type="button"
                        onClick={handleAutoGroup}
                        className="w-full py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors cursor-pointer"
                      >
                        Auto-Group Open Tabs ({tabs.length})
                      </button>
                      <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                        {groupedEntries.map(([name, group]) => (
                          <div
                            key={name}
                            className="px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: COLOR_DOT_MAP[group.color] }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-[#0F172A] truncate">{name}</span>
                            </div>
                            <span className="font-mono text-[#64748B] shrink-0 tabular-nums">
                              {group.items.length}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {popupMode === 'cleaner' && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCloseDuplicates}
                          disabled={duplicates.length === 0}
                          className="py-2 px-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white rounded-lg transition-colors cursor-pointer"
                        >
                          Close Dups ({duplicates.length})
                        </button>
                        <button
                          type="button"
                          onClick={handleSuspendStale}
                          disabled={staleTabs.length === 0}
                          className="py-2 px-2 text-xs font-semibold bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-45 text-white rounded-lg transition-colors cursor-pointer"
                        >
                          Suspend ({staleTabs.length})
                        </button>
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B] px-1 tabular-nums">
                        Estimated reclaimable: ~{dupRamMb + staleRamMb} MB
                      </div>
                      <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                        {[...duplicates, ...staleTabs].slice(0, 5).map((t) => (
                          <div key={t.id} className="px-3 py-2 text-xs">
                            <div className="font-medium text-[#0F172A] truncate">{t.title}</div>
                            <div className="font-mono text-[10px] text-[#64748B] tabular-nums">
                              {t.domain} · {Math.round(t.lastActiveHoursAgo)}h idle · ~
                              {t.estMemoryMb} MB
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {popupMode === 'inbox' && (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] px-0.5">
                          <span>Pick tabs ({selectedTabsForInbox.length})</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleSelectAllInboxTabs}
                              className="text-[#2563EB] hover:underline cursor-pointer"
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={handleClearInboxSelection}
                              className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                            >
                              None
                            </button>
                          </div>
                        </div>
                        <div className="max-h-[104px] overflow-y-auto slim-scroll divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                          {tabs.map((t) => (
                            <label
                              key={t.id}
                              className="px-2.5 py-1.5 flex items-center gap-2 text-[11.5px] cursor-pointer hover:bg-[#F8FAFC]"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selectedInboxTabIds[t.id])}
                                onChange={() => toggleSelectInboxTab(t.id)}
                                className="accent-[#2563EB] shrink-0"
                              />
                              <span className="truncate text-[#0F172A]">{t.title}</span>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveSelectedToInbox}
                          disabled={selectedTabsForInbox.length === 0}
                          className="w-full py-1.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white rounded-lg transition-colors cursor-pointer"
                        >
                          Save Selected ({selectedTabsForInbox.length})
                        </button>
                      </div>

                      <div className="pt-1 border-t border-[#E2E8F0] divide-y divide-[#E2E8F0] border-x border-b rounded-lg overflow-hidden">
                        {inbox.slice(0, 4).map((item) => (
                          <label
                            key={item.id}
                            className="px-2.5 py-1.5 flex items-start gap-2 text-[11.5px] cursor-pointer hover:bg-[#F8FAFC]"
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => handleToggleInboxDone(item.id)}
                              className="mt-0.5 accent-[#2563EB] shrink-0"
                            />
                            <span
                              className={`truncate ${
                                item.done ? 'line-through text-[#94A3B8]' : 'text-[#0F172A]'
                              }`}
                            >
                              {item.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono text-[#64748B] shrink-0 tabular-nums">
                  <span>{pendingInboxCount} in inbox</span>
                  <span>Zero cloud sync</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Quiet Tab Ledger */}
          <div className="mt-12 pt-8 border-t border-[#CBD5E1]/80 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            <div>
              <div className="text-xs text-[#64748B] mb-1">Open Tabs</div>
              <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                {tabs.length}{' '}
                <span className="text-xs font-normal text-[#64748B]">
                  {suspendedCount > 0 ? `(${suspendedCount} sleeping)` : 'active'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] mb-1">Duplicate URLs</div>
              <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                {duplicates.length}{' '}
                <span className="text-xs font-normal text-[#64748B]">~{dupRamMb} MB</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] mb-1">Stale ({staleThreshold}h+ idle)</div>
              <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                {staleTabs.length}{' '}
                <span className="text-xs font-normal text-[#64748B]">~{staleRamMb} MB</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] mb-1">Est. Active RAM</div>
              <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                ~{(totalActiveRamMb / 1000).toFixed(2)}{' '}
                <span className="text-xs font-normal text-[#64748B]">GB</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 3-Mode Interactive Workbench */}
      <section id="tabdesk-workbench" className="py-16">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0F172A] tracking-tight text-balance">
                Interactive Workspace Simulator
              </h2>
              <p className="text-sm text-[#475569] mt-1.5">
                Test grouping rules, duplicate/stale cleanup, and the end-of-day inbox on 17
                realistic browser tabs before installing the unpacked extension.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setMode('groups')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'groups'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                Auto Grouper
              </button>
              <button
                type="button"
                onClick={() => setMode('cleaner')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'cleaner'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Cleaner ({duplicates.length + staleTabs.length})
              </button>
              <button
                type="button"
                onClick={() => setMode('inbox')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'inbox'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                Daily Inbox ({pendingInboxCount})
              </button>
              <button
                type="button"
                onClick={() => setMode('ai')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'ai'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                AI Triage
              </button>
            </div>
          </div>

          {/* Mode 1: Auto Tab Grouper & Sessions */}
          {mode === 'groups' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 space-y-4">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoGroup}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Auto-Group by Project
                    </button>
                    <button
                      type="button"
                      onClick={handleUngroupAll}
                      className="px-3 py-2 border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#334155] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ungroup All
                    </button>
                    {undoTabs && (
                      <button
                        type="button"
                        onClick={handleUndo}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        Undo
                      </button>
                    )}
                  </div>
                  <div className="text-xs font-mono text-[#64748B] tabular-nums">
                    {groupedEntries.length} groups · {tabs.length} tabs
                  </div>
                </div>

                {tabs.length === 0 ? (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-[#0F172A]">All tabs are closed.</p>
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Restore 17 demo tabs
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupedEntries.map(([groupName, group]) => {
                      const isCollapsed = Boolean(collapsedGroups[groupName]);
                      const groupRam = group.items.reduce(
                        (s, t) => s + (t.suspended ? 0 : t.estMemoryMb),
                        0
                      );

                      return (
                        <div
                          key={groupName}
                          className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
                        >
                          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedGroups((prev) => ({
                                  ...prev,
                                  [groupName]: !prev[groupName],
                                }))
                              }
                              className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                              )}
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: COLOR_DOT_MAP[group.color] }}
                                aria-hidden="true"
                              />
                              <span className="font-display text-sm font-semibold text-[#0F172A] truncate">
                                {groupName}
                              </span>
                              <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
                                {group.items.length} tabs · ~{groupRam} MB
                              </span>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSaveSession(groupName, group.items)}
                                className="px-2.5 py-1 text-[11px] font-medium border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#334155] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                              >
                                Save Group
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCloseGroup(groupName)}
                                aria-label={`Close ${groupName}`}
                                className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {!isCollapsed && (
                            <div className="divide-y divide-[#E2E8F0]">
                              {group.items.map((tab) => (
                                <div
                                  key={tab.id}
                                  className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className={`text-sm font-medium truncate ${
                                        tab.suspended ? 'text-[#94A3B8]' : 'text-[#0F172A]'
                                      }`}
                                    >
                                      {tab.title}
                                    </div>
                                    <div className="text-xs font-mono text-[#64748B] tabular-nums">
                                      {tab.domain} ·{' '}
                                      {tab.lastActiveHoursAgo < 1
                                        ? `${Math.round(tab.lastActiveHoursAgo * 60)}m ago`
                                        : `${Math.round(tab.lastActiveHoursAgo)}h ago`}{' '}
                                      ·{' '}
                                      {tab.suspended ? 'Sleeping (0 MB)' : `~${tab.estMemoryMb} MB`}
                                    </div>
                                  </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleSaveSingleToInbox(tab)}
                                        title="Save to Daily Inbox"
                                        aria-label="Save to Daily Inbox"
                                        className={`p-1.5 rounded-md hover:bg-[#EFF6FF] cursor-pointer ${
                                          inboxUrlKeys.has(normalizeUrl(tab.url, true))
                                            ? 'text-[#2563EB]'
                                            : 'text-[#64748B] hover:text-[#2563EB]'
                                        }`}
                                      >
                                        <Inbox className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleSuspend(tab.id)}
                                        title={tab.suspended ? 'Wake tab' : 'Suspend tab'}
                                        className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md hover:bg-[#E2E8F0]/60 cursor-pointer"
                                      >
                                        {tab.suspended ? (
                                          <Sun className="w-3.5 h-3.5" />
                                        ) : (
                                          <Moon className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleCloseTab(tab.id)}
                                        title="Close tab"
                                        className="p-1.5 text-[#64748B] hover:text-[#B91C1C] rounded-md hover:bg-[#FEF2F2] cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Rail: Saved Sessions & Custom Rules */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                      Saved Sessions
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Snapshot open tabs and reopen them as a workspace anytime.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSessionName}
                      onChange={(e) => setNewSessionName(e.target.value)}
                      placeholder="Session name..."
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveSession()}
                      disabled={tabs.length === 0}
                      className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Save All
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                    {sessions.length === 0 ? (
                      <div className="py-4 text-xs text-[#64748B]">No saved sessions yet.</div>
                    ) : (
                      sessions.map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#0F172A] truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                              {s.savedAt} · {s.tabs.length} tabs
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRestoreSession(s)}
                              className="px-2.5 py-1 text-[11px] font-medium border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-md text-[#0F172A] cursor-pointer"
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              aria-label="Delete session"
                              onClick={() =>
                                setSessions((prev) => prev.filter((item) => item.id !== s.id))
                              }
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                      Project Grouping Rules
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Custom rules bundle directly into your downloaded Chrome extension.
                    </p>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] text-xs">
                    {rules.map((r) => (
                      <div key={r.id} className="py-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A] flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: COLOR_DOT_MAP[r.color] }}
                              aria-hidden="true"
                            />
                            {r.project}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#64748B] mt-0.5 truncate">
                            {r.keywords.join(', ')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddRule} className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newRuleProject}
                        onChange={(e) => setNewRuleProject(e.target.value)}
                        placeholder="Project name"
                        className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#2563EB]"
                      />
                      <input
                        type="text"
                        value={newRuleKeyword}
                        onChange={(e) => setNewRuleKeyword(e.target.value)}
                        placeholder="Domain / keyword"
                        className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Rule
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* Mode 2: Duplicate & Stale Tab Cleaner */}
          {mode === 'cleaner' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stripTracking}
                      onChange={(e) => setStripTracking(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    Ignore tracking params (<span className="font-mono">utm_*</span>, trailing{' '}
                    <span className="font-mono">/</span>)
                  </label>
                  <div className="inline-flex items-center gap-2 text-[#334155]">
                    <span>Stale threshold:</span>
                    <select
                      value={staleThreshold}
                      onChange={(e) => setStaleThreshold(Number(e.target.value))}
                      className="px-2 py-1 text-xs border border-[#E2E8F0] rounded-md bg-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value={12}>12 hours</option>
                      <option value={24}>24 hours</option>
                      <option value={48}>48 hours</option>
                      <option value={72}>3 days</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCloseDuplicates}
                    disabled={duplicates.length === 0}
                    className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Close Duplicates ({duplicates.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleSuspendStale}
                    disabled={staleTabs.length === 0}
                    className="px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-45 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Suspend All Stale ({staleTabs.length})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Duplicate URLs */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                      Duplicate URLs ({duplicates.length})
                    </h3>
                    <span className="text-xs font-mono text-[#64748B] tabular-nums">
                      ~{dupRamMb} MB reclaimable
                    </span>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {duplicates.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#64748B]">
                        No duplicate URLs open. Your tab bar is clean.
                      </div>
                    ) : (
                      duplicates.map((tab) => (
                        <div
                          key={tab.id}
                          className="px-5 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[#0F172A] truncate">
                              {tab.title}
                            </div>
                            <div className="text-xs font-mono text-[#64748B] truncate tabular-nums">
                              {tab.url} · ~{tab.estMemoryMb} MB
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCloseTab(tab.id)}
                            className="px-2.5 py-1 text-xs font-medium border border-[#E2E8F0] hover:border-[#B91C1C] hover:text-[#B91C1C] rounded-md whitespace-nowrap cursor-pointer"
                          >
                            Close Copy
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Stale Tabs */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                      Stale Tabs — {staleThreshold}h+ idle ({staleTabs.length})
                    </h3>
                    <span className="text-xs font-mono text-[#64748B] tabular-nums">
                      ~{staleRamMb} MB reclaimable
                    </span>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {staleTabs.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#64748B]">
                        No active tabs older than {staleThreshold} hours.
                      </div>
                    ) : (
                      staleTabs.map((tab) => (
                        <div
                          key={tab.id}
                          className="px-5 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[#0F172A] truncate">
                              {tab.title}
                            </div>
                            <div className="text-xs font-mono text-[#64748B] tabular-nums">
                              {tab.domain} · {Math.round(tab.lastActiveHoursAgo)}h idle · ~
                              {tab.estMemoryMb} MB
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleSuspend(tab.id)}
                              className="px-2.5 py-1 text-xs font-medium bg-[#0F172A] hover:bg-[#1E293B] text-white rounded-md whitespace-nowrap cursor-pointer"
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCloseTab(tab.id)}
                              aria-label="Close stale tab"
                              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] rounded-md cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#64748B]">
                Memory figures are estimated per-tab footprints (Chrome extensions do not expose
                exact OS-level process RSS). In Chrome, Suspend uses native{' '}
                <span className="font-mono">chrome.tabs.discard()</span> so your URL stays in the
                tab bar ready to reload with one click.
              </p>
            </div>
          )}

          {/* Mode 3: Daily Tab Inbox ("Read Tomorrow") */}
          {mode === 'inbox' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 space-y-6">
                {/* Selective Open Tab Picker */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                        Select Open Tabs to Save
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Pick only the tabs you want to resume reading after closing Chrome.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={handleSelectAllInboxTabs}
                        disabled={tabs.length === 0}
                        className="font-medium text-[#2563EB] hover:underline disabled:opacity-45 cursor-pointer"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={handleClearInboxSelection}
                        disabled={selectedTabsForInbox.length === 0}
                        className="font-medium text-[#64748B] hover:text-[#0F172A] disabled:opacity-45 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {tabs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B]">
                      All open tabs are closed. Reopen any link from your checklist below.
                    </div>
                  ) : (
                    <>
                      <div className="max-h-[260px] overflow-y-auto slim-scroll divide-y divide-[#E2E8F0]">
                        {tabs.map((tab) => {
                          const alreadySaved = inboxUrlKeys.has(normalizeUrl(tab.url, true));
                          const isChecked = Boolean(selectedInboxTabIds[tab.id]);
                          return (
                            <label
                              key={tab.id}
                              className={`px-5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                isChecked ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectInboxTab(tab.id)}
                                  className="w-4 h-4 accent-[#2563EB] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-[#0F172A] truncate">
                                    {tab.title}
                                  </div>
                                  <div className="text-xs font-mono text-[#64748B] truncate tabular-nums">
                                    {tab.domain} · {tab.groupName || 'Ungrouped'}
                                  </div>
                                </div>
                              </div>
                              {alreadySaved && (
                                <span className="text-[11px] font-mono text-[#2563EB] shrink-0">
                                  In inbox
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>

                      <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={closeOnSweep}
                            onChange={(e) => setCloseOnSweep(e.target.checked)}
                            className="accent-[#2563EB]"
                          />
                          Close selected tabs after saving
                        </label>
                        <button
                          type="button"
                          onClick={handleSaveSelectedToInbox}
                          disabled={selectedTabsForInbox.length === 0}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          Save Selected to Inbox ({selectedTabsForInbox.length})
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Read Tomorrow Checklist */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
                      {(
                        [
                          ['all', `All (${inbox.length})`],
                          ['pending', `To Read (${pendingInboxCount})`],
                          ['done', `Done (${doneInboxCount})`],
                        ] as const
                      ).map(([f, label]) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setInboxFilter(f)}
                          className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer tabular-nums ${
                            inboxFilter === f
                              ? 'bg-white text-[#0F172A] shadow-sm'
                              : 'text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyMarkdown}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] rounded-lg cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Markdown
                      </button>
                      <button
                        type="button"
                        onClick={() => setInbox((prev) => prev.filter((i) => !i.done))}
                        disabled={doneInboxCount === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] disabled:opacity-45 text-xs font-medium text-[#475569] rounded-lg cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Clear Done
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#E2E8F0]">
                    {filteredInbox.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#64748B]">
                        Your Read Tomorrow checklist is clear.
                      </div>
                    ) : (
                      filteredInbox.map((item) => (
                        <div
                          key={item.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              aria-label={item.done ? 'Mark unread' : 'Mark complete'}
                              onClick={() => handleToggleInboxDone(item.id)}
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                                item.done
                                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                  : 'border-[#CBD5E1] bg-white'
                              }`}
                            >
                              {item.done && <Check className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleInboxDone(item.id)}
                              className="min-w-0 text-left cursor-pointer"
                            >
                              <div
                                className={`text-sm font-medium leading-snug truncate transition-colors ${
                                  item.done ? 'line-through text-[#94A3B8]' : 'text-[#0F172A]'
                                }`}
                              >
                                {item.title}
                              </div>
                              <div className="text-xs font-mono text-[#64748B] mt-0.5">
                                {item.project} · {item.domain} · {item.addedAt}
                                {item.done ? ' · Done' : ''}
                              </div>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#E2E8F0] hover:bg-white rounded-md text-[#0F172A]"
                            >
                              Open
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              aria-label="Remove inbox item"
                              onClick={() =>
                                setInbox((prev) => prev.filter((i) => i.id !== item.id))
                              }
                              className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                    How Selective Inbox Works
                  </h3>
                  <ul className="space-y-2.5 text-xs text-[#475569] leading-relaxed">
                    <li>
                      <strong className="text-[#0F172A]">1. Pick only what matters:</strong> Check
                      specific open tabs above—or click the inbox icon on any tab row in Auto
                      Grouper.
                    </li>
                    <li>
                      <strong className="text-[#0F172A]">2. Close Chrome safely:</strong> Your saved
                      links stay stored locally so you can reopen them anytime to resume reading.
                    </li>
                    <li>
                      <strong className="text-[#0F172A]">3. Strike through when done:</strong> Click
                      the checkbox or title to cross off finished reads, then clear or copy as
                      Markdown.
                    </li>
                  </ul>
                </div>

                <form
                  onSubmit={handleAddManualInbox}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
                >
                  <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                    Quick Add Link
                  </h3>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Title or short note"
                    className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Add to Read Tomorrow
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Mode 4: Streaming AI Triage & 2-Model Benchmark */}
          {mode === 'ai' && (
            <TabDeskAiPanel
              tabs={tabs}
              onApplyPlan={handleApplyAiPlan}
              onBenchmarkMarkdownChange={setBenchmarkResultsMd}
            />
          )}
        </div>
      </section>

      {/* Install Guide */}
      <section id="tabdesk-install" className="border-t border-[#E2E8F0] bg-white py-16">
        <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0F172A] tracking-tight text-balance">
              Install TabDesk in Chrome in 60 seconds
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Core grouping, cleanup, and selective Daily Inbox run 100% locally using native
              Chrome APIs. The optional AI Triage tab streams schema-validated JSON from your
              server-side Gemini proxy with automatic single-retry recovery—no API keys are stored
              in the extension.
            </p>
            <ol className="space-y-3 border-y border-[#E2E8F0] py-5 text-xs text-[#334155]">
              <li className="flex gap-3">
                <span className="font-mono font-semibold text-[#2563EB]">01.</span>
                <span>Download and unzip <span className="font-mono">tabdesk-chrome-extension-mv3.zip</span>.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono font-semibold text-[#2563EB]">02.</span>
                <span>Open <span className="font-mono">chrome://extensions</span> and turn on Developer mode.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono font-semibold text-[#2563EB]">03.</span>
                <span>Click Load unpacked, select the folder, and pin TabDesk to your toolbar.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={isPackaging}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold rounded-lg w-full cursor-pointer"
            >
              {isPackaging ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download TabDesk Extension (.zip)
            </button>
          </div>

          <div className="lg:col-span-7">
            <div className="text-xs font-semibold text-[#0F172A] mb-3">
              Included Manifest V3 package files
            </div>
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl bg-[#F8FAFC]/60">
              {TABDESK_FILES.map((file) => (
                <div
                  key={file.name}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <span className="font-mono font-medium text-[#0F172A] shrink-0">{file.name}</span>
                  <span className="text-[#64748B] sm:text-right">{file.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
