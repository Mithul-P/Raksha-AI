import React from 'react';
import { ShieldCheck, FileKey, AlertTriangle, Key } from 'lucide-react';

export default function Security() {
  const auditLogs = [
    { id: 'EV-882', time: '2026-08-30 10:42:22', user: 'Investigator A.', action: 'EVIDENCE_VERIFIED', hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', status: 'VALID' },
    { id: 'EV-883', time: '2026-08-30 09:15:10', user: 'System', action: 'HASH_GENERATED', hash: '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', status: 'VALID' },
    { id: 'EV-879', time: '2026-08-29 16:20:05', user: 'Analyst B.', action: 'INTEGRITY_VIOLATION', hash: 'MISMATCH_DETECTED', status: 'FAILED' },
    { id: 'EV-875', time: '2026-08-29 11:05:33', user: 'Investigator A.', action: 'REPORT_GENERATED', hash: 'f2d81a260dea8a100dd9224b123613bb01809228498f3992080a22eb28a50431', status: 'VALID' }
  ];

  return (
    <div className="h-full flex flex-col space-y-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-base-border pb-4">
        <div>
          <h2 className="text-lg font-semibold text-base-muted">Security & Audit Ledger</h2>
          <p className="text-sm text-base-muted mt-1">Immutable Chain of Custody & Evidence Integrity</p>
        </div>
        <button className="px-4 py-2 bg-base-critical/20 border border-base-critical/50 text-base-critical hover:bg-base-critical hover:text-base-text rounded-sm text-sm font-bold transition-colors flex items-center space-x-2">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Verify All Evidence</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 flex flex-col bg-base-bg border border-base-border rounded-lg overflow-hidden">
          <div className="p-4 border-b border-base-border bg-base-card">
            <h3 className="text-sm font-semibold text-base-muted">Immutable Ledger Status</h3>
          </div>
          <div className="flex-1 overflow-auto p-4">
            <div className="space-y-4">
              {auditLogs.map((log, i) => (
                <div key={i} className="p-4 bg-base-card border border-base-border rounded-sm flex items-start space-x-4">
                  <div className={`p-2 rounded-sm ${log.status === 'VALID' ? 'bg-base-success/20 text-base-success' : 'bg-base-critical/20 text-base-critical'}`}>
                    {log.status === 'VALID' ? <ShieldCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-base-text">{log.action}</span>
                      <span className="text-[9px] text-base-muted">{log.time}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm font-semibold text-base-muted">
                      <div>Evidence ID: <span className="text-base-text">{log.id}</span></div>
                      <div>User: <span className="text-base-text">{log.user}</span></div>
                    </div>
                    <div className="pt-2">
                      <p className="text-xs text-base-muted text-base-muted mb-1">SHA-256 Signature</p>
                      <p className={`text-sm truncate ${log.status === 'VALID' ? 'text-base-muted' : 'text-base-critical font-bold'}`}>{log.hash}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-base-card border border-base-border rounded-lg p-6 flex flex-col items-center text-center justify-center min-h-[200px]">
            <div className="w-16 h-16 rounded-full border-4 border-base-success/30 border-t-green-500 flex items-center justify-center mb-4">
              <ShieldCheck className="w-6 h-6 text-base-success" />
            </div>
            <h3 className="text-2xl font-bold text-base-text">1,203</h3>
            <p className="text-sm font-semibold text-base-muted mt-1">Verified Evidence Records</p>
          </div>

          <div className="bg-base-card border border-base-border rounded-lg p-6">
            <h3 className="text-sm font-semibold text-base-muted mb-4 border-b border-base-border pb-2">Access Controls</h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-base-muted">Investigator Auth</span>
                <span className="text-base-success font-bold">Active (MFA)</span>
              </div>
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-base-muted">API Rate Limiting</span>
                <span className="text-base-success font-bold">Enforced</span>
              </div>
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-base-muted">Ledger Synchronization</span>
                <span className="text-base-success font-bold">Synced</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
