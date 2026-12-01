import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, Loader2, RefreshCw, Link2, Fingerprint, History } from 'lucide-react';
import { API_BASE, getFullLedger, verifyFullChain, LedgerBlock } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface AuditEvent { timestamp: string; event_type: string; user_id: string | null; details: string }

const actionTone: Record<string, string> = {
  UPLOADED: 'text-base-accent bg-base-accent/12',
  VERIFIED: 'text-base-success bg-base-success/12',
  ACCESSED: 'text-base-text2 bg-base-sunken',
  ANALYZED: 'text-base-sand bg-base-sand/15',
  REPORT_GENERATED: 'text-base-sand bg-base-sand/15',
  MISMATCH_DETECTED: 'text-base-critical bg-base-critical/12',
};

function short(hash: string) {
  return hash ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : '—';
}

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function Security() {
  const { getToken } = useAuth();
  const [blocks, setBlocks] = useState<LedgerBlock[] | null>(null);
  const [chain, setChain] = useState<{ status: string; blocks_verified?: number; message?: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [l] = await Promise.all([getFullLedger().catch(() => null)]);
    setBlocks(l ? [...l.blocks].reverse() : []);
    fetch(API_BASE + '/api/audit/logs', { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.json() : []))
      .then(setAudit)
      .catch(() => setAudit([]));
  }, [getToken]);

  const verify = useCallback(async () => {
    setVerifying(true);
    try {
      // A short pause so the check reads as a deliberate action, not a flicker.
      const [res] = await Promise.all([verifyFullChain(), new Promise(r => setTimeout(r, 450))]);
      setChain(res);
    } catch {
      setChain({ status: 'ERROR', message: 'Could not reach the ledger.' });
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => { load(); verify(); }, [load, verify]);

  const intact = chain?.status === 'INTACT';

  return (
    <div className="max-w-[1400px] mx-auto flex flex-col gap-5 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="ink-tag">Chain of custody</span>
          <h1 className="text-2xl font-semibold tracking-tight mt-3">Evidence integrity ledger</h1>
          <p className="text-sm text-base-text2 mt-1 max-w-2xl">
            Every piece of evidence added through Raksha AI is fingerprinted with SHA-256 and appended to a hash chain.
            Each block includes the previous block's hash, so changing any past entry breaks every block after it.
          </p>
        </div>
        <button
          onClick={() => { verify(); load(); }}
          disabled={verifying}
          className="press inline-flex items-center gap-2 px-4 py-2.5 rounded bg-base-accent text-base-on-accent font-semibold text-sm hover:brightness-110 disabled:opacity-70"
        >
          {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Verify whole chain
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 stagger">
        <div className="lift bg-base-card border border-base-border rounded p-5 flex items-center gap-4">
          <span className={`w-11 h-11 rounded-full grid place-items-center ${intact ? 'bg-base-success/15 text-base-success' : chain ? 'bg-base-critical/15 text-base-critical' : 'bg-base-sunken text-base-muted'}`}>
            {verifying || !chain ? <Loader2 className="w-5 h-5 animate-spin" /> : intact ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </span>
          <div>
            <div className="font-mono text-[11px] tracking-wider text-base-muted">CHAIN STATUS</div>
            <div className="text-lg font-semibold" aria-live="polite">{verifying || !chain ? 'Checking…' : intact ? 'Intact' : chain.status === 'TAMPERED' ? 'Tampered' : 'Unavailable'}</div>
          </div>
        </div>
        <div className="lift bg-base-card border border-base-border rounded p-5">
          <div className="font-mono text-[11px] tracking-wider text-base-muted">BLOCKS ON CHAIN</div>
          <div className="font-mono text-3xl mt-1">{blocks ? blocks.length : '—'}</div>
        </div>
        <div className="lift bg-base-card border border-base-border rounded p-5">
          <div className="font-mono text-[11px] tracking-wider text-base-muted">EVIDENCE ITEMS</div>
          <div className="font-mono text-3xl mt-1">{blocks ? new Set(blocks.map(b => b.evidence_id)).size : '—'}</div>
        </div>
      </div>
      {chain && !intact && chain.message && <p className="text-sm text-base-critical">{chain.message}</p>}

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4">
        <section className="bg-base-card border border-base-border rounded">
          <div className="flex items-center gap-2 px-5 py-3.5 border-b border-base-border">
            <Link2 className="w-4 h-4 text-base-accent" />
            <h2 className="text-[15px] font-semibold">Ledger blocks</h2>
            <span className="ml-auto font-mono text-[11px] text-base-muted">NEWEST FIRST</span>
          </div>
          {!blocks && <div className="p-8 flex justify-center text-base-muted"><Loader2 className="w-5 h-5 animate-spin" /></div>}
          {blocks && blocks.length === 0 && (
            <p className="p-5 text-sm text-base-muted">No evidence has been added through the system yet. Upload a file on the Evidence or Cases page and it will appear here.</p>
          )}
          <ol className="stagger">
            {blocks?.map(b => (
              <li key={b.index} className="border-b border-base-border last:border-b-0">
                <button onClick={() => setOpen(open === b.index ? null : b.index)} aria-expanded={open === b.index} className="w-full text-left px-5 py-3 hover:bg-base-elevated transition-colors grid grid-cols-[44px_1fr_auto] gap-3 items-center">
                  <span className="font-mono text-xs text-base-muted">#{b.index}</span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className={`font-mono text-[10px] px-2 py-0.5 rounded-sm ${actionTone[b.action] || 'bg-base-sunken text-base-text2'}`}>{b.action.replace('_', ' ')}</span>
                      <span className="font-mono text-sm">{b.evidence_id}</span>
                      <span className="text-xs text-base-muted">{b.source_type.replace('_', ' ').toLowerCase()}</span>
                    </span>
                    <span className="block font-mono text-[11px] text-base-muted mt-0.5 truncate">block {short(b.block_hash)}</span>
                  </span>
                  <span className="text-xs text-base-muted whitespace-nowrap">{when(b.timestamp)}</span>
                </button>
                {open === b.index && (
                  <div className="px-5 pb-4 grid gap-2 text-xs animate-fade">
                    {[
                      ['Content SHA-256', b.content_hash],
                      ['Previous block', b.previous_hash],
                      ['This block', b.block_hash],
                    ].map(([k, v]) => (
                      <div key={k} className="grid sm:grid-cols-[130px_1fr] gap-1">
                        <span className="text-base-muted flex items-center gap-1.5"><Fingerprint className="w-3.5 h-3.5" />{k}</span>
                        <code className="font-mono break-all text-base-text2">{v}</code>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-base-card border border-base-border rounded self-start">
          <div className="flex items-center gap-2 px-5 py-3.5 border-b border-base-border">
            <History className="w-4 h-4 text-base-accent" />
            <h2 className="text-[15px] font-semibold">Access log</h2>
          </div>
          {audit.length === 0 && <p className="p-5 text-sm text-base-muted">No sign-ins or account changes recorded since the server started.</p>}
          <ul className="max-h-[520px] overflow-y-auto">
            {audit.slice(0, 40).map((e, i) => (
              <li key={`${e.timestamp}-${i}`} className="px-5 py-3 border-b border-base-border last:border-b-0">
                <div className="flex items-center justify-between gap-3">
                  <span className={`font-mono text-[11px] ${e.event_type.includes('FAIL') || e.event_type.includes('LOCK') ? 'text-base-critical' : 'text-base-text'}`}>{e.event_type}</span>
                  <span className="text-[11px] text-base-muted">{when(e.timestamp)}</span>
                </div>
                <div className="text-xs text-base-text2 mt-0.5">{e.details} <span className="text-base-muted font-mono">· {e.user_id}</span></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
