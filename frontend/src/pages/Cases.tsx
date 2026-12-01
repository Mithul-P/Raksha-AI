import React, { useState } from 'react';
import { Upload, FileText, Database, Shield, CheckCircle, AlertCircle, Loader2, Users, Plus, X } from 'lucide-react';
import { useCase } from '../contexts/CaseContext';
import { createCase, uploadEvidenceFile } from '../lib/api';

const SOURCE_TYPES = [
  { value: 'FIR', label: 'FIR / Police Report' },
  { value: 'CDR', label: 'Call Detail Records (CDR)' },
  { value: 'FINANCIAL', label: 'Financial Transaction Records' },
  { value: 'SURVEILLANCE', label: 'Surveillance Report' },
  { value: 'SOCIAL_MEDIA', label: 'Social Media Intelligence' },
  { value: 'OTHER', label: 'Other / Unclassified Evidence' },
];

export default function Cases() {
  const { cases, selectedCaseId, selectedCase, selectCase, refreshCases } = useCase();
  const [file, setFile] = useState<File | null>(null);
  const [sourceType, setSourceType] = useState('FIR');
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'completed' | 'error'>('idle');
  const [result, setResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const [showNewCaseModal, setShowNewCaseModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newStation, setNewStation] = useState('');
  const [newIncidentType, setNewIncidentType] = useState('');
  const [creating, setCreating] = useState(false);

  const acceptFile = (f: File) => {
    setFile(f);
    setUploadState('idle');
    setResult(null);
    setErrorMsg(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      acceptFile(e.target.files[0]);
    }
  };

  // Real drag-and-drop -- the original zone said "drag & drop" but had
  // no actual drag event handlers wired up, so dropping a file did
  // nothing. These three handlers make it genuinely work: dragOver must
  // call preventDefault() or the browser blocks the drop entirely.
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(true);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      acceptFile(e.dataTransfer.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file || !selectedCaseId) return;
    setUploadState('uploading');
    setErrorMsg(null);
    try {
      const data = await uploadEvidenceFile(selectedCaseId, file, sourceType);
      setResult(data);
      setUploadState('completed');
      await refreshCases();
    } catch (err: any) {
      setErrorMsg(err.message || 'Upload failed');
      setUploadState('error');
    }
  };

  const handleCreateCase = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const res = await createCase({
        title: newTitle, description: newDesc, police_station: newStation, incident_type: newIncidentType,
      });
      await refreshCases();
      selectCase(res.case.case_id);
      setShowNewCaseModal(false);
      setNewTitle(''); setNewDesc(''); setNewStation(''); setNewIncidentType('');
    } catch (err) {
      console.error(err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 h-full overflow-y-auto pb-10">
      <div className="flex items-center justify-between border-b border-base-border pb-4 mb-6">
        <div>
          <h2 className="text-lg font-semibold text-base-muted">Data Ingestion</h2>
          <p className="text-sm text-base-muted mt-1">Upload evidence into an existing case, or create a new one</p>
        </div>
        <button
          onClick={() => setShowNewCaseModal(true)}
          className="px-4 py-2 bg-base-accent hover:brightness-110 text-base-on-accent rounded-sm text-sm font-bold transition-colors flex items-center space-x-2"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Case</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-base-card border border-base-border rounded p-6">
            <h3 className="text-sm font-semibold text-base-muted mb-4 border-b border-base-border pb-2">
              Upload Evidence {selectedCase ? `to ${selectedCase.case_id}` : ''}
            </h3>

            {!selectedCaseId && (
              <p className="text-sm text-base-warning mb-4">Select a case from the top bar first.</p>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-base-muted mb-1">Evidence Type</label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value)}
                  className="w-full bg-base-card border border-base-border rounded-sm px-4 py-2.5 text-xs text-base-text focus:outline-none focus:border-base-accent"
                >
                  {SOURCE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-base-muted mb-1">Evidence File</label>
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`border border-dashed rounded p-8 text-center transition-colors bg-base-card ${isDragActive ? 'border-base-accent bg-base-elevated' : 'border-base-border hover:border-white/40'}`}
                >
                  <input type="file" id="file-upload" className="hidden" onChange={handleFileChange} />
                  <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                    <Upload className="w-8 h-8 text-base-muted mb-3" />
                    <span className="text-xs text-base-text font-medium">{file ? file.name : isDragActive ? 'Drop the file here' : 'Click to select file or drag & drop'}</span>
                    <span className="text-sm text-base-muted mt-1">Any file type accepted — TXT/PDF/DOCX/CSV/JSON/XLSX get full text &amp; entity extraction; other types are still hashed and registered for chain-of-custody</span>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleUpload}
                  disabled={!file || !selectedCaseId || uploadState === 'uploading'}
                  className="w-full py-2.5 bg-base-accent hover:brightness-110 disabled:bg-base-elevated disabled:text-base-muted disabled:hover:brightness-100 text-base-on-accent rounded-sm text-sm font-bold transition-colors flex justify-center items-center space-x-2"
                >
                  {uploadState === 'idle' ? (
                    <><Database className="w-4 h-4" /><span>Process Evidence</span></>
                  ) : uploadState === 'completed' ? (
                    <><CheckCircle className="w-4 h-4" /><span>Processing Complete</span></>
                  ) : uploadState === 'error' ? (
                    <><AlertCircle className="w-4 h-4" /><span>Processing Failed</span></>
                  ) : (
                    <><Loader2 className="w-4 h-4 animate-spin" /><span>Processing…</span></>
                  )}
                </button>
              </div>
            </div>
          </div>

          {uploadState === 'error' && errorMsg && (
            <div className="p-4 bg-base-critical/10 border border-base-critical/30 rounded-sm text-sm text-base-critical">
              {errorMsg}
            </div>
          )}

          {uploadState === 'completed' && result && (
            <div className="bg-base-bg border border-base-border rounded p-6">
              <div className="flex items-center space-x-2 mb-2">
                <CheckCircle className="w-4 h-4 text-base-success" />
                <h4 className="text-sm font-bold text-base-success">Processing Success</h4>
              </div>
              <p className="text-sm text-base-text/80 mb-2">{result.message}</p>
              <ul className="text-sm text-green-200/70 space-y-2 pl-6 list-disc">
                {result.evidence.map((ev: any) => (
                  <li key={ev.record_id}>
                    {ev.record_id}: {ev.mentioned_names?.length || 0} name(s), {ev.mentioned_phones?.length || 0} phone(s), {ev.mentioned_vehicles?.length || 0} vehicle(s) extracted
                    {ev._preprocessing_report?.length > 0 && ` — ${ev._preprocessing_report.join('; ')}`}
                    {ev.sha256 && (
                      <div className="text-[10px] text-base-accent font-mono mt-0.5">SHA-256: {ev.sha256} — registered on integrity ledger (block #{ev.ledger_block_index})</div>
                    )}
                  </li>
                ))}
              </ul>
              {result.new_cross_case_links?.length > 0 && (
                <p className="text-sm text-base-warning mt-2">{result.new_cross_case_links.length} cross-case link(s) now involve this case.</p>
              )}
            </div>
          )}

          <div className="bg-base-card border border-base-border rounded p-6 flex flex-col">
            <div className="flex items-center space-x-2 mb-3 text-base-critical">
              <Shield className="w-4 h-4" />
              <h3 className="text-sm font-bold">Preprocessing &amp; Integrity Pipeline</h3>
            </div>
            <p className="text-sm text-base-muted leading-relaxed">
              Every upload is cleaned and normalized (text encoding, phone/vehicle validation, name normalization)
              before extraction and entity resolution run. Every evidence item is also SHA-256 hashed and registered
              on a tamper-evident hash chain — a prototype stand-in for a permissioned blockchain (e.g. Hyperledger
              Fabric), where any later edit to the stored record would break the chain and be detectable.
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-base-card border border-base-border rounded p-6">
            <h3 className="text-sm font-semibold text-base-muted mb-4 border-b border-base-border pb-2">All Cases ({cases.length})</h3>
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {cases.map(c => (
                <div
                  key={c.case_id}
                  onClick={() => selectCase(c.case_id)}
                  className={`p-3 bg-base-card border cursor-pointer transition-colors ${c.case_id === selectedCaseId ? 'border-base-critical bg-base-elevated' : 'border-base-border hover:bg-base-elevated'}`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-sm font-bold text-base-text">{c.case_id}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-sm font-bold tracking-widest ${c.source === 'manual' ? 'bg-base-accent/20 text-base-accent' : 'bg-base-success/20 text-base-success'}`}>
                      {c.source === 'manual' ? 'NEW' : c.status}
                    </span>
                  </div>
                  <p className="text-sm text-base-muted mt-1 line-clamp-2">{c.title}</p>
                  <div className="flex items-center space-x-3 mt-3 text-[9px] text-base-muted">
                    <span className="flex items-center space-x-1"><FileText className="w-3 h-3" /> <span>{c.record_count} Docs</span></span>
                    <span className="flex items-center space-x-1"><Users className="w-3 h-3" /> <span>{c.person_count} Entities</span></span>
                    {c.review_count > 0 && <span className="text-base-warning font-bold">{c.review_count} in review</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showNewCaseModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowNewCaseModal(false)}>
          <div className="bg-base-card border border-base-border rounded p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-base-text">Create New Case</h3>
              <button onClick={() => setShowNewCaseModal(false)} className="text-base-muted hover:text-base-text"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-base-muted mb-1">Title</label>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} className="w-full bg-base-bg border border-base-border rounded-sm px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent" placeholder="e.g. Suspected extortion near Marina Beach" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-base-muted mb-1">Description</label>
                <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)} rows={3} className="w-full bg-base-bg border border-base-border rounded-sm px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-base-muted mb-1">Police Station</label>
                <input value={newStation} onChange={e => setNewStation(e.target.value)} className="w-full bg-base-bg border border-base-border rounded-sm px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-base-muted mb-1">Incident Type</label>
                <input value={newIncidentType} onChange={e => setNewIncidentType(e.target.value)} className="w-full bg-base-bg border border-base-border rounded-sm px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent" placeholder="e.g. Extortion, Robbery" />
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-4">
              <button onClick={() => setShowNewCaseModal(false)} className="px-4 py-2 text-sm text-base-muted hover:text-base-text">Cancel</button>
              <button
                onClick={handleCreateCase}
                disabled={!newTitle.trim() || creating}
                className="px-4 py-2 bg-base-accent hover:brightness-110 disabled:opacity-50 text-base-on-accent rounded-sm text-sm font-bold transition-colors flex items-center space-x-2"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Case</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
