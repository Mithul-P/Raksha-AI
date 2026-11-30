import React, { useEffect, useState } from 'react';
import { Activity, Network, ShieldAlert, ArrowLeft, FileText, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCase } from '../contexts/CaseContext';
import { getCasePatterns, getCaseAnalytics, AnalyticsPattern, CaseAnalytics } from '../lib/api';

export default function Patterns() {
  const { selectedCaseId, selectedCase } = useCase();
  const [patterns, setPatterns] = useState<AnalyticsPattern[]>([]);
  const [analytics, setAnalytics] = useState<CaseAnalytics | null>(null);
  const [selectedPattern, setSelectedPattern] = useState<AnalyticsPattern | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!selectedCaseId) { setPatterns([]); setAnalytics(null); return; }
    setIsLoading(true);
    setSelectedPattern(null);
    Promise.all([getCasePatterns(selectedCaseId), getCaseAnalytics(selectedCaseId)])
      .then(([p, a]) => { setPatterns(p); setAnalytics(a); })
      .catch(err => console.error(err))
      .finally(() => setIsLoading(false));
  }, [selectedCaseId]);

  if (!selectedCaseId) {
    return <div className="h-full flex items-center justify-center text-base-muted text-sm">Select a case from the top bar to view its patterns.</div>;
  }

  if (selectedPattern) {
    return <PatternDetail pattern={selectedPattern} analytics={analytics} onBack={() => setSelectedPattern(null)} />;
  }

  return (
    <div className="h-full flex flex-col space-y-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-base-border pb-4">
        <div>
          <h2 className="text-xl font-black text-base-text uppercase tracking-widest">Pattern Analysis</h2>
          <p className="text-sm text-base-muted mt-1">{selectedCase?.case_id} — real high-connectivity hubs (networkx degree centrality) + real cross-case links</p>
        </div>
      </div>

      {isLoading && <div className="flex items-center gap-2 text-sm text-base-muted"><Loader2 className="w-4 h-4 animate-spin" /> Computing patterns…</div>}
      {!isLoading && patterns.length === 0 && (
        <p className="text-sm text-base-muted">No unusual patterns detected in this case yet — this genuinely means the graph is currently below the threshold for a flagged hub, and no cross-case links exist.</p>
      )}

      <div className="flex-1 overflow-auto grid grid-cols-1 md:grid-cols-2 gap-6 pb-6">
        {patterns.map((pattern) => (
          <div key={pattern.id} className="bg-base-bg border border-base-border rounded flex flex-col shadow-sm">
            <div className={`p-4 border-t-4 ${pattern.severity === 'high' ? 'border-t-base-critical' : 'border-t-base-warning'} bg-base-card border-b border-base-border flex justify-between items-center`}>
              <div className="flex items-center space-x-3">
                <Activity className={`w-5 h-5 ${pattern.severity === 'high' ? 'text-base-critical' : 'text-base-warning'}`} />
                <div>
                  <p className="text-[10px] text-base-muted uppercase font-bold tracking-widest">{pattern.id}</p>
                  <h3 className="text-sm font-bold text-base-text">{pattern.type}</h3>
                </div>
              </div>
              <span className={`text-[10px] font-bold tracking-widest px-2 py-1 rounded-sm uppercase ${pattern.severity === 'high' ? 'bg-base-critical/20 text-base-critical border border-base-critical/30' : 'bg-base-warning/20 text-base-warning border border-base-warning/30'}`}>
                {pattern.severity}
              </span>
            </div>

            <div className="p-6 space-y-5 flex-1">
              <div className="flex justify-between items-center bg-base-elevated p-3 rounded border border-base-border">
                <div className="text-center px-3">
                  <p className="text-[10px] text-base-muted uppercase font-bold mb-1">Entities</p>
                  <p className="text-lg font-black text-base-text">{pattern.entities.length}</p>
                </div>
                {pattern.connections !== undefined && (
                  <div className="text-center px-3 border-l border-base-border">
                    <p className="text-[10px] text-base-muted uppercase font-bold mb-1">Connections</p>
                    <p className="text-lg font-black text-base-text">{pattern.connections}</p>
                  </div>
                )}
                <div className="text-center px-3 border-l border-base-border">
                  <p className="text-[10px] text-base-muted uppercase font-bold mb-1">Confidence</p>
                  <p className={`text-lg font-black ${pattern.confidence > 90 ? 'text-base-success' : 'text-base-warning'}`}>{pattern.confidence}%</p>
                </div>
              </div>

              <div>
                <p className="text-[10px] text-base-muted uppercase font-bold mb-1">Observation</p>
                <p className="text-sm text-base-text leading-relaxed bg-base-card p-3 rounded-sm border border-base-border">{pattern.observation}</p>
              </div>

              <div>
                <p className="text-[10px] text-base-muted uppercase font-bold mb-2">Involved Entities</p>
                <div className="flex flex-wrap gap-2">
                  {pattern.entities.map(ent => (
                    <span key={ent} className="text-xs bg-base-elevated border border-base-border px-2 py-1 rounded-sm text-base-muted flex items-center space-x-1">
                      <Network className="w-3 h-3 text-base-muted" /> <span>{ent}</span>
                    </span>
                  ))}
                </div>
              </div>

              {pattern.related_cases && pattern.related_cases.length > 0 && (
                <div>
                  <p className="text-[10px] text-base-muted uppercase font-bold mb-2">Related Cases</p>
                  <div className="flex flex-wrap gap-2">
                    {pattern.related_cases.map(c => (
                      <span key={c} className="text-xs bg-base-critical/10 border border-base-critical/30 px-2 py-1 rounded-sm text-base-critical font-bold">{c}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-base-border bg-base-card">
              <button
                onClick={() => setSelectedPattern(pattern)}
                className="w-full py-3 bg-base-critical hover:bg-red-600 text-white text-sm font-bold tracking-widest uppercase rounded transition-colors flex items-center justify-center space-x-2 shadow-sm"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>View Full Context</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PatternDetail({ pattern, analytics, onBack }: { pattern: AnalyticsPattern, analytics: CaseAnalytics | null, onBack: () => void }) {
  const navigate = useNavigate();
  const actor = analytics?.key_actors.find(a => pattern.entities.includes(a.name));

  return (
    <div className="h-full flex flex-col overflow-hidden bg-base-bg">
      <div className="flex items-center justify-between border-b border-base-border pb-4 shrink-0">
        <div className="flex items-center space-x-4">
          <button onClick={onBack} className="text-base-muted hover:text-base-text transition-colors flex items-center">
            <ArrowLeft className="w-5 h-5 mr-1" />
            <span className="text-sm font-semibold uppercase tracking-widest">Back</span>
          </button>
          <div className="h-5 w-px bg-base-border"></div>
          <h2 className="text-lg font-black text-base-text uppercase tracking-widest flex items-center">
            <Activity className="w-5 h-5 text-base-critical mr-2" />
            {pattern.id} — {pattern.type}
          </h2>
        </div>
        <button
          onClick={() => navigate('/report')}
          className="px-3 py-1.5 bg-base-critical text-white hover:bg-red-600 text-xs font-bold rounded uppercase shadow-sm flex items-center space-x-2"
        >
          <FileText className="w-4 h-4" /> <span>Generate Report</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto mt-4 space-y-6 max-w-3xl">
        <section className="bg-base-card border border-base-border rounded p-4">
          <h3 className="text-xs font-black text-base-text uppercase tracking-widest mb-4 border-b border-base-border pb-2">Pattern Summary</h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-base-muted">Confidence:</span> <span className="font-bold text-base-success">{pattern.confidence}%</span></div>
            <div className="flex justify-between"><span className="text-base-muted">Severity:</span> <span className="font-bold text-base-critical uppercase">{pattern.severity}</span></div>
            <div className="flex justify-between"><span className="text-base-muted">Entities:</span> <span className="font-bold">{pattern.entities.join(', ')}</span></div>
            {pattern.related_cases && (
              <div className="flex justify-between"><span className="text-base-muted">Related cases:</span> <span className="font-bold">{pattern.related_cases.join(', ')}</span></div>
            )}
          </div>
        </section>

        <section className="bg-base-card border border-base-border rounded p-4">
          <h3 className="text-xs font-black text-base-text uppercase tracking-widest mb-3 border-b border-base-border pb-2">Observation</h3>
          <p className="text-sm text-base-text leading-relaxed">{pattern.observation}</p>
        </section>

        {actor && (
          <section className="bg-base-card border border-base-border rounded p-4">
            <h3 className="text-xs font-black text-base-text uppercase tracking-widest mb-3 border-b border-base-border pb-2">Real Centrality Metrics (networkx)</h3>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="bg-base-elevated p-3 rounded">
                <p className="text-base-muted uppercase font-bold text-[10px]">Degree centrality</p>
                <p className="font-bold text-lg">{actor.degree}</p>
              </div>
              <div className="bg-base-elevated p-3 rounded">
                <p className="text-base-muted uppercase font-bold text-[10px]">Betweenness</p>
                <p className="font-bold text-lg">{actor.betweenness}</p>
              </div>
              <div className="bg-base-elevated p-3 rounded">
                <p className="text-base-muted uppercase font-bold text-[10px]">Connections</p>
                <p className="font-bold text-lg">{actor.connections}</p>
              </div>
            </div>
          </section>
        )}

        <p className="text-xs text-base-muted italic">
          This system deliberately uses explainable graph algorithms (networkx degree/betweenness centrality,
          greedy-modularity community detection) rather than an opaque deep-learning model — every number above
          is traceable to a specific computation on this case's real graph.
        </p>
      </div>
    </div>
  );
}
