import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, ShieldCheck, ShieldAlert, Link2, Loader2 } from 'lucide-react';
import { useCase } from '../contexts/CaseContext';
import {
  getGlobalStats, getCaseAnalytics, getCaseGraph, getCaseCrossCaseLinks, verifyFullChain,
  GlobalStats, CaseAnalytics, CaseGraph, CrossCaseLink,
} from '../lib/api';
import { useReveal } from '../hooks/useReveal';

/** Counts up to `value` with a strong ease-out, once per change. */
function useCountUp(value: number | undefined, ms = 900) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === undefined) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setShown(value); return; }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 4))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Small deterministic force layout for the hero graph (no extra dependency). */
function layout(graph: CaseGraph, w: number, h: number) {
  const nodes = graph.nodes.slice(0, 40).map((n, i) => {
    const a = (i / Math.max(1, Math.min(graph.nodes.length, 40))) * Math.PI * 2;
    return { ...n, x: w / 2 + Math.cos(a) * w * 0.3, y: h / 2 + Math.sin(a) * h * 0.3, vx: 0, vy: 0 };
  });
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = graph.edges.filter(e => idx.has(e.from) && idx.has(e.to)).map(e => [idx.get(e.from)!, idx.get(e.to)!] as const);
  for (let it = 0; it < 220; it++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y;
        const d2 = Math.max(dx * dx + dy * dy, 25);
        const f = 900 / d2;
        nodes[i].vx += dx * f * 0.05; nodes[i].vy += dy * f * 0.05;
        nodes[j].vx -= dx * f * 0.05; nodes[j].vy -= dy * f * 0.05;
      }
    }
    for (const [a, b] of edges) {
      const dx = nodes[b].x - nodes[a].x, dy = nodes[b].y - nodes[a].y;
      nodes[a].vx += dx * 0.012; nodes[a].vy += dy * 0.012;
      nodes[b].vx -= dx * 0.012; nodes[b].vy -= dy * 0.012;
    }
    for (const n of nodes) {
      n.vx += (w / 2 - n.x) * 0.004; n.vy += (h / 2 - n.y) * 0.006;
      n.x = Math.min(w - 14, Math.max(14, n.x + n.vx)); n.y = Math.min(h - 14, Math.max(14, n.y + n.vy));
      n.vx *= 0.6; n.vy *= 0.6;
    }
  }
  const degree = new Map<number, number>();
  edges.forEach(([a, b]) => { degree.set(a, (degree.get(a) || 0) + 1); degree.set(b, (degree.get(b) || 0) + 1); });
  return { nodes: nodes.map((n, i) => ({ ...n, deg: degree.get(i) || 0 })), edges };
}

function HeroGraph({ graph }: { graph: CaseGraph | null }) {
  const W = 460, H = 230;
  const data = useMemo(() => (graph && graph.nodes.length ? layout(graph, W, H) : null), [graph]);
  if (!data) {
    return <div className="w-full max-w-[460px] h-[230px] flex items-center justify-center text-base-muted"><Loader2 className="w-5 h-5 animate-spin" /></div>;
  }
  const hub = data.nodes.reduce((best, n) => (n.deg > best.deg && n.group === 'person' ? n : best), data.nodes[0]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[460px] h-auto" role="img" aria-label="Network of the selected case">
      <g stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="1.2">
        {data.edges.map(([a, b], i) => (
          <line key={i} x1={data.nodes[a].x} y1={data.nodes[a].y} x2={data.nodes[b].x} y2={data.nodes[b].y} className={i % 3 === 0 ? 'flow' : undefined} />
        ))}
      </g>
      {data.nodes.map(n => {
        const r = n.group === 'person' ? 4 + Math.min(n.deg, 6) * 1.1 : 3.5;
        return (
          <g key={n.id}>
            {n.id === hub.id && <circle cx={n.x} cy={n.y} r={r + 2} fill="none" stroke="var(--accent)" className="ping-soft" />}
            <circle cx={n.x} cy={n.y} r={r} fill={n.group === 'person' ? 'var(--accent)' : 'var(--sand)'}>
              <title>{n.label}</title>
            </circle>
          </g>
        );
      })}
      <text x={Math.min(hub.x + 12, W - 110)} y={hub.y - 10} fontFamily="var(--font-mono)" fontSize="11" fill="var(--text)">{hub.label}</text>
    </svg>
  );
}

function Kpi({ label, value, note }: { label: string; value?: number; note: string }) {
  const n = useCountUp(value);
  return (
    <div className="lift bg-base-card border border-base-border rounded p-4 sm:p-5 flex flex-col gap-1.5">
      <span className="font-mono text-[11px] tracking-wider text-base-muted uppercase">{label}</span>
      <span className="font-mono text-3xl font-medium tabular-nums">{value === undefined ? '—' : n.toLocaleString('en-IN')}</span>
      <span className="text-xs text-base-text2">{note}</span>
    </div>
  );
}

const linkLabel: Record<string, string> = {
  SHARED_PERSON: 'Person', SHARED_PHONE: 'Phone', SHARED_VEHICLE: 'Vehicle', SHARED_ACCOUNT: 'Account', SHARED_LOCATION: 'Location',
};

export default function Dashboard() {
  const { selectedCaseId, selectedCase, cases } = useCase();
  const navigate = useNavigate();
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [analytics, setAnalytics] = useState<CaseAnalytics | null>(null);
  const [graph, setGraph] = useState<CaseGraph | null>(null);
  const [links, setLinks] = useState<CrossCaseLink[]>([]);
  const [chain, setChain] = useState<{ status: string; blocks_verified?: number } | null>(null);
  const revealRef = useReveal<HTMLDivElement>();

  useEffect(() => {
    getGlobalStats().then(setStats).catch(console.error);
    verifyFullChain().then(setChain).catch(() => setChain(null));
  }, []);

  useEffect(() => {
    if (!selectedCaseId) return;
    setAnalytics(null); setGraph(null); setLinks([]);
    getCaseAnalytics(selectedCaseId).then(setAnalytics).catch(console.error);
    getCaseGraph(selectedCaseId).then(setGraph).catch(console.error);
    getCaseCrossCaseLinks(selectedCaseId).then(r => setLinks(r)).catch(() => setLinks([]));
  }, [selectedCaseId]);

  const byType = useMemo(() => {
    const m = new Map<string, number>();
    cases.forEach(c => m.set(c.incident_type || 'Other', (m.get(c.incident_type || 'Other') || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [cases]);
  const maxType = byType[0]?.[1] || 1;

  const actors = (analytics?.key_actors || []).filter(a => a.type === 'person' || a.type === 'Person' || !a.type).slice(0, 5);
  const maxDeg = Math.max(...actors.map(a => a.degree), 0.0001);

  return (
    <div ref={revealRef} className="max-w-[1400px] mx-auto flex flex-col gap-5 pb-8">
      <section className="hero-wash dot-grid border border-base-border rounded p-6 sm:p-8 flex flex-wrap items-center gap-6 overflow-hidden">
        <div className="flex-[1_1_380px] flex flex-col gap-3 min-w-0">
          <span className="ink-tag self-start">Global intelligence overview</span>
          <h1 className="text-3xl sm:text-[34px] leading-tight font-semibold tracking-tight">
            {stats ? `${stats.total_investigations} investigations, one connected picture.` : 'Loading the case network…'}
          </h1>
          <p className="text-base-text2 max-w-xl">
            FIRs, call records, money trails, vehicles and social posts resolved into a knowledge graph per case
            {stats ? `, with ${stats.cross_case_links} links that cross case boundaries.` : '.'}
          </p>
          <div className="flex flex-wrap gap-2.5 mt-1">
            <button onClick={() => navigate('/network')} className="press inline-flex items-center gap-2 px-4 py-2.5 rounded bg-base-accent text-base-on-accent font-semibold text-sm hover:brightness-110">
              Open network graph <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => navigate('/copilot')} className="press inline-flex items-center gap-2 px-4 py-2.5 rounded border border-base-border-strong text-sm hover:border-base-accent bg-base-bg/40">
              <Bot className="w-4 h-4" /> Ask the copilot
            </button>
          </div>
        </div>
        <div className="flex-[0_1_460px] min-w-0 flex flex-col items-center">
          <HeroGraph graph={graph} />
          <span className="font-mono text-[11px] text-base-muted mt-1">{selectedCase ? `${selectedCase.case_id} · ${selectedCase.title}` : ''}</span>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 stagger">
        <Kpi label="Investigations" value={stats?.total_investigations} note="FIR-backed cases loaded" />
        <Kpi label="People resolved" value={stats?.total_people} note="after entity resolution" />
        <Kpi label="Evidence records" value={stats?.total_evidence_records} note="calls, money, vehicles, posts" />
        <Kpi label="Cross-case links" value={stats?.cross_case_links} note="shared people, phones, vehicles" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.25fr_1fr] gap-4">
        <section className="reveal bg-base-card border border-base-border rounded">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-base-border">
            <h2 className="text-[15px] font-semibold">Key actors in {selectedCaseId || 'this case'}</h2>
            <span className="font-mono text-[11px] text-base-muted">DEGREE CENTRALITY</span>
          </div>
          {!analytics && <div className="p-8 flex justify-center text-base-muted"><Loader2 className="w-5 h-5 animate-spin" /></div>}
          {analytics && actors.length === 0 && <p className="p-5 text-sm text-base-muted">No people resolved in this case yet.</p>}
          {actors.map(a => (
            <button
              key={a.id}
              onClick={() => navigate('/network')}
              className="w-full text-left grid grid-cols-[32px_1fr_minmax(80px,140px)_48px] items-center gap-3 px-5 py-3 border-b border-base-border last:border-b-0 hover:bg-base-elevated transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-base-accent/15 text-base-accent grid place-items-center text-[11px] font-semibold">
                {a.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '#'}
              </span>
              <span className="min-w-0">
                <span className="block font-medium truncate">{a.name}</span>
                <span className="block text-xs text-base-muted">{a.connections} connections · betweenness {a.betweenness.toFixed(3)}</span>
              </span>
              <span className="h-1.5 bg-base-sunken rounded-full overflow-hidden">
                <span className="block h-full bg-base-accent rounded-full transition-[width] duration-700 ease-out-strong" style={{ width: `${(a.degree / maxDeg) * 100}%` }} />
              </span>
              <span className="font-mono text-right text-sm">{a.degree.toFixed(3).replace(/^0/, '')}</span>
            </button>
          ))}
        </section>

        <section className="reveal bg-base-card border border-base-border rounded flex flex-col">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-base-border">
            <h2 className="text-[15px] font-semibold">Cross-case links</h2>
            <button onClick={() => navigate('/patterns')} className="text-sm text-base-accent hover:underline underline-offset-4">View patterns</button>
          </div>
          <div className="flex-1">
            {links.length === 0 && <p className="p-5 text-sm text-base-muted">No links from this case to other cases.</p>}
            {links.slice(0, 5).map((l, i) => (
              <div key={`${l.case_a}-${l.case_b}-${l.link_type}-${l.shared_value}-${i}`} className="flex gap-3 px-5 py-3 border-b border-base-border last:border-b-0 hover:bg-base-elevated transition-colors">
                <span className="shrink-0 self-start font-mono text-[11px] px-2 py-0.5 rounded-sm bg-base-sand/15 text-base-sand">{linkLabel[l.link_type] || l.link_type}</span>
                <span className="min-w-0">
                  <span className="block truncate">{l.shared_value}</span>
                  <span className="block font-mono text-xs text-base-muted">{l.case_a} ↔ {l.case_b}</span>
                </span>
                <Link2 className="w-4 h-4 text-base-muted ml-auto shrink-0 mt-0.5" />
              </div>
            ))}
          </div>
          <button onClick={() => navigate('/security')} className="flex items-center gap-2.5 px-5 py-3.5 border-t border-base-border text-sm text-base-text2 hover:bg-base-elevated transition-colors text-left">
            {chain?.status === 'TAMPERED'
              ? <><ShieldAlert className="w-4 h-4 text-base-critical" /> Evidence ledger failed verification</>
              : <><ShieldCheck className="w-4 h-4 text-base-success" /> Evidence ledger intact{chain?.blocks_verified !== undefined ? ` · ${chain.blocks_verified} blocks verified` : ''}</>}
          </button>
        </section>
      </div>

      <section className="reveal bg-base-card border border-base-border rounded">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-base-border">
          <h2 className="text-[15px] font-semibold">Cases by offence</h2>
          <span className="font-mono text-[11px] text-base-muted">{cases.length} CASES</span>
        </div>
        <div className="p-5 grid gap-3">
          {byType.map(([type, n]) => (
            <div key={type} className="grid grid-cols-[minmax(120px,200px)_1fr_40px] items-center gap-3 text-sm">
              <span className="truncate text-base-text2">{type}</span>
              <span className="h-2 bg-base-sunken rounded-full overflow-hidden">
                <span className="block h-full rounded-full bg-base-accent transition-[width] duration-700 ease-out-strong" style={{ width: `${(n / maxType) * 100}%` }} />
              </span>
              <span className="font-mono text-right">{n}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
