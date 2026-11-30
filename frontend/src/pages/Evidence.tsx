import React, { useEffect, useState } from 'react';
import { Database, FileText, ChevronRight, Loader2, ShieldCheck, ShieldAlert, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCase } from '../contexts/CaseContext';
import { getCaseRecords, getCaseLedger, verifyStoredEvidence, CaseRecord, LedgerBlock, VerifyResult } from '../lib/api';

export default function Evidence() {
  const { selectedCaseId, selectedCase } = useCase();
  const [records, setRecords] = useState<CaseRecord[]>([]);
  const [ledgerByRecord, setLedgerByRecord] = useState<Record<string, LedgerBlock>>({});
  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyResult>>({});
  const [verifying, setVerifying] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!selectedCaseId) { setRecords([]); setLedgerByRecord({}); return; }
    setIsLoading(true);
    setVerifyResults({});
    Promise.all([getCaseRecords(selectedCaseId), getCaseLedger(selectedCaseId)])
      .then(([recs, blocks]) => {
        setRecords(recs);
        // latest ledger block per evidence_id (an item can have multiple
        // custody events -- UPLOADED, VERIFIED, etc. -- keep the most recent)
        const byRecord: Record<string, LedgerBlock> = {};
        blocks.forEach(b => { byRecord[b.evidence_id] = b; });
        setLedgerByRecord(byRecord);
      })
      .catch(err => console.error(err))
      .finally(() => setIsLoading(false));
  }, [selectedCaseId]);

  const handleVerify = async (recordId: string) => {
    if (!selectedCaseId) return;
    setVerifying(recordId);
    try {
      const result = await verifyStoredEvidence(selectedCaseId, recordId);
      setVerifyResults(prev => ({ ...prev, [recordId]: result }));
    } catch (err) {
      console.error(err);
    } finally {
      setVerifying(null);
    }
  };

  if (!selectedCaseId) {
    return <div className="h-full flex items-center justify-center text-base-muted text-sm">Select a case from the top bar to view its evidence.</div>;
  }

  return (
    <div className="h-full flex flex-col space-y-6">
      <div className="flex items-center justify-between border-b border-base-border pb-4">
        <div>
          <h2 className="text-lg font-semibold text-base-muted">Evidence Repository</h2>
          <p className="text-sm text-base-muted mt-1">{selectedCase?.case_id} — {records.length} record(s), {Object.keys(ledgerByRecord).length} on the integrity ledger</p>
        </div>
        <button
          onClick={() => navigate('/cases')}
          className="px-4 py-2 bg-base-card border border-base-border text-base-text hover:bg-base-elevated rounded-sm text-sm font-bold transition-colors flex items-center space-x-2"
        >
          <Database className="w-3.5 h-3.5" />
          <span>Upload Evidence</span>
        </button>
      </div>

      <div className="flex-1 bg-base-bg border border-base-border rounded-lg overflow-hidden flex flex-col">
        <div className="p-4 border-b border-base-border bg-base-card">
          <div className="grid grid-cols-7 gap-4 text-xs text-base-muted">
            <div className="col-span-2">Record ID & Type</div>
            <div>Date</div>
            <div className="col-span-2">Preview</div>
            <div className="col-span-2">Integrity (SHA-256)</div>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-2">
          {isLoading && <div className="flex items-center gap-2 text-sm text-base-muted"><Loader2 className="w-4 h-4 animate-spin" /> Loading records…</div>}
          {!isLoading && records.length === 0 && <p className="text-sm text-base-muted p-4">No evidence records in this case yet.</p>}
          {records.map((doc) => {
            const block = ledgerByRecord[doc.record_id];
            const verification = verifyResults[doc.record_id];
            return (
              <div key={doc.record_id} className="bg-base-card border border-base-border rounded-sm hover:bg-base-elevated transition-colors">
                <div
                  onClick={() => setExpanded(expanded === doc.record_id ? null : doc.record_id)}
                  className="grid grid-cols-7 gap-4 items-start p-3 cursor-pointer group"
                >
                  <div className="col-span-2 flex items-center space-x-3">
                    <FileText className="w-4 h-4 text-base-muted" />
                    <div>
                      <div className="text-sm font-bold text-base-text">{doc.record_id}</div>
                      <div className="text-[9px] text-base-muted mt-0.5">{doc.source_type}</div>
                    </div>
                  </div>
                  <div className="text-sm text-base-muted">{doc.date}</div>
                  <div className="col-span-2 text-sm text-base-muted">
                    <p className={expanded === doc.record_id ? '' : 'truncate'}>{doc.raw_text}</p>
                  </div>
                  <div className="col-span-2" onClick={e => e.stopPropagation()}>
                    {!block && (
                      <span className="text-[10px] text-base-muted">Pre-existing case file — not on integrity ledger</span>
                    )}
                    {block && (
                      <div className="space-y-1">
                        <div className="text-[9px] font-mono text-base-muted truncate" title={block.content_hash}>
                          {block.content_hash.slice(0, 20)}…
                        </div>
                        {!verification && (
                          <button
                            onClick={() => handleVerify(doc.record_id)}
                            disabled={verifying === doc.record_id}
                            className="text-[10px] font-bold text-base-accent hover:underline flex items-center gap-1"
                          >
                            {verifying === doc.record_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Shield className="w-3 h-3" />}
                            Verify integrity
                          </button>
                        )}
                        {verification && verification.status === 'VERIFIED' && (
                          <span className="text-[10px] font-bold text-base-success flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Integrity Verified</span>
                        )}
                        {verification && verification.status === 'MISMATCH' && (
                          <span className="text-[10px] font-bold text-base-critical flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> Hash Mismatch — Review Required</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
