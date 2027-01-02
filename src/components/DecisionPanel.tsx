import { useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  SkipForward,
} from 'lucide-react';
import type { DeepBrief, ResearchPaper, TriageStatus } from '../types/paper';

interface DecisionPanelProps {
  paper: ResearchPaper;
  status: TriageStatus;
  brief: DeepBrief | undefined;
  isGeneratingBrief: boolean;
  briefError: string | null;
  onUpdateTriage: (paperId: string, status: TriageStatus) => void;
  onGenerateBrief: (paper: ResearchPaper, role: string) => void;
}

const DISASTER_MAP_IMG = '/src/assets/images/geo_disaster_map_1798370522018.jpg';

function PillarSchematic({ pillar }: { pillar: ResearchPaper['pillar'] }) {
  if (pillar === 'Federated Learning') {
    return (
      <svg
        viewBox="0 0 360 120"
        className="w-full h-28 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
        role="img"
        aria-label="Orbital federated aggregation schematic"
      >
        <g stroke="#CBD5E1" strokeWidth="1" fill="none">
          <ellipse cx="180" cy="60" rx="140" ry="38" strokeDasharray="3 3" />
          <ellipse cx="180" cy="60" rx="95" ry="26" />
          <line x1="78" y1="36" x2="180" y2="60" stroke="#93C5FD" />
          <line x1="282" y1="36" x2="180" y2="60" stroke="#93C5FD" />
          <line x1="115" y1="88" x2="180" y2="60" stroke="#93C5FD" />
          <line x1="245" y1="88" x2="180" y2="60" stroke="#93C5FD" />
        </g>
        <circle cx="180" cy="60" r="8" fill="#0F172A" />
        <circle cx="78" cy="36" r="5" fill="#2563EB" />
        <circle cx="282" cy="36" r="5" fill="#2563EB" />
        <circle cx="115" cy="88" r="5" fill="#2563EB" />
        <circle cx="245" cy="88" r="5" fill="#2563EB" />
        <text x="16" y="20" fill="#64748B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          On-device updates · no raw maps pooled
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 360 120"
      className="w-full h-28 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
      role="img"
      aria-label="Road graph and spatial reasoning schematic"
    >
      <g stroke="#CBD5E1" strokeWidth="1" fill="none">
        <path d="M24 96 L96 74 L168 82 L248 42 L334 54" />
        <path d="M62 28 L96 74 L144 36 L216 58 L248 42 L292 94" />
        <path d="M96 74 L168 82 L216 58" stroke="#2563EB" strokeWidth="2" />
      </g>
      <circle cx="96" cy="74" r="4.5" fill="#0F172A" />
      <circle cx="168" cy="82" r="4.5" fill="#2563EB" />
      <circle cx="216" cy="58" r="4.5" fill="#2563EB" />
      <circle cx="248" cy="42" r="4" fill="#64748B" />
      <circle cx="144" cy="36" r="3.5" fill="#94A3B8" />
      <circle cx="292" cy="94" r="3.5" fill="#94A3B8" />
      <text x="16" y="20" fill="#64748B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
        Spatial grounding · constraint-aware retrieval
      </text>
    </svg>
  );
}

export function DecisionPanel({
  paper,
  status,
  brief,
  isGeneratingBrief,
  briefError,
  onUpdateTriage,
  onGenerateBrief,
}: DecisionPanelProps) {
  const [role, setRole] = useState('ML engineer');
  const [imgFailed, setImgFailed] = useState(false);

  const showSatelliteVisual = paper.impactDomain === 'Climate & Safety';

  return (
    <aside className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
      {/* Header Metadata & Title */}
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#64748B] mb-2 tabular-nums">
          <span>{String(paper.rank).padStart(2, '0')}.</span>
          <span aria-hidden="true">·</span>
          <span>{paper.pillar}</span>
          <span aria-hidden="true">·</span>
          <span>{paper.arxivId}</span>
          <span aria-hidden="true">·</span>
          <span>{paper.publishedDate}</span>
        </div>
        <h3 className="font-display text-lg font-semibold text-[#0F172A] leading-snug text-balance">
          {paper.title}
        </h3>
        <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
          {paper.authors} · {paper.institution}
        </p>
      </div>

      {/* Contextual Visual */}
      {showSatelliteVisual && !imgFailed ? (
        <div className="relative overflow-hidden rounded-lg border border-[#E2E8F0]">
          <img
            src={DISASTER_MAP_IMG}
            alt={`Overhead satellite base-map visualization for ${paper.shortTitle}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-36 object-cover"
          />
          <div className="bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/30 to-transparent absolute inset-0 flex items-end p-3">
            <span className="text-[11px] font-mono text-white/95">
              {paper.impactDomain} · {paper.complexity} · {paper.readingTimeMin} min read
            </span>
          </div>
        </div>
      ) : (
        <PillarSchematic pillar={paper.pillar} />
      )}

      {/* Triage Actions */}
      <div className="flex flex-wrap items-center gap-2 border-y border-[#E2E8F0] py-3">
        <a
          href={paper.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Read on arXiv
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
        <a
          href={paper.pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          PDF
        </a>
        <button
          type="button"
          onClick={() => onUpdateTriage(paper.id, status === 'saved' ? 'unread' : 'saved')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            status === 'saved'
              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
              : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          {status === 'saved' ? 'Saved' : 'Save'}
        </button>
        <button
          type="button"
          onClick={() => onUpdateTriage(paper.id, status === 'read' ? 'unread' : 'read')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            status === 'read'
              ? 'border-[#0F172A] bg-[#F1F5F9] text-[#0F172A]'
              : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          {status === 'read' ? 'Read' : 'Mark Read'}
        </button>
        <button
          type="button"
          onClick={() => onUpdateTriage(paper.id, status === 'skipped' ? 'unread' : 'skipped')}
          aria-label={status === 'skipped' ? 'Undo skip' : 'Skip paper'}
          className={`inline-flex items-center gap-1 px-2.5 py-2 border text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            status === 'skipped'
              ? 'border-[#B45309] bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#334155]'
          }`}
        >
          <SkipForward className="w-3.5 h-3.5" />
          {status === 'skipped' ? 'Skipped' : 'Skip'}
        </button>
      </div>

      {/* Executive Summary & Human Benefit */}
      <div className="space-y-4">
        <div>
          <h4 className="text-xs font-semibold text-[#475569] mb-1">Executive Summary</h4>
          <p className="text-sm text-[#1E293B] leading-relaxed">{paper.executiveSummary}</p>
        </div>

        <div>
          <h4 className="text-xs font-semibold text-[#475569] mb-1">Humanitarian & Real-World Benefit</h4>
          <p className="text-sm text-[#1E293B] leading-relaxed">{paper.humanBenefit}</p>
        </div>
      </div>

      {/* Method & Key Result */}
      <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
        <div>
          <h4 className="text-xs font-semibold text-[#475569] mb-1">Core Method</h4>
          <p className="text-xs text-[#334155] leading-relaxed">{paper.methodSummary}</p>
        </div>
        <div>
          <h4 className="text-xs font-semibold text-[#475569] mb-1">Key Reported Result</h4>
          <p className="text-xs text-[#0F172A] leading-relaxed tabular-nums">{paper.keyResult}</p>
        </div>
        <div className="text-xs font-mono text-[#64748B] pt-1">
          Benchmarks: {paper.datasetsOrBenchmarks}
        </div>
      </div>

      {/* Read vs Skip Decision Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4">
        <div>
          <div className="text-xs font-semibold text-[#15803D] mb-1">Read full paper if…</div>
          <p className="text-xs text-[#334155] leading-relaxed">{paper.readIf}</p>
        </div>
        <div className="sm:border-l sm:border-[#E2E8F0] sm:pl-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#E2E8F0]">
          <div className="text-xs font-semibold text-[#B45309] mb-1">Skip for now if…</div>
          <p className="text-xs text-[#334155] leading-relaxed">{paper.skipIf}</p>
        </div>
      </div>

      {/* Limitation */}
      <div className="text-xs text-[#475569] leading-relaxed">
        <span className="font-semibold text-[#0F172A]">Watch-out: </span>
        {paper.limitation}
      </div>

      {/* On-Demand Grounded Reading Brief */}
      <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-[#0F172A]">Tailored Reading Brief</h4>
            <p className="text-[11px] text-[#64748B]">
              Checks live web results for code, follow-ups, and fit for your role.
            </p>
          </div>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Reader role for brief"
            className="text-xs border border-[#E2E8F0] rounded-md px-2.5 py-1.5 bg-[#F8FAFC] text-[#0F172A] focus:outline-none focus:border-[#2563EB] shrink-0"
          >
            <option value="ML engineer">ML engineer</option>
            <option value="Geospatial researcher">Geospatial researcher</option>
            <option value="Humanitarian / NGO analyst">NGO / crisis analyst</option>
            <option value="Product / GIS lead">Product / GIS lead</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => onGenerateBrief(paper, role)}
          disabled={isGeneratingBrief}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer"
        >
          {isGeneratingBrief ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking web sources…
            </>
          ) : brief ? (
            'Regenerate Reading Brief'
          ) : (
            'Generate Reading Brief'
          )}
        </button>

        {briefError && (
          <div className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
            {briefError}
          </div>
        )}

        {brief && (
          <div className="space-y-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4 text-xs">
            <div>
              <div className="font-semibold text-[#0F172A] mb-0.5">Verdict</div>
              <p className="text-[#334155] leading-relaxed">{brief.verdict}</p>
            </div>
            <div className="grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-2.5">
              <div>
                <span className="font-semibold text-[#0F172A]">Prerequisites: </span>
                <span className="text-[#334155]">{brief.prerequisites}</span>
              </div>
              <div>
                <span className="font-semibold text-[#0F172A]">Code & reproducibility: </span>
                <span className="text-[#334155]">{brief.reproducibility}</span>
              </div>
              <div>
                <span className="font-semibold text-[#0F172A]">Practical use case: </span>
                <span className="text-[#334155]">{brief.practicalUseCase}</span>
              </div>
            </div>
            {brief.criticalQuestions.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-2.5">
                <div className="font-semibold text-[#0F172A] mb-1">Questions while reading</div>
                <ul className="space-y-1 text-[#334155] list-disc pl-4">
                  {brief.criticalQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
            {brief.sources.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-2.5">
                <div className="font-semibold text-[#475569] mb-1">Web sources checked</div>
                <div className="flex flex-col gap-1">
                  {brief.sources.slice(0, 4).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2563EB] hover:underline truncate"
                    >
                      {src.title}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
