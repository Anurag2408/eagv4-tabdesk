import type { BrowserTabItem, GroupingRule, InboxItem, SavedSession } from '../types/tabdesk';

export const TABDESK_ICON_URL = '/src/assets/images/tabdesk_extension_icon_1798443139915.jpg';

export const DEFAULT_GROUPING_RULES: GroupingRule[] = [
  {
    id: 'rule-research',
    project: 'Research Papers',
    color: 'blue',
    keywords: ['arxiv.org', 'scholar.google', 'openreview.net', 'semanticscholar', 'paper'],
  },
  {
    id: 'rule-engineering',
    project: 'Engineering & Code',
    color: 'slate',
    keywords: ['github.com', 'stackoverflow.com', 'developer.mozilla', 'npmjs.com', 'localhost'],
  },
  {
    id: 'rule-docs',
    project: 'Docs & Notes',
    color: 'amber',
    keywords: ['docs.google.com', 'notion.so', 'figma.com', 'linear.app', 'confluence'],
  },
  {
    id: 'rule-maps',
    project: 'Maps & Geo',
    color: 'green',
    keywords: ['openstreetmap.org', 'google.com/maps', 'tomtom.com', 'earth.google', 'geojson'],
  },
  {
    id: 'rule-reading',
    project: 'Video & Reading',
    color: 'purple',
    keywords: ['youtube.com', 'medium.com', 'news.ycombinator', 'substack.com'],
  },
];

export const INITIAL_OPEN_TABS: BrowserTabItem[] = [
  {
    id: 'tab-1',
    title: 'Structured Maps for Landmark-Based Route Instructions (arXiv:2610.36582)',
    url: 'https://arxiv.org/abs/2610.36582',
    domain: 'arxiv.org',
    groupName: null,
    lastActiveHoursAgo: 0.2,
    estMemoryMb: 118,
    suspended: false,
  },
  {
    id: 'tab-2',
    title: 'MapReason-OSM: Graph-Verifiable Mobility Decisions',
    url: 'https://arxiv.org/abs/2606.22597',
    domain: 'arxiv.org',
    groupName: null,
    lastActiveHoursAgo: 1.5,
    estMemoryMb: 104,
    suspended: false,
  },
  {
    id: 'tab-3',
    title: 'Structured Maps for Landmark-Based Route Instructions — arXiv',
    url: 'https://arxiv.org/abs/2610.36582?utm_source=digest',
    domain: 'arxiv.org',
    groupName: null,
    lastActiveHoursAgo: 28,
    estMemoryMb: 116,
    suspended: false,
  },
  {
    id: 'tab-4',
    title: 'Chrome Extensions Manifest V3 — tabGroups API Reference',
    url: 'https://developer.chrome.com/docs/extensions/reference/api/tabGroups',
    domain: 'developer.chrome.com',
    groupName: null,
    lastActiveHoursAgo: 0.5,
    estMemoryMb: 92,
    suspended: false,
  },
  {
    id: 'tab-5',
    title: 'microsoft/vscode — TypeScript diagnostics PR #21402',
    url: 'https://github.com/microsoft/vscode/pull/21402',
    domain: 'github.com',
    groupName: null,
    lastActiveHoursAgo: 3,
    estMemoryMb: 214,
    suspended: false,
  },
  {
    id: 'tab-6',
    title: 'MapGR: Vectorized HD Map Construction Code Repository',
    url: 'https://github.com/fudan-zvg/MapGR',
    domain: 'github.com',
    groupName: null,
    lastActiveHoursAgo: 31,
    estMemoryMb: 186,
    suspended: false,
  },
  {
    id: 'tab-7',
    title: 'MDN Web Docs — DOMParser API',
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/DOMParser',
    domain: 'developer.mozilla.org',
    groupName: null,
    lastActiveHoursAgo: 52,
    estMemoryMb: 84,
    suspended: false,
  },
  {
    id: 'tab-8',
    title: 'Q1 Product Spec — Extension Launch Checklist (Google Docs)',
    url: 'https://docs.google.com/document/d/launch-spec-2026',
    domain: 'docs.google.com',
    groupName: null,
    lastActiveHoursAgo: 0.8,
    estMemoryMb: 295,
    suspended: false,
  },
  {
    id: 'tab-9',
    title: 'YouTube Demo Script & Voiceover Notes — Notion',
    url: 'https://www.notion.so/demo-script-voiceover',
    domain: 'notion.so',
    groupName: null,
    lastActiveHoursAgo: 4,
    estMemoryMb: 248,
    suspended: false,
  },
  {
    id: 'tab-10',
    title: 'Q1 Product Spec — Extension Launch Checklist (Google Docs)',
    url: 'https://docs.google.com/document/d/launch-spec-2026/',
    domain: 'docs.google.com',
    groupName: null,
    lastActiveHoursAgo: 26,
    estMemoryMb: 288,
    suspended: false,
  },
  {
    id: 'tab-11',
    title: 'Figma — Side Panel Wireframes v2',
    url: 'https://www.figma.com/file/tabdesk-wireframes',
    domain: 'figma.com',
    groupName: null,
    lastActiveHoursAgo: 74,
    estMemoryMb: 412,
    suspended: false,
  },
  {
    id: 'tab-12',
    title: 'OpenStreetMap — Downtown Road Graph Explorer',
    url: 'https://www.openstreetmap.org/#map=14/37.7749/-122.4194',
    domain: 'openstreetmap.org',
    groupName: null,
    lastActiveHoursAgo: 2.2,
    estMemoryMb: 175,
    suspended: false,
  },
  {
    id: 'tab-13',
    title: 'TomTom Developer Portal — Map Display & Routing API',
    url: 'https://developer.tomtom.com/map-display-api/documentation',
    domain: 'developer.tomtom.com',
    groupName: null,
    lastActiveHoursAgo: 38,
    estMemoryMb: 142,
    suspended: false,
  },
  {
    id: 'tab-14',
    title: 'RTMap: Real-Time Recursive HD Mapping (arXiv:2507.00980)',
    url: 'https://arxiv.org/abs/2507.00980',
    domain: 'arxiv.org',
    groupName: null,
    lastActiveHoursAgo: 62,
    estMemoryMb: 112,
    suspended: false,
  },
  {
    id: 'tab-15',
    title: 'OpenStreetMap — Downtown Road Graph Explorer',
    url: 'https://www.openstreetmap.org/#map=14/37.7749/-122.4194',
    domain: 'openstreetmap.org',
    groupName: null,
    lastActiveHoursAgo: 40,
    estMemoryMb: 172,
    suspended: false,
  },
  {
    id: 'tab-16',
    title: 'Hacker News — Show HN: Lightweight Local Tab Managers',
    url: 'https://news.ycombinator.com/item?id=42091844',
    domain: 'news.ycombinator.com',
    groupName: null,
    lastActiveHoursAgo: 18,
    estMemoryMb: 78,
    suspended: false,
  },
  {
    id: 'tab-17',
    title: 'Building Offline-First Chrome Extensions — YouTube',
    url: 'https://www.youtube.com/watch?v=offline-mv3-demo',
    domain: 'youtube.com',
    groupName: null,
    lastActiveHoursAgo: 96,
    estMemoryMb: 340,
    suspended: false,
  },
];

export const INITIAL_SESSIONS: SavedSession[] = [
  {
    id: 'sess-friday-sprint',
    name: 'Friday Mapping Sprint',
    savedAt: 'Dec 26 · 6:15 PM',
    tabs: [
      {
        title: 'SD++: Enhancing Standard Definition Maps using LLMs',
        url: 'https://arxiv.org/abs/2502.02773',
        domain: 'arxiv.org',
        groupName: 'Research Papers',
      },
      {
        title: 'CleanMAP: Confidence-Driven Crowdsourced HD Map Updates',
        url: 'https://arxiv.org/abs/2504.10738',
        domain: 'arxiv.org',
        groupName: 'Research Papers',
      },
      {
        title: 'OpenStreetMap Wiki — Lane Count Tagging',
        url: 'https://wiki.openstreetmap.org/wiki/Key:lanes',
        domain: 'wiki.openstreetmap.org',
        groupName: 'Maps & Geo',
      },
    ],
  },
];

export const INITIAL_INBOX: InboxItem[] = [
  {
    id: 'inbox-1',
    title: 'AutoFed: Personalized Federated Traffic Prediction via Adaptive Prompt',
    url: 'https://arxiv.org/abs/2512.24625',
    domain: 'arxiv.org',
    bucket: 'Tomorrow',
    project: 'Research Papers',
    done: false,
    addedAt: 'Dec 27',
  },
  {
    id: 'inbox-2',
    title: 'Chrome Side Panel API Best Practices',
    url: 'https://developer.chrome.com/docs/extensions/reference/api/sidePanel',
    domain: 'developer.chrome.com',
    bucket: 'Today',
    project: 'Engineering & Code',
    done: true,
    addedAt: 'Dec 26',
  },
  {
    id: 'inbox-3',
    title: 'Vector Tile Spec — Mapbox / OpenMapTiles',
    url: 'https://github.com/mapbox/vector-tile-spec',
    domain: 'github.com',
    bucket: 'Tomorrow',
    project: 'Maps & Geo',
    done: false,
    addedAt: 'Dec 27',
  },
];

export function normalizeUrl(raw: string, stripTracking: boolean): string {
  try {
    const parsed = new URL(raw);
    parsed.hash = '';
    if (stripTracking) {
      const toRemove: string[] = [];
      parsed.searchParams.forEach((_v, k) => {
        if (/^(utm_|fbclid|gclid|ref|source|mc_)/i.test(k)) {
          toRemove.push(k);
        }
      });
      toRemove.forEach((k) => parsed.searchParams.delete(k));
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    parsed.pathname = cleanPath;
    return `${parsed.origin}${parsed.pathname}${parsed.search}`.toLowerCase();
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

export function matchProjectGroup(
  tab: Pick<BrowserTabItem, 'url' | 'title' | 'domain'>,
  rules: GroupingRule[]
): GroupingRule | null {
  const haystack = `${tab.domain} ${tab.url} ${tab.title}`.toLowerCase();
  for (const rule of rules) {
    if (rule.keywords.some((kw) => kw.trim() && haystack.includes(kw.trim().toLowerCase()))) {
      return rule;
    }
  }
  return null;
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}
