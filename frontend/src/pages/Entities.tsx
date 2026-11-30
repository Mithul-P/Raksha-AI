import React, { useEffect, useState } from 'react';
import { Search, Filter, ChevronRight, Loader2 } from 'lucide-react';
import { useCase } from '../contexts/CaseContext';
import { getCaseEntities, getCasePersonDetail, CaseEntity } from '../lib/api';

export default function Entities() {
  const { selectedCaseId, selectedCase } = useCase();
  const [entities, setEntities] = useState<CaseEntity[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<CaseEntity | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!selectedCaseId) { setEntities([]); return; }
    setIsLoading(true);
    setSelectedEntity(null);
    setDetail(null);
    getCaseEntities(selectedCaseId)
      .then(setEntities)
      .catch(err => console.error("Error fetching entities:", err))
      .finally(() => setIsLoading(false));
  }, [selectedCaseId]);

  useEffect(() => {
    if (!selectedEntity || !selectedCaseId) { setDetail(null); return; }
    const localId = selectedEntity.id.replace(/^PERSON_/, '');
    getCasePersonDetail(selectedCaseId, localId).then(setDetail).catch(() => setDetail(null));
  }, [selectedEntity, selectedCaseId]);

  const filtered = entities.filter(e => e.name.toLowerCase().includes(search.toLowerCase()));

  if (!selectedCaseId) {
    return <div className="h-full flex items-center justify-center text-base-muted text-sm">Select a case from the top bar to view its entities.</div>;
  }

  return (
    <div className="flex h-full space-x-6">
      <div className={`flex-1 flex flex-col bg-base-bg border border-base-border rounded-lg overflow-hidden transition-all ${selectedEntity ? 'w-2/3' : 'w-full'}`}>
        <div className="p-4 border-b border-base-border bg-base-card flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-base-muted">Entity Intelligence</h2>
            <p className="text-sm text-base-muted mt-1">{selectedCase?.case_id} — real entities resolved into this case's graph</p>
          </div>
          <div className="flex space-x-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-base-muted" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="SEARCH ENTITIES..."
                className="bg-base-card border border-base-border text-sm text-base-text rounded-sm pl-7 pr-3 py-1.5 focus:outline-none focus:border-base-critical tracking-widest"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {isLoading && <div className="flex items-center gap-2 text-sm text-base-muted"><Loader2 className="w-4 h-4 animate-spin" /> Loading entities…</div>}
          {!isLoading && filtered.length === 0 && <p className="text-sm text-base-muted">No entities resolved yet for this case.</p>}
          {!isLoading && filtered.length > 0 && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs text-base-muted border-b border-base-border">
                  <th className="pb-3 font-normal">Entity</th>
                  <th className="pb-3 font-normal">Type</th>
                  <th className="pb-3 font-normal">Connections</th>
                  <th className="pb-3 font-normal">Records</th>
                  <th className="pb-3 font-normal">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(entity => (
                  <tr
                    key={entity.id}
                    className={`border-b border-base-border hover:bg-base-card cursor-pointer transition-colors ${selectedEntity?.id === entity.id ? 'bg-base-elevated' : ''}`}
                    onClick={() => setSelectedEntity(entity)}
                  >
                    <td className="py-3 text-xs text-base-text font-medium">{entity.name}</td>
                    <td className="py-3">
                      <span className="text-[9px] font-bold tracking-widest px-2 py-0.5 rounded-sm bg-base-critical/20 text-base-critical">
                        {entity.type}
                      </span>
                    </td>
                    <td className="py-3 text-sm text-base-text">{entity.connections}</td>
                    <td className="py-3 text-sm text-base-text">{entity.records}</td>
                    <td className="py-3 text-sm text-base-accent font-bold flex items-center">Profile <ChevronRight className="w-3 h-3 ml-1" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedEntity && (
        <div className="w-1/3 bg-base-bg border border-base-border rounded-lg overflow-y-auto flex flex-col">
          <div className="p-6 border-b border-base-border bg-base-card relative">
            <button onClick={() => setSelectedEntity(null)} className="absolute top-4 right-4 text-base-muted hover:text-base-text text-[9px] font-bold">CLOSE ✕</button>
            <h2 className="text-sm font-semibold text-base-muted mb-4 border-b border-base-border pb-2">Entity Insight</h2>

            <div className="flex gap-4 items-start mb-6">
              <div className="w-16 h-16 bg-base-card rounded-sm overflow-hidden flex items-center justify-center border border-base-border">
                <span className="text-sm font-semibold text-base-text/20">{selectedEntity.name.slice(0, 2).toUpperCase()}</span>
              </div>
              <div>
                <p className="text-sm font-bold text-base-text">{selectedEntity.name}</p>
                <p className="text-sm text-base-muted mt-1">ID: {selectedEntity.id}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-base-muted mb-1">Connections</p>
                <p className="text-lg font-semibold text-base-text">{selectedEntity.connections}</p>
              </div>
              <div>
                <p className="text-xs text-base-muted mb-1">Evidence Records</p>
                <p className="text-lg font-semibold text-base-text">{selectedEntity.records}</p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {!detail && <div className="flex items-center gap-2 text-sm text-base-muted"><Loader2 className="w-4 h-4 animate-spin" /> Loading profile…</div>}

            {detail && (
              <>
                {(detail.aliases?.length > 0 || detail.phone_numbers?.length > 0 || detail.vehicle_plates?.length > 0) && (
                  <div>
                    <h3 className="text-sm font-semibold text-base-muted mb-3 border-b border-base-border pb-2">Identifiers</h3>
                    <div className="space-y-1 text-sm text-base-text">
                      {detail.aliases?.length > 0 && <div><span className="text-base-muted">Aliases: </span>{detail.aliases.join(', ')}</div>}
                      {detail.phone_numbers?.length > 0 && <div><span className="text-base-muted">Phones: </span>{detail.phone_numbers.join(', ')}</div>}
                      {detail.vehicle_plates?.length > 0 && <div><span className="text-base-muted">Vehicles: </span>{detail.vehicle_plates.join(', ')}</div>}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-base-muted mb-3 border-b border-base-border pb-2">Prior Records ({detail.prior_records?.length || 0})</h3>
                  <div className="space-y-2">
                    {(detail.prior_records || []).map((rec: any, i: number) => (
                      <div key={i} className="p-2 bg-base-card border-l-2 border-base-critical flex justify-between items-center">
                        <span className="text-sm font-semibold text-base-text">{rec.case_id}</span>
                        <span className="text-sm text-base-critical">{rec.relationship}</span>
                      </div>
                    ))}
                    {(!detail.prior_records || detail.prior_records.length === 0) && <p className="text-sm text-base-muted">None yet.</p>}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-base-muted mb-3 border-b border-base-border pb-2">Direct Associates ({detail.direct_associates?.length || 0})</h3>
                  <div className="flex flex-wrap gap-2">
                    {(detail.direct_associates || []).map((a: any, i: number) => (
                      <span key={i} className="px-2 py-1 bg-base-card border border-base-border rounded-sm text-xs text-base-muted hover:text-base-text cursor-pointer transition-colors">
                        {a.name} ({a.relationship})
                      </span>
                    ))}
                    {(!detail.direct_associates || detail.direct_associates.length === 0) && <p className="text-sm text-base-muted">None found.</p>}
                  </div>
                </div>

                {detail.cross_case_links?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-base-critical mb-3 border-b border-base-border pb-2">Cross-Case Links ({detail.cross_case_links.length})</h3>
                    <div className="space-y-2">
                      {detail.cross_case_links.map((l: any, i: number) => {
                        const other = l.case_a === selectedCaseId ? l.case_b : l.case_a;
                        return (
                          <div key={i} className="p-2 bg-base-critical/10 border-l-2 border-base-critical">
                            <div className="text-sm font-semibold text-base-text">{l.link_type.replace(/_/g, ' ')}: {l.shared_value}</div>
                            <div className="text-xs text-base-muted">Also in case {other} ({Math.round(l.confidence * 100)}%)</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
