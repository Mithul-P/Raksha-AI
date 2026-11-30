import React, { useEffect, useState } from 'react';
import { Database, Loader2 } from 'lucide-react';
import { useCase } from '../contexts/CaseContext';
import { getGlobalStats, getCaseAnalytics, GlobalStats, CaseAnalytics } from '../lib/api';

const Gauge = ({ value, color, gradient }: { value: number, color?: string, gradient?: boolean }) => {
  const r = 70;
  const length = Math.PI * r;
  const offset = length - (Math.max(0, Math.min(value, 100)) / 100) * length;

  return (
    <div className="relative flex justify-center w-full mt-4">
      <svg width="180" height="100" viewBox="0 0 180 100" className="overflow-visible">
        {gradient && (
           <defs>
              <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                 <stop offset="0%" stopColor="#EF4444" />
                 <stop offset="50%" stopColor="#F59E0B" />
                 <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
           </defs>
        )}
        <path d="M 20 90 A 70 70 0 0 1 160 90" fill="none" stroke="#374151" strokeWidth="16" strokeLinecap="round" />
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke={gradient ? "url(#gaugeGradient)" : color}
          strokeWidth="16"
          strokeDasharray={length}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute bottom-2 text-center w-full flex justify-center">
        <span className="text-3xl font-black text-base-text">{Math.round(value)}%</span>
      </div>
    </div>
  );
};

export default function Dashboard() {
  const { selectedCaseId, selectedCase } = useCase();
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [analytics, setAnalytics] = useState<CaseAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    Promise.all([
      getGlobalStats(),
      selectedCaseId ? getCaseAnalytics(selectedCaseId) : Promise.resolve(null),
    ])
      .then(([s, a]) => { setStats(s); setAnalytics(a); })
      .catch(err => console.error(err))
      .finally(() => setIsLoading(false));
  }, [selectedCaseId]);

  // Real numbers, derived honestly from what the backend actually tracks:
  // - data integrity = % of records NOT flagged for human review
  // - cross-case risk = raw cross-case link count, scaled for the gauge
  // - entity resolution confidence = inverse of review-queue ratio
  const reviewRatio = stats && stats.total_people > 0 ? stats.flagged_for_review / stats.total_people : 0;
  const dataIntegrity = stats ? Math.round((1 - reviewRatio) * 100) : 0;
  const crossCaseRisk = stats ? Math.min(Math.round((stats.cross_case_links / Math.max(stats.total_investigations, 1)) * 100), 100) : 0;
  const resolutionConfidence = stats ? Math.round((1 - reviewRatio) * 100) : 0;

  return (
    <div className="h-full flex flex-col space-y-6 overflow-y-auto custom-scrollbar pb-8">
      <div className="flex items-center justify-between border-b border-base-border pb-4 shrink-0">
        <div>
          <h2 className="text-xl font-black text-base-text uppercase tracking-widest flex items-center">
            <Database className="w-5 h-5 text-base-accent mr-2" /> Global Intelligence Overview
          </h2>
          <p className="text-sm text-base-muted mt-1">
            {isLoading ? 'Loading real backend stats…' : `${stats?.total_investigations ?? 0} cases, ${stats?.total_people ?? 0} people, ${stats?.total_evidence_records ?? 0} evidence records across the system.`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Data Integrity Rating</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             Share of resolved people NOT currently flagged for human review, across all cases.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto text-base-muted mt-8" /> : <Gauge value={dataIntegrity} color="#3B82F6" />}
           </div>
        </div>

        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Cross-Case Risk Index</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             {stats?.cross_case_links ?? 0} real cross-case links found across {stats?.total_investigations ?? 0} cases.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto text-base-muted mt-8" /> : <Gauge value={crossCaseRisk} color="#F97316" />}
           </div>
        </div>

        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Entity Resolution Confidence</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             Share of people auto-merged with high confidence, not sitting in the review queue.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto text-base-muted mt-8" /> : <Gauge value={resolutionConfidence} gradient={true} />}
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
          <h3 className="text-base font-bold text-base-text mb-4">System-Wide Counts</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-base-elevated p-4 rounded border border-base-border">
              <p className="text-xs text-base-muted uppercase font-semibold mb-1">Total Cases</p>
              <p className="text-2xl font-black text-base-text">{stats?.total_investigations ?? '—'}</p>
            </div>
            <div className="bg-base-elevated p-4 rounded border border-base-border">
              <p className="text-xs text-base-muted uppercase font-semibold mb-1">Total People</p>
              <p className="text-2xl font-black text-base-text">{stats?.total_people ?? '—'}</p>
            </div>
            <div className="bg-base-elevated p-4 rounded border border-base-border">
              <p className="text-xs text-base-muted uppercase font-semibold mb-1">Evidence Records</p>
              <p className="text-2xl font-black text-base-text">{stats?.total_evidence_records ?? '—'}</p>
            </div>
            <div className="bg-base-elevated p-4 rounded border border-base-border">
              <p className="text-xs text-base-muted uppercase font-semibold mb-1">Cross-Case Links</p>
              <p className="text-2xl font-black text-base-text">{stats?.cross_case_links ?? '—'}</p>
            </div>
          </div>
        </div>

        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-base-text mb-2">High Centrality Nodes</h3>
          <p className="text-xs text-base-muted mb-4">{selectedCase ? `Real degree centrality, case ${selectedCase.case_id}` : 'Select a case to see its top actors'}</p>
          <div className="space-y-6">
            {(analytics?.key_actors || []).slice(0, 5).map((ent, idx) => (
              <div key={ent.id} className="flex items-center space-x-4">
                <div className="w-10 h-10 rounded-full bg-base-elevated border border-base-border flex items-center justify-center shrink-0 text-sm font-bold text-base-text">
                   {ent.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-base-text leading-tight">{ent.name}</h4>
                  <p className="text-xs text-base-muted">{ent.connections} connections</p>
                </div>
                <div className="w-20">
                   <div className="h-1.5 w-full bg-base-elevated rounded-full overflow-hidden">
                     <div className="h-full rounded-full bg-base-accent" style={{ width: `${Math.min(ent.priority, 100)}%` }}></div>
                   </div>
                </div>
              </div>
            ))}
            {analytics && analytics.key_actors.length === 0 && <p className="text-sm text-base-muted">No people in this case's graph yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
