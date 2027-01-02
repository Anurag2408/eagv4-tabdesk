import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Zap,
} from 'lucide-react';
import {
  BASELINE_TASKS,
  TABDESK_MODELS,
  buildResultsMarkdown,
  summarizeBenchmarks,
  toCompactTabs,
  type BenchmarkRunRow,
  type CompactTabInput,
  type TabdeskAiPlan,
  type TabdeskModelId,
} from '../data/tabdeskAi';
import type { BrowserTabItem } from '../types/tabdesk';

const BENCHMARK_STORAGE_KEY = 'tabdesk_ai_benchmarks_v1';

interface TabDeskAiPanelProps {
  tabs: BrowserTabItem[];
  onApplyPlan: (plan: TabdeskAiPlan) => void;
  onBenchmarkMarkdownChange?: (markdown: string | null) => void;
}

interface StreamAttemptError {
  attempt: number;
  errors: string[];
  willRetry: boolean;
}

interface StreamCompletion {
  model: TabdeskModelId;
  success: boolean;
  firstTryValid: boolean;
  finalValid: boolean;
  attempts: number;
  latencyMs: number;
  ttftMs: number | null;
  inputTokens: number;
  outputTokens: number;
  usageWasEstimated: boolean;
  estCostUsd: number;
  validationErrors: string[];
  rawText: string;
  plan: TabdeskAiPlan | null;
}

async function consumeAiPlanStream(
  payload: {
    model: TabdeskModelId;
    tabs: CompactTabInput[];
    goal: string;
    simulateFailureOnce?: boolean;
  },
  callbacks: {
    onAttemptStart?: (attempt: number, model: TabdeskModelId) => void;
    onDelta?: (attempt: number, text: string) => void;
    onValidationError?: (err: StreamAttemptError) => void;
  },
  signal?: AbortSignal
): Promise<StreamCompletion> {
  const res = await fetch('/api/tabdesk/ai-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errText = json.error;
    } catch {
      // Ignore parse errors
    }
    throw new Error(errText);
  }

  if (!res.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completion: StreamCompletion | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const line = part
        .split('\n')
        .find((l) => l.startsWith('data:'));
      if (!line) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      const event = JSON.parse(jsonStr) as Record<string, unknown>;
      const type = event.type;

      if (type === 'attempt_start') {
        callbacks.onAttemptStart?.(
          Number(event.attempt) || 1,
          (event.model as TabdeskModelId) ?? payload.model
        );
      } else if (type === 'delta') {
        callbacks.onDelta?.(Number(event.attempt) || 1, String(event.text ?? ''));
      } else if (type === 'validation_error') {
        callbacks.onValidationError?.({
          attempt: Number(event.attempt) || 1,
          errors: Array.isArray(event.errors) ? event.errors.map(String) : ['Validation failed'],
          willRetry: Boolean(event.willRetry),
        });
      } else if (type === 'error') {
        throw new Error(String(event.message ?? 'Streaming AI error.'));
      } else if (type === 'complete') {
        completion = event as unknown as StreamCompletion;
      }
    }
  }

  if (!completion) {
    throw new Error('Stream ended before completion event.');
  }
  return completion;
}

function loadSavedBenchmarks(): BenchmarkRunRow[] {
  try {
    const raw = localStorage.getItem(BENCHMARK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const valid = new Set<string>(TABDESK_MODELS.map((m) => m.id));
    return Array.isArray(parsed)
      ? parsed.filter((r) => r && valid.has(r.model))
      : [];
  } catch {
    return [];
  }
}

export function TabDeskAiPanel({
  tabs,
  onApplyPlan,
  onBenchmarkMarkdownChange,
}: TabDeskAiPanelProps) {
  const [model, setModel] = useState<TabdeskModelId>('gemini-3.5-flash-lite');
  const [goal, setGoal] = useState(
    'Group open tabs cleanly by project, flag duplicate URLs to close, flag 24h+ stale tabs to suspend, and recommend only high-value long-form reads for Daily Inbox.'
  );
  const [simulateFailureOnce, setSimulateFailureOnce] = useState(false);

  // Live streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentAttempt, setCurrentAttempt] = useState<number>(0);
  const [streamedText, setStreamedText] = useState('');
  const [validationErrors, setValidationErrors] = useState<StreamAttemptError[]>([]);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<StreamCompletion | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Benchmark state
  const [benchmarkRows, setBenchmarkRows] = useState<BenchmarkRunRow[]>(loadSavedBenchmarks);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkProgress, setBenchmarkProgress] = useState('');
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(true);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const tabTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tabs) map.set(t.id, t.title);
    return map;
  }, [tabs]);

  const summaries = useMemo(() => summarizeBenchmarks(benchmarkRows), [benchmarkRows]);
  const resultsMarkdown = useMemo(
    () => (benchmarkRows.length > 0 ? buildResultsMarkdown(benchmarkRows, summaries) : null),
    [benchmarkRows, summaries]
  );

  useEffect(() => {
    try {
      localStorage.setItem(BENCHMARK_STORAGE_KEY, JSON.stringify(benchmarkRows));
    } catch {
      // Ignore storage errors
    }
    onBenchmarkMarkdownChange?.(resultsMarkdown);
  }, [benchmarkRows, resultsMarkdown, onBenchmarkMarkdownChange]);

  const flashMsg = (msg: string) => {
    setCopiedMsg(msg);
    setTimeout(() => setCopiedMsg((prev) => (prev === msg ? null : prev)), 2800);
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleRunStream = async () => {
    if (tabs.length === 0 || isStreaming) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsStreaming(true);
    setCurrentAttempt(1);
    setStreamedText('');
    setValidationErrors([]);
    setStreamError(null);
    setLastResult(null);

    try {
      const result = await consumeAiPlanStream(
        {
          model,
          tabs: toCompactTabs(tabs),
          goal,
          simulateFailureOnce,
        },
        {
          onAttemptStart: (attempt) => {
            setCurrentAttempt(attempt);
            if (attempt > 1) {
              setStreamedText((prev) => `${prev}\n\n--- Retry Attempt ${attempt} ---\n`);
            }
          },
          onDelta: (_attempt, chunk) => {
            setStreamedText((prev) => prev + chunk);
          },
          onValidationError: (err) => {
            setValidationErrors((prev) => [...prev, err]);
          },
        },
        controller.signal
      );
      setLastResult(result);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setStreamError(err instanceof Error ? err.message : 'Streaming request failed.');
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleRunBenchmarks = async () => {
    if (isBenchmarking || isStreaming) return;
    setIsBenchmarking(true);
    setBenchmarkError(null);
    const collected: BenchmarkRunRow[] = [];
    const totalRuns = TABDESK_MODELS.length * BASELINE_TASKS.length;
    let doneCount = 0;

    try {
      for (const modelOpt of TABDESK_MODELS) {
        for (const task of BASELINE_TASKS) {
          doneCount += 1;
          setBenchmarkProgress(
            `Running ${doneCount}/${totalRuns}: ${task.name} · ${modelOpt.shortLabel}`
          );
          try {
            const res = await consumeAiPlanStream(
              {
                model: modelOpt.id,
                tabs: task.tabs,
                goal: task.goal,
              },
              {}
            );
            collected.push({
              model: modelOpt.id,
              taskId: task.id,
              taskName: task.name,
              success: res.success,
              firstTryValid: res.firstTryValid,
              finalValid: res.finalValid,
              attempts: res.attempts,
              latencyMs: res.latencyMs,
              ttftMs: res.ttftMs,
              inputTokens: res.inputTokens,
              outputTokens: res.outputTokens,
              estCostUsd: res.estCostUsd,
              error: res.validationErrors.length ? res.validationErrors.join('; ') : undefined,
            });
          } catch (runErr) {
            const msg = runErr instanceof Error ? runErr.message : 'Request failed';
            collected.push({
              model: modelOpt.id,
              taskId: task.id,
              taskName: task.name,
              success: false,
              firstTryValid: false,
              finalValid: false,
              attempts: 1,
              latencyMs: 0,
              ttftMs: null,
              inputTokens: 0,
              outputTokens: 0,
              estCostUsd: 0,
              error: msg,
            });
            setBenchmarkError(msg);
          }
          setBenchmarkRows([...collected]);
        }
      }
      setBenchmarkProgress(`Completed ${totalRuns} live benchmark runs.`);
    } finally {
      setIsBenchmarking(false);
    }
  };

  const handleCopyResultsMd = async () => {
    if (!resultsMarkdown) return;
    try {
      await navigator.clipboard.writeText(resultsMarkdown);
      flashMsg('Copied RESULTS.md table to clipboard.');
    } catch {
      flashMsg('Clipboard unavailable in this browser context.');
    }
  };

  const handleDownloadResultsMd = () => {
    if (!resultsMarkdown) return;
    const blob = new Blob([resultsMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RESULTS.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div className="space-y-8">
      {/* Section A: Live Streaming + Schema Validation + Auto Retry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Streaming AI Planner (JSON Schema)
              </h3>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                Streams live tokens from Gemini via server-side SSE, validates every reply against
                the TabDesk JSON schema, and automatically retries once with the error message if
                validation fails.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tabdesk-ai-model"
                className="text-xs font-medium text-[#334155] block"
              >
                Model
              </label>
              <select
                id="tabdesk-ai-model"
                value={model}
                onChange={(e) => setModel(e.target.value as TabdeskModelId)}
                disabled={isStreaming}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
              >
                {TABDESK_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tabdesk-ai-goal" className="text-xs font-medium text-[#334155] block">
                Cleanup goal ({tabs.length} open tabs)
              </label>
              <textarea
                id="tabdesk-ai-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                rows={3}
                disabled={isStreaming}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] text-[#0F172A] focus:outline-none focus:border-[#2563EB] resize-none"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={simulateFailureOnce}
                onChange={(e) => setSimulateFailureOnce(e.target.checked)}
                disabled={isStreaming}
                className="mt-0.5 accent-[#2563EB]"
              />
              <span>
                Test retry loop (inject malformed JSON on Attempt 1 so the validator catches it and
                retries Gemini once with the exact error)
              </span>
            </label>

            <div className="flex items-center gap-2 pt-1">
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop Stream
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRunStream}
                  disabled={tabs.length === 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Stream AI Plan
                </button>
              )}
            </div>
          </div>

          {lastResult && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                  {lastResult.finalValid ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#B91C1C]" />
                  )}
                  {lastResult.finalValid ? 'Schema Validated' : 'Validation Failed'}
                </span>
                <span className="font-mono text-[#64748B] tabular-nums">
                  {lastResult.attempts} attempt{lastResult.attempts === 1 ? '' : 's'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0] text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[#64748B] text-[10.5px]">TTFT</div>
                  <div className="text-[#0F172A] font-semibold">
                    {lastResult.ttftMs ?? '-'} ms
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] text-[10.5px]">Total Latency</div>
                  <div className="text-[#0F172A] font-semibold">{lastResult.latencyMs} ms</div>
                </div>
                <div>
                  <div className="text-[#64748B] text-[10.5px]">Tokens (in / out)</div>
                  <div className="text-[#0F172A] font-semibold">
                    {lastResult.inputTokens} / {lastResult.outputTokens}
                    {lastResult.usageWasEstimated ? '*' : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] text-[10.5px]">Est. Cost</div>
                  <div className="text-[#0F172A] font-semibold">
                    ${lastResult.estCostUsd.toFixed(6)}
                  </div>
                </div>
              </div>
              {lastResult.usageWasEstimated && (
                <p className="text-[11px] text-[#64748B]">
                  *Token counts estimated from streamed character length when usage metadata is not
                  emitted on SSE completion.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {/* Live SSE Stream Terminal */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="font-mono font-medium text-[#0F172A]">
                {isStreaming
                  ? `Streaming JSON · Attempt ${currentAttempt}...`
                  : lastResult
                    ? `Live Stream Output · ${lastResult.model}`
                    : 'Live Stream Output'}
              </span>
              {isStreaming && <Loader2 className="w-3.5 h-3.5 text-[#2563EB] animate-spin" />}
            </div>

            {streamError && (
              <div className="px-4 py-3 bg-[#FEF2F2] border-b border-[#FECACA] text-xs text-[#991B1B]">
                {streamError}
              </div>
            )}

            {validationErrors.map((err, i) => {
              const recovered = Boolean(lastResult?.finalValid && err.willRetry);
              return (
                <div
                  key={`${err.attempt}-${i}`}
                  className={`px-4 py-2.5 border-b text-xs ${
                    recovered
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                  }`}
                >
                  <span className="font-semibold">
                    {recovered
                      ? `Attempt ${err.attempt} failed — auto-recovered on Attempt ${lastResult?.attempts}:`
                      : `Attempt ${err.attempt} failed validation${
                          err.willRetry ? ' — retrying once with error message:' : ':'
                        }`}
                  </span>{' '}
                  <span className="font-mono">{err.errors.join(' · ')}</span>
                </div>
              );
            })}

            <pre className="p-4 text-[11.5px] font-mono text-[#0F172A] bg-[#F8FAFC]/60 max-h-[260px] overflow-auto slim-scroll whitespace-pre-wrap break-words leading-relaxed">
              {streamedText ||
                'Click "Stream AI Plan" to watch schema-constrained JSON arrive token by token.'}
            </pre>
          </div>

          {/* Parsed Plan Preview */}
          {lastResult?.plan && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono text-[#2563EB] mb-1">Validated JSON Plan</div>
                  <p className="text-sm font-medium text-[#0F172A] leading-snug">
                    {lastResult.plan.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => lastResult.plan && onApplyPlan(lastResult.plan)}
                  className="px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apply Plan to Workspace
                </button>
              </div>

              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                {lastResult.plan.groups.map((grp, idx) => (
                  <div key={`${grp.name}-${idx}`} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">{grp.name}</span>
                      <span className="font-mono text-[#64748B] tabular-nums">
                        {grp.tabIds.length} tabs · {grp.color}
                      </span>
                    </div>
                    <p className="text-[#64748B] mt-0.5">{grp.reason}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="border border-[#E2E8F0] rounded-lg p-3">
                  <div className="font-mono text-[10.5px] text-[#64748B] mb-1">
                    Read Tomorrow ({lastResult.plan.readTomorrowIds.length})
                  </div>
                  <div className="text-[#0F172A] truncate">
                    {lastResult.plan.readTomorrowIds.length
                      ? lastResult.plan.readTomorrowIds
                          .map((id) => tabTitleById.get(id) ?? id)
                          .join(', ')
                      : 'None'}
                  </div>
                </div>
                <div className="border border-[#E2E8F0] rounded-lg p-3">
                  <div className="font-mono text-[10.5px] text-[#64748B] mb-1">
                    Close Duplicates ({lastResult.plan.closeCandidateIds.length})
                  </div>
                  <div className="text-[#0F172A] truncate">
                    {lastResult.plan.closeCandidateIds.length
                      ? lastResult.plan.closeCandidateIds
                          .map((id) => tabTitleById.get(id) ?? id)
                          .join(', ')
                      : 'None'}
                  </div>
                </div>
                <div className="border border-[#E2E8F0] rounded-lg p-3">
                  <div className="font-mono text-[10.5px] text-[#64748B] mb-1">
                    Suspend Stale ({lastResult.plan.suspendCandidateIds.length})
                  </div>
                  <div className="text-[#0F172A] truncate">
                    {lastResult.plan.suspendCandidateIds.length
                      ? lastResult.plan.suspendCandidateIds
                          .map((id) => tabTitleById.get(id) ?? id)
                          .join(', ')
                      : 'None'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section B: Baseline Task Set Evaluation on Two Models */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Baseline Task Set Benchmark (2 Models)
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Runs {BASELINE_TASKS.length} standardized TabDesk tasks against{' '}
              <span className="font-mono">gemini-3.5-flash-lite</span> and{' '}
              <span className="font-mono">gemini-4-hydrogen</span> to record real success rate,
              valid-JSON rate, latency, and estimated cost.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunBenchmarks}
              disabled={isBenchmarking || isStreaming}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              {isBenchmarking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isBenchmarking ? 'Running Suite...' : 'Run Baseline on Both Models'}
            </button>
            {resultsMarkdown && (
              <>
                <button
                  type="button"
                  onClick={handleCopyResultsMd}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy RESULTS.md
                </button>
                <button
                  type="button"
                  onClick={handleDownloadResultsMd}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBenchmarkRows([]);
                    setBenchmarkProgress('');
                  }}
                  title="Clear results"
                  className="p-2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {(benchmarkProgress || benchmarkError || copiedMsg) && (
          <div className="px-5 py-2.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[#475569]">{copiedMsg ?? benchmarkProgress}</span>
            {benchmarkError && <span className="text-[#B91C1C]">{benchmarkError}</span>}
          </div>
        )}

        {/* Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]/60 text-[#475569] font-mono text-[11px]">
                <th className="py-3 px-5 font-medium">Model</th>
                <th className="py-3 px-4 font-medium text-right">Runs</th>
                <th className="py-3 px-4 font-medium text-right">Success</th>
                <th className="py-3 px-4 font-medium text-right">1st-Try JSON</th>
                <th className="py-3 px-4 font-medium text-right">Final Valid</th>
                <th className="py-3 px-4 font-medium text-right">Avg TTFT</th>
                <th className="py-3 px-4 font-medium text-right">Avg Latency</th>
                <th className="py-3 px-4 font-medium text-right">Retries</th>
                <th className="py-3 px-5 font-medium text-right">Est. Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
              {summaries.map((s) => (
                <tr key={s.model} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-5 font-sans font-medium text-[#0F172A]">{s.label}</td>
                  <td className="py-3 px-4 text-right text-[#475569]">{s.runs}</td>
                  <td className="py-3 px-4 text-right text-[#0F172A]">
                    {s.runs ? `${s.successRatePct}%` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-[#0F172A]">
                    {s.runs ? `${s.firstTryValidPct}%` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-[#0F172A]">
                    {s.runs ? `${s.finalValidPct}%` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-[#475569]">
                    {s.runs ? `${s.avgTtftMs} ms` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-[#0F172A]">
                    {s.runs ? `${s.avgLatencyMs} ms` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-[#475569]">
                    {s.runs ? s.retriesTriggered : '—'}
                  </td>
                  <td className="py-3 px-5 text-right text-[#0F172A]">
                    {s.runs ? `$${s.totalCostUsd.toFixed(5)}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Per-Task Breakdown */}
        {benchmarkRows.length > 0 && (
          <div className="border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              className="w-full px-5 py-2.5 text-left text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC]/40 flex items-center justify-between cursor-pointer"
            >
              <span>Per-task results ({benchmarkRows.length} rows)</span>
              <span>{showBreakdown ? 'Hide' : 'Show'}</span>
            </button>
            {showBreakdown && (
              <div className="overflow-x-auto border-t border-[#E2E8F0]">
                <table className="w-full text-left text-[11.5px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B] font-mono text-[10.5px]">
                      <th className="py-2 px-5 font-medium">Task</th>
                      <th className="py-2 px-4 font-medium">Model</th>
                      <th className="py-2 px-3 font-medium text-right">Attempts</th>
                      <th className="py-2 px-3 font-medium text-center">1st JSON</th>
                      <th className="py-2 px-3 font-medium text-center">Valid</th>
                      <th className="py-2 px-3 font-medium text-right">TTFT</th>
                      <th className="py-2 px-3 font-medium text-right">Latency</th>
                      <th className="py-2 px-5 font-medium text-right">Est. Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
                    {benchmarkRows.map((row, i) => (
                      <tr key={`${row.model}-${row.taskId}-${i}`}>
                        <td className="py-2 px-5 font-sans text-[#0F172A]">{row.taskName}</td>
                        <td className="py-2 px-4 text-[#475569]">{row.model}</td>
                        <td className="py-2 px-3 text-right">{row.attempts}</td>
                        <td className="py-2 px-3 text-center">
                          {row.firstTryValid ? 'Yes' : 'No'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.finalValid ? 'Yes' : 'No'}
                        </td>
                        <td className="py-2 px-3 text-right">{row.ttftMs ?? '-'} ms</td>
                        <td className="py-2 px-3 text-right">{row.latencyMs} ms</td>
                        <td className="py-2 px-5 text-right">${row.estCostUsd.toFixed(5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
