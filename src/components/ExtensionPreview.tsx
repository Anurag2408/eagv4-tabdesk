import { useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, Check, ExternalLink, PanelRight, RefreshCw, Search } from 'lucide-react';
import type { ResearchPaper, TriageStatus } from '../types/paper';

interface ExtensionPreviewProps {
  papers: ResearchPaper[];
  triage: Record<string, TriageStatus>;
  onUpdateTriage: (paperId: string, status: TriageStatus) => void;
  onSelectPaper?: (paperId: string) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  lastUpdated?: string;
  variant?: 'hero' | 'showcase';
}

const POPUP_TABS = ['All', 'Federated', 'Meta', 'LLMs', 'Saved'] as const;
type PopupTab = (typeof POPUP_TABS)[number];

const EXTENSION_ICON = '/src/assets/images/geo_extension_icon_1798370524223.jpg';

export function ExtensionPreview({
  papers,
  triage,
  onUpdateTriage,
  onSelectPaper,
  onRefresh,
  isRefreshing = false,
  lastUpdated,
  variant = 'hero',
}: ExtensionPreviewProps) {
  const [activeTab, setActiveTab] = useState<PopupTab>('All');
  const [query, setQuery] = useState('');
  const [previewPaperId, setPreviewPaperId] = useState<string | null>(null);
  const [mode, setMode] = useState<'popup' | 'sidepanel'>('popup');
  const [iconFailed, setIconFailed] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return papers.filter((p) => {
      const status = triage[p.id] ?? 'unread';
      if (activeTab === 'Saved' && status !== 'saved') return false;
      if (activeTab === 'Federated' && p.pillar !== 'Federated Learning') return false;
      if (activeTab === 'Meta' && p.pillar !== 'Meta-Learning') return false;
      if (activeTab === 'LLMs' && p.pillar !== 'LLMs & Maps') return false;
      if (!q) return true;
      return [p.title, p.shortTitle, p.pillar, p.oneLineImpact, p.arxivId]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [papers, triage, activeTab, query]);

  const detailPaper = previewPaperId ? papers.find((p) => p.id === previewPaperId) ?? null : null;
  const savedCount = papers.filter((p) => triage[p.id] === 'saved').length;
  const readCount = papers.filter((p) => triage[p.id] === 'read').length;

  const isSidePanelShowcase = variant === 'showcase' && mode === 'sidepanel';

  return (
    <div className="flex flex-col h-full">
      {variant === 'showcase' && (
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="text-xs font-medium text-[#475569]">Interactive Extension Preview</div>
          <div className="inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('popup')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'popup'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Popup
            </button>
            <button
              type="button"
              onClick={() => setMode('sidepanel')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'sidepanel'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Side Panel
            </button>
          </div>
        </div>
      )}

      {/* Chrome Frame */}
      <div
        className={`rounded-xl border border-[#CBD5E1] bg-white overflow-hidden flex flex-col ${
          variant === 'hero' ? 'h-full max-h-[470px] w-full' : 'h-[540px] w-full'
        }`}
      >
        {/* Minimal Chrome Address Strip */}
        <div className="bg-[#F1F5F9] border-b border-[#E2E8F0] px-3.5 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
          </div>
          <div className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-md px-2.5 py-1 text-[11px] font-mono text-[#64748B] truncate">
            {isSidePanelShowcase ? 'arxiv.org/list/cs.LG/recent' : 'chrome-extension://geodigest'}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!iconFailed ? (
              <img
                src={EXTENSION_ICON}
                alt="GeoDigest extension icon"
                referrerPolicy="no-referrer"
                onError={() => setIconFailed(true)}
                className="w-5 h-5 rounded object-cover"
              />
            ) : (
              <div className="w-5 h-5 rounded bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center">
                G
              </div>
            )}
          </div>
        </div>

        {/* Body: Side panel split or full popup */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {isSidePanelShowcase && (
            <div className="hidden sm:flex flex-col flex-1 min-w-0 bg-[#F8FAFC] border-r border-[#E2E8F0] p-5 justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#64748B] mb-2">
                  Active browser tab
                </div>
                <h4 className="font-display text-base font-semibold text-[#0F172A] mb-2">
                  {detailPaper ? detailPaper.title : 'arXiv — Geospatial AI & Mapping'}
                </h4>
                <p className="text-xs text-[#475569] leading-relaxed mb-4">
                  {detailPaper
                    ? detailPaper.executiveSummary
                    : 'Keep GeoDigest docked beside Google Maps, Earth Engine, or arXiv while reviewing papers. Click any entry in the side panel to load its reading-decision checklist without switching tabs.'}
                </p>
                <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                  <div className="h-2.5 bg-[#E2E8F0] rounded w-11/12" />
                  <div className="h-2.5 bg-[#E2E8F0] rounded w-4/5" />
                  <div className="h-2.5 bg-[#E2E8F0] rounded w-3/4" />
                  <div className="h-2.5 bg-[#E2E8F0] rounded w-5/6" />
                </div>
              </div>
              <div className="text-[11px] font-mono text-[#64748B]">
                Docked side panel · Manifest V3
              </div>
            </div>
          )}

          {/* Extension Interior */}
          <div
            className={`flex flex-col min-h-0 bg-white ${
              isSidePanelShowcase ? 'w-full sm:w-[340px] shrink-0' : 'flex-1 min-w-0'
            }`}
          >
            {/* Extension Header */}
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {!iconFailed ? (
                  <img
                    src={EXTENSION_ICON}
                    alt="GeoDigest"
                    referrerPolicy="no-referrer"
                    onError={() => setIconFailed(true)}
                    className="w-5 h-5 rounded object-cover shrink-0"
                  />
                ) : (
                  <div className="w-5 h-5 rounded bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    G
                  </div>
                )}
                <span className="font-display text-sm font-semibold text-[#0F172A] truncate">
                  GeoDigest
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    title="Fetch latest papers"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] disabled:opacity-60 px-2 py-1 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                    {isRefreshing ? 'Updating' : 'Refresh'}
                  </button>
                )}
                {variant === 'showcase' && mode === 'popup' ? (
                  <button
                    type="button"
                    onClick={() => setMode('sidepanel')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] px-2 py-1 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                    Dock
                  </button>
                ) : (
                  <span className="text-[11px] font-mono text-[#64748B] whitespace-nowrap shrink-0 tabular-nums">
                    {papers.length}
                  </span>
                )}
              </div>
            </div>

            {/* Subtle Auto-Refresh Status Strip */}
            <div className="px-4 py-1.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[10px] font-mono text-[#64748B] shrink-0">
              <span className="truncate">
                {isRefreshing ? 'Fetching fresh papers…' : lastUpdated || 'Auto-refresh on open'}
              </span>
              <span className="text-[#2563EB] shrink-0 ml-2">Auto-refresh</span>
            </div>

            {detailPaper ? (
              /* Paper Detail Inside Extension */
              <div className="flex-1 overflow-y-auto slim-scroll p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setPreviewPaperId(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to list
                </button>

                <div>
                  <div className="text-[11px] font-mono text-[#64748B] mb-1 tabular-nums">
                    {String(detailPaper.rank).padStart(2, '0')}. · {detailPaper.pillar} ·{' '}
                    {detailPaper.publishedDate}
                  </div>
                  <h4 className="font-display text-sm font-semibold text-[#0F172A] leading-snug">
                    {detailPaper.title}
                  </h4>
                </div>

                <div className="border-t border-[#E2E8F0] pt-2.5">
                  <div className="text-[11px] font-semibold text-[#475569] mb-1">
                    Executive Summary
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    {detailPaper.executiveSummary}
                  </p>
                </div>

                <div className="border-t border-[#E2E8F0] pt-2.5">
                  <div className="text-[11px] font-semibold text-[#475569] mb-1">
                    Human Benefit
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    {detailPaper.humanBenefit}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#15803D]">Read if</div>
                    <p className="text-xs text-[#334155] leading-relaxed">{detailPaper.readIf}</p>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-2">
                    <div className="text-[11px] font-semibold text-[#B45309]">Skip if</div>
                    <p className="text-xs text-[#334155] leading-relaxed">{detailPaper.skipIf}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={detailPaper.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Open arXiv
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTriage(
                        detailPaper.id,
                        triage[detailPaper.id] === 'saved' ? 'unread' : 'saved'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      triage[detailPaper.id] === 'saved'
                        ? 'border-[#2563EB] text-[#2563EB] bg-[#EFF6FF]'
                        : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Bookmark className="w-3 h-3" />
                    {triage[detailPaper.id] === 'saved' ? 'Saved' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTriage(
                        detailPaper.id,
                        triage[detailPaper.id] === 'read' ? 'unread' : 'read'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      triage[detailPaper.id] === 'read'
                        ? 'border-[#0F172A] text-[#0F172A] bg-[#F1F5F9]'
                        : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    {triage[detailPaper.id] === 'read' ? 'Read' : 'Mark Read'}
                  </button>
                </div>
              </div>
            ) : (
              /* List View Inside Extension */
              <>
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] space-y-2 shrink-0 bg-[#F8FAFC]/60">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter papers..."
                      aria-label="Filter papers inside extension preview"
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto slim-scroll">
                    {POPUP_TABS.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeTab === tab
                            ? 'bg-[#0F172A] text-white'
                            : 'text-[#475569] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto slim-scroll divide-y divide-[#E2E8F0]">
                  {filtered.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B]">
                      No matching papers for this filter.
                    </div>
                  ) : (
                    filtered.map((paper) => {
                      const status = triage[paper.id] ?? 'unread';
                      return (
                        <button
                          key={paper.id}
                          type="button"
                          onClick={() => {
                            setPreviewPaperId(paper.id);
                            onSelectPaper?.(paper.id);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer block"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B] mb-1 tabular-nums">
                            <span>{String(paper.rank).padStart(2, '0')}.</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{paper.pillar}</span>
                            <span aria-hidden="true">·</span>
                            <span>{paper.readingTimeMin}m</span>
                            {status !== 'unread' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#2563EB] font-medium capitalize">
                                  {status}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-[#0F172A] leading-snug mb-1 line-clamp-2">
                            {paper.shortTitle}
                          </div>
                          <div className="text-[11px] text-[#475569] leading-relaxed line-clamp-2">
                            {paper.oneLineImpact}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* Extension Footer */}
            <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono text-[#64748B] shrink-0 tabular-nums">
              <span>
                {readCount} read · {savedCount} saved
              </span>
              <span>FL · Meta · LLM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
