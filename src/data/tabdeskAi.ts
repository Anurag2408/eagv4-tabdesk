import type { BrowserTabItem, TabGroupColor } from '../types/tabdesk';

export type TabdeskModelId = 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';

export interface ModelOption {
  id: TabdeskModelId;
  label: string;
  shortLabel: string;
  role: string;
  // Reference USD per 1M tokens for transparent cost estimation
  inputCostPer1M: number;
  outputCostPer1M: number;
}

export const TABDESK_MODELS: ModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini Flash Lite (gemini-3.5-flash-lite)',
    shortLabel: 'Flash Lite',
    role: 'Ultra-low latency streaming & lowest cost',
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.4,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (gemini-4-hydrogen)',
    shortLabel: 'Hydrogen',
    role: 'Higher-capacity model for complex tab plans',
    inputCostPer1M: 0.3,
    outputCostPer1M: 2.5,
  },
];

export const VALID_GROUP_COLORS: TabGroupColor[] = [
  'blue',
  'slate',
  'green',
  'amber',
  'purple',
  'cyan',
];

export const TABDESK_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'One concise sentence summarizing the workspace cleanup plan.',
    },
    groups: {
      type: 'array',
      description: 'Project-based tab groups covering the open tabs.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Short group label (2-3 words max).',
          },
          color: {
            type: 'string',
            enum: ['blue', 'slate', 'green', 'amber', 'purple', 'cyan'],
          },
          tabIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exact tab IDs belonging to this group.',
          },
          reason: {
            type: 'string',
            description: 'Brief explanation for grouping these tabs.',
          },
        },
        required: ['name', 'color', 'tabIds', 'reason'],
      },
    },
    readTomorrowIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'Tab IDs worth saving selectively to Daily Inbox (Read Tomorrow).',
    },
    closeCandidateIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'Duplicate or disposable tab IDs safe to close.',
    },
    suspendCandidateIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'Stale non-duplicate tab IDs (idle 24h+) safe to suspend.',
    },
  },
  required: [
    'summary',
    'groups',
    'readTomorrowIds',
    'closeCandidateIds',
    'suspendCandidateIds',
  ],
} as const;

export interface TabdeskPlanGroup {
  name: string;
  color: TabGroupColor;
  tabIds: string[];
  reason: string;
}

export interface TabdeskAiPlan {
  summary: string;
  groups: TabdeskPlanGroup[];
  readTomorrowIds: string[];
  closeCandidateIds: string[];
  suspendCandidateIds: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  plan?: TabdeskAiPlan;
}

export function validateTabdeskPlan(
  raw: unknown,
  allowedTabIds?: Set<string>
): ValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Root value must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;
  const validColorSet = new Set<string>(VALID_GROUP_COLORS);

  if (typeof obj.summary !== 'string' || obj.summary.trim().length < 5) {
    errors.push('Field "summary" must be a non-empty string (at least 5 characters).');
  }

  if (!Array.isArray(obj.groups) || obj.groups.length === 0) {
    errors.push('Field "groups" must be a non-empty array of group objects.');
  } else {
    obj.groups.forEach((g, idx) => {
      if (!g || typeof g !== 'object' || Array.isArray(g)) {
        errors.push(`groups[${idx}] must be an object.`);
        return;
      }
      const grp = g as Record<string, unknown>;
      if (typeof grp.name !== 'string' || !grp.name.trim()) {
        errors.push(`groups[${idx}].name must be a non-empty string.`);
      }
      if (typeof grp.color !== 'string' || !validColorSet.has(grp.color)) {
        errors.push(
          `groups[${idx}].color must be one of: ${VALID_GROUP_COLORS.join(', ')}.`
        );
      }
      if (typeof grp.reason !== 'string' || !grp.reason.trim()) {
        errors.push(`groups[${idx}].reason must be a non-empty string.`);
      }
      if (!Array.isArray(grp.tabIds) || grp.tabIds.length === 0) {
        errors.push(`groups[${idx}].tabIds must be a non-empty array of tab ID strings.`);
      } else {
        grp.tabIds.forEach((id, j) => {
          if (typeof id !== 'string' || !id.trim()) {
            errors.push(`groups[${idx}].tabIds[${j}] must be a string.`);
          } else if (allowedTabIds && !allowedTabIds.has(id)) {
            errors.push(`groups[${idx}].tabIds[${j}] references unknown tab ID "${id}".`);
          }
        });
      }
    });
  }

  const checkIdList = (field: string) => {
    const val = obj[field];
    if (!Array.isArray(val)) {
      errors.push(`Field "${field}" must be an array of tab ID strings.`);
      return;
    }
    val.forEach((id, idx) => {
      if (typeof id !== 'string' || !id.trim()) {
        errors.push(`${field}[${idx}] must be a string.`);
      } else if (allowedTabIds && !allowedTabIds.has(id)) {
        errors.push(`${field}[${idx}] references unknown tab ID "${id}".`);
      }
    });
  };

  checkIdList('readTomorrowIds');
  checkIdList('closeCandidateIds');
  checkIdList('suspendCandidateIds');

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    plan: obj as unknown as TabdeskAiPlan,
  };
}

export interface CompactTabInput {
  id: string;
  title: string;
  url: string;
  domain: string;
  lastActiveHoursAgo: number;
  estMemoryMb: number;
  suspended?: boolean;
}

export function toCompactTabs(tabs: BrowserTabItem[]): CompactTabInput[] {
  return tabs.map((t) => ({
    id: t.id,
    title: t.title,
    url: t.url,
    domain: t.domain,
    lastActiveHoursAgo: t.lastActiveHoursAgo,
    estMemoryMb: t.estMemoryMb,
    suspended: t.suspended,
  }));
}

export interface BaselineTask {
  id: string;
  name: string;
  goal: string;
  tabs: CompactTabInput[];
}

export const BASELINE_TASKS: BaselineTask[] = [
  {
    id: 'task-research-sprint',
    name: 'Research & Maps Sprint',
    goal: 'Group arXiv mapping papers and OpenStreetMap docs, flag duplicates for closing, and select 2 deep papers for Read Tomorrow.',
    tabs: [
      { id: 't1', title: 'FedMap: Federated Vector Map Updates', url: 'https://arxiv.org/abs/2610.36582', domain: 'arxiv.org', lastActiveHoursAgo: 0.5, estMemoryMb: 120 },
      { id: 't2', title: 'FedMap: Federated Vector Map Updates', url: 'https://arxiv.org/abs/2610.36582?utm_source=x', domain: 'arxiv.org', lastActiveHoursAgo: 14, estMemoryMb: 120 },
      { id: 't3', title: 'OpenStreetMap Wiki — Lane Tagging', url: 'https://wiki.openstreetmap.org/wiki/Lanes', domain: 'wiki.openstreetmap.org', lastActiveHoursAgo: 2, estMemoryMb: 110 },
      { id: 't4', title: 'QGIS Vector Tile Styling Guide', url: 'https://docs.qgis.org/latest/en/docs/', domain: 'docs.qgis.org', lastActiveHoursAgo: 31, estMemoryMb: 160 },
      { id: 't5', title: 'LLM Landmark Routing Benchmark', url: 'https://arxiv.org/abs/2504.10738', domain: 'arxiv.org', lastActiveHoursAgo: 6, estMemoryMb: 130 },
    ],
  },
  {
    id: 'task-bugfix-cleanup',
    name: 'Bug-Fix Tab Cleanup',
    goal: 'Cluster GitHub PR and docs tabs together, close exact duplicate issue tab, and suspend stale design tab.',
    tabs: [
      { id: 'b1', title: 'PR #142: Fix SSE reconnect backoff', url: 'https://github.com/acme/web/pull/142', domain: 'github.com', lastActiveHoursAgo: 0.2, estMemoryMb: 190 },
      { id: 'b2', title: 'Issue #139: Timeout on large JSON', url: 'https://github.com/acme/web/issues/139', domain: 'github.com', lastActiveHoursAgo: 1.5, estMemoryMb: 180 },
      { id: 'b3', title: 'Issue #139: Timeout on large JSON', url: 'https://github.com/acme/web/issues/139#top', domain: 'github.com', lastActiveHoursAgo: 19, estMemoryMb: 180 },
      { id: 'b4', title: 'Chrome tabGroups API Reference', url: 'https://developer.chrome.com/docs/extensions/reference/api/tabGroups', domain: 'developer.chrome.com', lastActiveHoursAgo: 4, estMemoryMb: 140 },
      { id: 'b5', title: 'Old Figma Wireframe v1', url: 'https://www.figma.com/file/old-wireframe', domain: 'figma.com', lastActiveHoursAgo: 48, estMemoryMb: 340 },
    ],
  },
  {
    id: 'task-eod-inbox',
    name: 'Selective Day-End Inbox',
    goal: 'Pick only long-form articles worth reading tomorrow, group active work tabs, and mark idle reference tabs to suspend.',
    tabs: [
      { id: 'e1', title: 'Designing Local-First Browser Tools', url: 'https://inkandswitch.com/local-first/', domain: 'inkandswitch.com', lastActiveHoursAgo: 8, estMemoryMb: 110 },
      { id: 'e2', title: 'Evaluating Structured JSON Reliability', url: 'https://blog.example.dev/json-evals', domain: 'blog.example.dev', lastActiveHoursAgo: 5, estMemoryMb: 105 },
      { id: 'e3', title: 'Team Roadmap Q1 — Google Docs', url: 'https://docs.google.com/document/d/roadmap', domain: 'docs.google.com', lastActiveHoursAgo: 0.4, estMemoryMb: 280 },
      { id: 'e4', title: 'Cloudflare Pricing Archive', url: 'https://www.cloudflare.com/plans/', domain: 'cloudflare.com', lastActiveHoursAgo: 62, estMemoryMb: 135 },
    ],
  },
  {
    id: 'task-ram-audit',
    name: 'RAM & Stale Tab Audit',
    goal: 'Prioritize closing duplicate heavy tabs and suspending 24h+ idle tabs while preserving active docs.',
    tabs: [
      { id: 'r1', title: 'Figma Design System Tokens', url: 'https://www.figma.com/file/tokens-v3', domain: 'figma.com', lastActiveHoursAgo: 0.3, estMemoryMb: 360 },
      { id: 'r2', title: 'Figma Design System Tokens', url: 'https://www.figma.com/file/tokens-v3?ref=slack', domain: 'figma.com', lastActiveHoursAgo: 28, estMemoryMb: 360 },
      { id: 'r3', title: 'YouTube: Build Chrome Extensions MV3', url: 'https://www.youtube.com/watch?v=abc123', domain: 'youtube.com', lastActiveHoursAgo: 38, estMemoryMb: 310 },
      { id: 'r4', title: 'Notion Sprint Board', url: 'https://www.notion.so/sprint-board', domain: 'notion.so', lastActiveHoursAgo: 0.8, estMemoryMb: 240 },
      { id: 'r5', title: 'Stripe Webhook Docs', url: 'https://docs.stripe.com/webhooks', domain: 'docs.stripe.com', lastActiveHoursAgo: 55, estMemoryMb: 150 },
    ],
  },
  {
    id: 'task-mixed-reset',
    name: 'Mixed Work & Reading Reset',
    goal: 'Separate engineering, research, and personal travel/shopping tabs cleanly and suggest 1-2 reads for tomorrow.',
    tabs: [
      { id: 'm1', title: 'TypeScript 5.8 Release Notes', url: 'https://www.typescriptlang.org/docs/handbook/release-notes/', domain: 'typescriptlang.org', lastActiveHoursAgo: 3, estMemoryMb: 120 },
      { id: 'm2', title: 'Kyoto 5-Day Train Itinerary', url: 'https://japan-guide.com/kyoto', domain: 'japan-guide.com', lastActiveHoursAgo: 27, estMemoryMb: 140 },
      { id: 'm3', title: 'GitHub — TabDesk Repository', url: 'https://github.com/Anurag2408/eagv4-tabdesk', domain: 'github.com', lastActiveHoursAgo: 0.1, estMemoryMb: 165 },
      { id: 'm4', title: 'GitHub — TabDesk Repository', url: 'https://github.com/Anurag2408/eagv4-tabdesk?tab=readme', domain: 'github.com', lastActiveHoursAgo: 9, estMemoryMb: 165 },
      { id: 'm5', title: 'Mechanical Keyboard Switches Guide', url: 'https://switchdb.example.com/guide', domain: 'switchdb.example.com', lastActiveHoursAgo: 44, estMemoryMb: 125 },
    ],
  },
];

export interface BenchmarkRunRow {
  model: TabdeskModelId;
  taskId: string;
  taskName: string;
  success: boolean;
  firstTryValid: boolean;
  finalValid: boolean;
  attempts: number;
  latencyMs: number;
  ttftMs: number | null;
  inputTokens: number;
  outputTokens: number;
  estCostUsd: number;
  error?: string;
}

export interface BenchmarkSummaryRow {
  model: TabdeskModelId;
  label: string;
  runs: number;
  successRatePct: number;
  firstTryValidPct: number;
  finalValidPct: number;
  avgLatencyMs: number;
  avgTtftMs: number;
  totalCostUsd: number;
  retriesTriggered: number;
}

export function estimateCostUsd(
  modelId: TabdeskModelId,
  inputTokens: number,
  outputTokens: number
): number {
  const model = TABDESK_MODELS.find((m) => m.id === modelId) ?? TABDESK_MODELS[0];
  return (
    (inputTokens / 1_000_000) * model.inputCostPer1M +
    (outputTokens / 1_000_000) * model.outputCostPer1M
  );
}

export function summarizeBenchmarks(rows: BenchmarkRunRow[]): BenchmarkSummaryRow[] {
  return TABDESK_MODELS.map((m) => {
    const modelRows = rows.filter((r) => r.model === m.id);
    if (modelRows.length === 0) {
      return {
        model: m.id,
        label: m.label,
        runs: 0,
        successRatePct: 0,
        firstTryValidPct: 0,
        finalValidPct: 0,
        avgLatencyMs: 0,
        avgTtftMs: 0,
        totalCostUsd: 0,
        retriesTriggered: 0,
      };
    }
    const n = modelRows.length;
    const completedLatencies = modelRows
      .map((r) => r.latencyMs)
      .filter((v) => v > 0);
    const ttfts = modelRows.map((r) => r.ttftMs).filter((v): v is number => v !== null);
    return {
      model: m.id,
      label: m.label,
      runs: n,
      successRatePct: Math.round((modelRows.filter((r) => r.success).length / n) * 100),
      firstTryValidPct: Math.round(
        (modelRows.filter((r) => r.firstTryValid).length / n) * 100
      ),
      finalValidPct: Math.round((modelRows.filter((r) => r.finalValid).length / n) * 100),
      avgLatencyMs: completedLatencies.length
        ? Math.round(completedLatencies.reduce((s, v) => s + v, 0) / completedLatencies.length)
        : 0,
      avgTtftMs: ttfts.length ? Math.round(ttfts.reduce((s, v) => s + v, 0) / ttfts.length) : 0,
      totalCostUsd: modelRows.reduce((s, r) => s + r.estCostUsd, 0),
      retriesTriggered: modelRows.filter((r) => r.attempts > 1).length,
    };
  });
}

export function buildResultsMarkdown(
  rows: BenchmarkRunRow[],
  summaries: BenchmarkSummaryRow[]
): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines = [
    '# TabDesk AI Benchmark Results',
    '',
    `Run date: ${dateStr} · Baseline suite: ${BASELINE_TASKS.length} tab-management tasks · Schema-validated JSON with 1 automatic error-guided retry.`,
    '',
    '## Summary Comparison',
    '',
    '| Model | Tasks | Success Rate | 1st-Try Valid JSON | Final Valid JSON | Avg TTFT | Avg Latency | Retries | Est. Total Cost |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...summaries
      .filter((s) => s.runs > 0)
      .map(
        (s) =>
          `| ${s.label} | ${s.runs} | ${s.successRatePct}% | ${s.firstTryValidPct}% | ${s.finalValidPct}% | ${s.avgTtftMs} ms | ${s.avgLatencyMs} ms | ${s.retriesTriggered} | $${s.totalCostUsd.toFixed(5)} |`
      ),
    '',
    '## Per-Task Breakdown',
    '',
    '| Model | Task | Attempts | 1st-Try JSON | Final Valid | TTFT | Latency | Est. Cost |',
    '| --- | --- | ---: | :---: | :---: | ---: | ---: | ---: |',
    ...rows.map(
      (r) =>
        `| ${r.model} | ${r.taskName} | ${r.attempts} | ${r.firstTryValid ? 'Yes' : 'No'} | ${r.finalValid ? 'Yes' : 'No'} | ${r.ttftMs ?? '-'} ms | ${r.latencyMs} ms | $${r.estCostUsd.toFixed(5)} |`
    ),
    '',
    '_Cost figures are estimated from token counts using reference per-1M token pricing (`gemini-3.5-flash-lite`: $0.10 in / $0.40 out, `gemini-4-hydrogen`: $0.30 in / $2.50 out)._',
    '',
  ];
  return lines.join('\n');
}
