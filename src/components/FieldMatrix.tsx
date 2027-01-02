import { IMPACT_DOMAINS, PILLARS } from '../data/papers';
import type { ImpactDomain, ResearchPaper, ResearchPillar } from '../types/paper';

interface FieldMatrixProps {
  papers: ResearchPaper[];
  selectedPillar: ResearchPillar | 'All';
  selectedImpact: ImpactDomain | 'All';
  onFilterCell: (pillar: ResearchPillar, impact: ImpactDomain) => void;
}

export function FieldMatrix({
  papers,
  selectedPillar,
  selectedImpact,
  onFilterCell,
}: FieldMatrixProps) {
  const counts = new Map<string, number>();
  let maxCount = 1;
  for (const p of papers) {
    const key = `${p.pillar}::${p.impactDomain}`;
    const next = (counts.get(key) ?? 0) + 1;
    counts.set(key, next);
    if (next > maxCount) maxCount = next;
  }

  const totalByPillar = PILLARS.map((pillar) => {
    const matching = papers.filter((p) => p.pillar === pillar);
    const totalMins = matching.reduce((acc, p) => acc + p.readingTimeMin, 0);
    return {
      pillar,
      count: matching.length,
      totalMins,
    };
  });

  const yearBuckets = ['2024', '2025', '2026'].map((year) => ({
    year,
    count: papers.filter((p) => p.publishedSort.startsWith(year)).length,
  }));
  const maxYear = Math.max(1, ...yearBuckets.map((b) => b.count));

  return (
    <section id="field-mix" className="border-t border-[#E2E8F0] bg-white py-16">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0F172A] tracking-tight text-balance">
              Research coverage by method and human benefit
            </h2>
            <p className="text-sm text-[#475569] mt-2 max-w-2xl leading-relaxed">
              Select any cell in the matrix to filter the reading desk above to that exact method
              and humanitarian outcome.
            </p>
          </div>
          <div className="text-xs font-mono text-[#64748B] tabular-nums whitespace-nowrap">
            {papers.length} papers · {papers.reduce((s, p) => s + p.readingTimeMin, 0)} min total
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Heatmap Matrix */}
          <div className="lg:col-span-7 border border-[#E2E8F0] rounded-xl p-6 bg-[#F8FAFC]/60 overflow-x-auto">
            <div className="min-w-[460px]">
              <div className="grid grid-cols-[160px_repeat(4,1fr)] gap-1.5 mb-2">
                <div className="text-[11px] font-mono text-[#64748B] self-end pb-1">
                  Method / Impact
                </div>
                {IMPACT_DOMAINS.map((domain) => (
                  <div
                    key={domain}
                    className="text-[11px] font-medium text-[#475569] text-center leading-tight pb-1"
                  >
                    {domain}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                {PILLARS.map((pillar) => (
                  <div
                    key={pillar}
                    className="grid grid-cols-[160px_repeat(4,1fr)] gap-1.5 items-center"
                  >
                    <div className="text-xs font-medium text-[#0F172A] pr-2">{pillar}</div>
                    {IMPACT_DOMAINS.map((domain) => {
                      const count = counts.get(`${pillar}::${domain}`) ?? 0;
                      const intensity = count / maxCount;
                      const isActive =
                        selectedPillar === pillar && selectedImpact === domain;

                      const bgClass =
                        count === 0
                          ? 'bg-white text-[#CBD5E1] border-[#E2E8F0]'
                          : intensity >= 0.9
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]';

                      return (
                        <button
                          key={domain}
                          type="button"
                          disabled={count === 0}
                          onClick={() => onFilterCell(pillar, domain)}
                          className={`h-14 rounded-md border flex flex-col items-center justify-center transition-colors tabular-nums ${bgClass} ${
                            count > 0 ? 'cursor-pointer hover:border-[#0F172A]' : 'cursor-default'
                          } ${isActive ? 'ring-2 ring-[#0F172A] ring-offset-1' : ''}`}
                        >
                          <span className="font-mono text-base font-semibold leading-none">
                            {count}
                          </span>
                          <span className="text-[10px] opacity-85 mt-1">
                            {count === 1 ? 'paper' : 'papers'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Reading Budget & Timeline */}
          <div className="lg:col-span-5 space-y-6">
            <div className="border border-[#E2E8F0] rounded-xl p-6 bg-white">
              <h3 className="font-display text-sm font-semibold text-[#0F172A] mb-4">
                Reading time by research track
              </h3>
              <div className="space-y-4">
                {totalByPillar.map((row) => {
                  const pct = papers.length > 0 ? (row.count / papers.length) * 100 : 0;
                  return (
                    <div key={row.pillar} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#0F172A]">{row.pillar}</span>
                        <span className="font-mono text-[#64748B] tabular-nums">
                          {row.count} papers · {row.totalMins} min
                        </span>
                      </div>
                      <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-[#E2E8F0] rounded-xl p-6 bg-white">
              <h3 className="font-display text-sm font-semibold text-[#0F172A] mb-4">
                Publication recency
              </h3>
              <div className="space-y-3">
                {yearBuckets.map((bucket) => (
                  <div key={bucket.year} className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#475569] w-10 tabular-nums">
                      {bucket.year}
                    </span>
                    <div className="flex-1 h-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded overflow-hidden">
                      <div
                        className="h-full bg-[#0F172A] transition-all duration-300"
                        style={{ width: `${(bucket.count / maxYear) * 100}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-[#0F172A] font-medium w-8 text-right tabular-nums">
                      {bucket.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
