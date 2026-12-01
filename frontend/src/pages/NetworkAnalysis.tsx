import React, { useEffect, useState, useRef, useMemo } from 'react';
import CytoscapeComponent from 'react-cytoscapejs';
import cytoscape from 'cytoscape';
import { Search, Maximize, Activity, AlertTriangle, Link as LinkIcon, FileText, X, AlertOctagon, FileSearch, Users, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCase } from '../contexts/CaseContext';
import { useTheme, cssVar } from '../hooks/useTheme';
import { getCaseGraph, getCasePersonDetail, getCaseAnalytics, CaseGraph, CaseAnalytics } from '../lib/api';

function toCytoscapeElements(graph: CaseGraph) {
  const degree = new Map<string, number>();
  graph.edges.forEach(e => {
    degree.set(e.from, (degree.get(e.from) || 0) + 1);
    degree.set(e.to, (degree.get(e.to) || 0) + 1);
  });
  const nodes = graph.nodes.map(n => ({
    data: {
      id: n.id,
      label: n.label,
      type: n.group === 'person' ? 'Person' : 'Case',
      degree: degree.get(n.id) || 0,
    },
  }));
  const edges = graph.edges.map((e, i) => ({
    data: {
      id: `e${i}`,
      source: e.from,
      target: e.to,
      label: e.label,
      weight: e.weight || 1,
    },
  }));
  return [...nodes, ...edges];
}

export default function NetworkAnalysis() {
  const { selectedCaseId, selectedCase } = useCase();
  const [elements, setElements] = useState<any[]>([]);
  const [layoutName, setLayoutName] = useState<'breadthfirst' | 'cose' | 'grid'>('cose');
  const layout = useMemo(() => layoutName === 'breadthfirst'
    ? { name: 'breadthfirst', directed: true, spacingFactor: 1.4, padding: 40, animate: true, animationDuration: 500 }
    : layoutName === 'cose'
    ? { name: 'cose', animate: true, animationDuration: 600, animationEasing: 'ease-out', randomize: false, padding: 40, nodeRepulsion: 14000, idealEdgeLength: 130, nodeOverlap: 20, gravity: 0.25, componentSpacing: 80 }
    : { name: 'grid', padding: 40, animate: true, animationDuration: 500 }, [layoutName]);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [nodeDetail, setNodeDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{x: number, y: number} | null>(null);
  const [analytics, setAnalytics] = useState<CaseAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!selectedCaseId) { setElements([]); return; }
    setIsLoading(true);
    setError(null);
    Promise.all([getCaseGraph(selectedCaseId), getCaseAnalytics(selectedCaseId)])
      .then(([graph, an]) => {
        setElements(toCytoscapeElements(graph));
        setAnalytics(an);
      })
      .catch(err => setError(err.message || 'Failed to load graph'))
      .finally(() => setIsLoading(false));
    setSelectedNode(null);
    setPopoverPos(null);
  }, [selectedCaseId]);

  useEffect(() => {
    if (!selectedNode || !selectedCaseId) { setNodeDetail(null); return; }
    if (selectedNode.type === 'Person') {
      const localId = selectedNode.id.replace(/^PERSON_/, '');
      setDetailLoading(true);
      getCasePersonDetail(selectedCaseId, localId)
        .then(setNodeDetail)
        .catch(() => setNodeDetail(null))
        .finally(() => setDetailLoading(false));
    } else {
      setNodeDetail(null);
    }
  }, [selectedNode, selectedCaseId]);

  const { theme } = useTheme();
  const stylesheet: any[] = useMemo(() => {
    const c = {
      text: cssVar('--text'), text2: cssVar('--text-2'), bg: cssVar('--surface-1'), accent: cssVar('--accent'),
      sand: cssVar('--sand'), edge: cssVar('--border-strong'), ink: cssVar('--ink'),
    };
    return [
      {
        selector: 'node',
        style: {
          'label': 'data(label)',
          'text-valign': 'bottom',
          'text-halign': 'center',
          'text-margin-y': 6,
          'color': c.text,
          'font-size': '10px',
          'font-family': 'Geist Mono, monospace',
          'shape': 'ellipse',
          'border-width': 2,
          'border-color': c.bg,
          'width': 'mapData(degree, 0, 8, 20, 46)',
          'height': 'mapData(degree, 0, 8, 20, 46)',
          'text-wrap': 'ellipsis',
          'text-max-width': '110px',
          // A solid label backdrop keeps text legible over crossing edges.
          'text-background-color': c.bg,
          'text-background-opacity': 0.9,
          'text-background-padding': '2px',
          'text-background-shape': 'roundrectangle',
          'transition-property': 'opacity, border-width, border-color, width, height',
          'transition-duration': 220,
          'transition-timing-function': 'ease-out',
        }
      },
      { selector: 'node[type = "Person"]', style: { 'background-color': c.accent } },
      { selector: 'node[type = "Case"]', style: { 'background-color': c.sand, 'shape': 'round-rectangle', 'width': 14, 'height': 14, 'font-size': '9px', 'color': c.text2 } },
      { selector: 'node:selected', style: { 'border-color': c.ink, 'border-width': 3 } },
      { selector: 'node.hl', style: { 'border-color': c.accent, 'border-width': 3, 'z-index': 10 } },
      {
        selector: 'edge',
        style: {
          'width': 'mapData(weight, 1, 5, 1.2, 4)',
          'line-color': c.edge,
          'target-arrow-color': c.edge,
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'arrow-scale': 0.9,
          'label': '',
          'font-size': '8px',
          'color': c.text2,
          'text-rotation': 'autorotate',
          'text-background-color': c.bg,
          'text-background-opacity': 0.9,
          'text-background-padding': '2px',
          'text-background-shape': 'roundrectangle',
          'min-zoomed-font-size': 8,
          'transition-property': 'opacity, line-color',
          'transition-duration': 220,
        }
      },
      { selector: 'edge.hl', style: { 'line-color': c.accent, 'target-arrow-color': c.accent, 'label': 'data(label)' } },
      { selector: '.faded', style: { 'opacity': 0.18 } },
      { selector: 'edge:selected', style: { 'line-color': c.accent, 'target-arrow-color': c.accent } }
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  const handleCy = (cy: cytoscape.Core) => {
    if (cyRef.current !== cy) {
      cyRef.current = cy;
      cy.on('tap', 'node', (evt) => {
        const node = evt.target;
        setSelectedNode(node.data());

        const pos = evt.renderedPosition;
        const containerWidth = cy.container()?.clientWidth || 800;
        const containerHeight = cy.container()?.clientHeight || 600;

        let x = pos.x + 20;
        let y = pos.y - 150;

        if (x + 384 > containerWidth) x = pos.x - 404;
        if (y < 20) y = 20;
        if (y + 400 > containerHeight) y = containerHeight - 420;

        setPopoverPos({ x, y });
      });

      cy.on('mouseover', 'node', (evt) => {
        const hood = evt.target.closedNeighborhood();
        cy.elements().not(hood).addClass('faded');
        hood.addClass('hl');
        const el = cy.container(); if (el) el.style.cursor = 'pointer';
      });
      cy.on('mouseout', 'node', () => {
        cy.elements().removeClass('faded hl');
        const el = cy.container(); if (el) el.style.cursor = '';
      });

      cy.on('tap', (evt) => {
        if (evt.target === cy) {
          setSelectedNode(null);
          setPopoverPos(null);
        }
      });
    }
  };

  const nodeCount = useMemo(() => elements.filter(e => !e.data.source).length, [elements]);
  const edgeCount = useMemo(() => elements.filter(e => e.data.source).length, [elements]);

  if (!selectedCaseId) {
    return (
      <div className="h-full flex items-center justify-center text-base-muted text-sm">
        Select a case from the top bar to view its knowledge graph.
      </div>
    );
  }

  return (
    <div className="flex h-full gap-4">
      <div className="flex-1 flex flex-col bg-base-bg border border-base-border rounded overflow-hidden relative">
        <div className="absolute top-4 left-4 z-10">
          <div className="bg-base-elevated backdrop-blur-md border border-base-border p-2 rounded-sm text-sm font-semibold flex gap-4">
            <span className="text-base-text">{selectedCase?.case_id} — {selectedCase?.title}</span>
          </div>
        </div>

        <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
          <div className="bg-base-elevated backdrop-blur-md border border-base-border p-2 rounded-sm flex items-center space-x-2 shadow-lg">
            {(['cose', 'breadthfirst', 'grid'] as const).map(name => (
              <button
                key={name}
                onClick={() => setLayoutName(name)}
                className={`px-2 py-1 text-[10px] font-bold uppercase rounded-sm transition-colors ${layoutName === name ? 'bg-base-accent text-base-on-accent' : 'text-base-muted hover:text-base-text'}`}
                title={name === 'cose' ? 'Spread out (reduces label overlap on dense graphs)' : name === 'grid' ? 'Grid layout' : 'Tree layout'}
              >
                {name === 'breadthfirst' ? 'Tree' : name === 'cose' ? 'Force' : 'Grid'}
              </button>
            ))}
            <div className="w-px h-5 bg-base-border" />
            <button
              className="p-1.5 text-base-muted hover:text-base-text hover:bg-base-elevated rounded-sm transition-colors"
              title="Fit to screen"
              onClick={() => cyRef.current?.fit()}
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 relative bg-base-card dot-grid">
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center text-base-muted text-sm gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading graph…
            </div>
          )}
          {error && !isLoading && (
            <div className="absolute inset-0 flex items-center justify-center text-base-critical text-sm px-6 text-center">
              {error}
            </div>
          )}
          {!isLoading && !error && elements.length > 0 && (
            <CytoscapeComponent
              elements={elements}
              stylesheet={stylesheet}
              style={{ width: '100%', height: '100%' }}
              layout={layout}
              cy={handleCy}
              wheelSensitivity={0.2}
            />
          )}
          {!isLoading && !error && elements.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-base-muted text-sm">
              This case has no graph data yet — add evidence from the Cases page.
            </div>
          )}

          {selectedNode && popoverPos && (
            <div
              className="absolute z-50 bg-base-card border border-base-border rounded shadow-2xl w-96 max-h-[90%] flex flex-col overflow-hidden"
              style={{ left: popoverPos.x, top: popoverPos.y }}
            >
              <div className="p-4 border-b border-base-border bg-base-elevated flex justify-between items-start">
                <div>
                  <div className="flex items-center space-x-2 mb-1">
                    <span className="text-[10px] font-semibold text-base-muted uppercase tracking-widest bg-base-bg px-2 py-0.5 rounded-sm border border-base-border">
                      {selectedNode.type}
                    </span>
                    <span className="text-[10px] text-base-muted font-mono">{selectedNode.id}</span>
                  </div>
                  <h3 className="text-lg font-bold text-base-text leading-tight mt-2">{selectedNode.label}</h3>
                </div>
                <button
                  onClick={() => { setSelectedNode(null); setPopoverPos(null); }}
                  className="p-1 text-base-muted hover:text-base-text bg-base-bg hover:bg-base-border rounded-sm transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto  flex-1 space-y-6">
                {detailLoading && (
                  <div className="flex items-center gap-2 text-sm text-base-muted"><Loader2 className="w-4 h-4 animate-spin" /> Loading profile…</div>
                )}

                {!detailLoading && nodeDetail && (
                  <>
                    {(nodeDetail.phone_numbers?.length > 0 || nodeDetail.vehicle_plates?.length > 0 || nodeDetail.aliases?.length > 0) && (
                      <div>
                        <h4 className="text-xs font-bold text-base-text uppercase tracking-widest mb-3 flex items-center">
                          <AlertOctagon className="w-4 h-4 mr-2 text-base-warning" /> Identifiers
                        </h4>
                        <div className="space-y-2 text-sm text-base-text">
                          {nodeDetail.aliases?.length > 0 && <div><span className="text-base-muted">Aliases: </span>{nodeDetail.aliases.join(', ')}</div>}
                          {nodeDetail.phone_numbers?.length > 0 && <div><span className="text-base-muted">Phones: </span>{nodeDetail.phone_numbers.join(', ')}</div>}
                          {nodeDetail.vehicle_plates?.length > 0 && <div><span className="text-base-muted">Vehicles: </span>{nodeDetail.vehicle_plates.join(', ')}</div>}
                        </div>
                      </div>
                    )}

                    <div>
                      <h4 className="text-xs font-bold text-base-text uppercase tracking-widest mb-3 flex items-center">
                        <FileSearch className="w-4 h-4 mr-2 text-base-accent" /> Prior Records ({nodeDetail.prior_records?.length || 0})
                      </h4>
                      <div className="space-y-2">
                        {(nodeDetail.prior_records || []).slice(0, 4).map((rec: any, i: number) => (
                          <div key={i} className="flex flex-col bg-base-bg border border-base-border p-3 rounded">
                            <span className="text-sm font-bold text-base-text">{rec.case_id}</span>
                            <div className="flex justify-between items-center mt-2">
                              <span className="text-[10px] text-base-muted font-mono">{rec.source_type}</span>
                              <span className="text-[10px] text-base-accent font-semibold uppercase bg-base-accent/10 px-1.5 py-0.5 rounded">{rec.relationship}</span>
                            </div>
                          </div>
                        ))}
                        {(!nodeDetail.prior_records || nodeDetail.prior_records.length === 0) && (
                          <p className="text-sm text-base-muted">No records linked yet.</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-base-text uppercase tracking-widest mb-3 flex items-center">
                        <Users className="w-4 h-4 mr-2 text-base-sand" /> Direct Associates ({nodeDetail.direct_associates?.length || 0})
                      </h4>
                      <div className="space-y-2">
                        {(nodeDetail.direct_associates || []).slice(0, 4).map((rel: any, i: number) => (
                          <div key={i} className="flex items-center justify-between bg-base-bg border border-base-border p-2.5 rounded">
                            <span className="text-sm font-bold text-base-text">{rel.name}</span>
                            <span className="text-[10px] font-mono text-base-muted bg-base-elevated px-2 py-1 rounded border border-base-border">{rel.relationship}</span>
                          </div>
                        ))}
                        {(!nodeDetail.direct_associates || nodeDetail.direct_associates.length === 0) && (
                          <p className="text-sm text-base-muted">No direct associates found.</p>
                        )}
                      </div>
                    </div>

                    {nodeDetail.cross_case_links?.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold text-base-critical uppercase tracking-widest mb-3 flex items-center">
                          <LinkIcon className="w-4 h-4 mr-2" /> Cross-Case Links ({nodeDetail.cross_case_links.length})
                        </h4>
                        <div className="space-y-2">
                          {nodeDetail.cross_case_links.map((l: any, i: number) => {
                            const other = l.case_a === selectedCaseId ? l.case_b : l.case_a;
                            return (
                              <div key={i} className="bg-base-critical/10 border border-base-critical/30 p-2.5 rounded text-sm">
                                <div className="font-bold text-base-text">{l.link_type.replace(/_/g, ' ')}: {l.shared_value}</div>
                                <div className="text-[10px] text-base-muted mt-1">Also appears in case {other} ({Math.round(l.confidence * 100)}% confidence)</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {!detailLoading && selectedNode.type === 'Case' && (
                  <p className="text-sm text-base-text leading-relaxed">
                    Evidence record node. Open the Evidence tab to see this record's full text and metadata.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-base-border bg-base-card flex items-center justify-between text-sm font-semibold text-base-muted shadow-inner">
          <div className="flex space-x-6">
            <div className="flex items-center space-x-2"><span className="w-3 h-3 rounded-full bg-base-accent"></span><span>Person</span></div>
            <div className="flex items-center space-x-2"><span className="w-3 h-3 rounded-full bg-base-sand"></span><span>Evidence record</span></div>
          </div>
          <div>Nodes: {nodeCount} | Edges: {edgeCount}</div>
        </div>
      </div>

      <div className="w-80 flex flex-col gap-4">
        <div className="bg-base-card border border-base-border rounded overflow-hidden flex flex-col h-full shadow-lg">
          <div className="p-4 border-b border-base-border bg-base-elevated">
            <div className="flex items-center space-x-2 text-base-muted text-xs font-semibold uppercase tracking-wider">
              <Activity className="w-4 h-4" />
              <span>Network Overview</span>
            </div>
            <h3 className="text-lg font-bold text-base-text mt-1">Real Graph Metrics</h3>
          </div>
          <div className="p-6 flex-1 flex flex-col space-y-6">
            <div className="text-center p-6 border border-dashed border-base-border rounded bg-base-bg mb-4">
              <p className="text-sm text-base-muted mb-2">Select any node on the graph to view its real intelligence profile.</p>
              <div className="w-12 h-12 rounded-full bg-base-elevated mx-auto flex items-center justify-center border border-base-border shadow-sm">
                <Search className="w-5 h-5 text-base-muted" />
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-base-muted uppercase tracking-widest mb-3">Graph Metrics (computed via networkx)</h4>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-base-bg p-3 rounded border border-base-border">
                  <p className="text-xs text-base-muted mb-1 font-semibold uppercase">Density</p>
                  <p className="text-lg font-bold text-base-text">{analytics?.network_stats.density ?? '—'}</p>
                </div>
                <div className="bg-base-bg p-3 rounded border border-base-border">
                  <p className="text-xs text-base-muted mb-1 font-semibold uppercase">Communities</p>
                  <p className="text-lg font-bold text-base-text">{analytics?.network_stats.communities ?? '—'}</p>
                </div>
                <div className="bg-base-bg p-3 rounded border border-base-border">
                  <p className="text-xs text-base-muted mb-1 font-semibold uppercase">Avg Degree</p>
                  <p className="text-lg font-bold text-base-text">{analytics?.network_stats.avg_degree ?? '—'}</p>
                </div>
                <div className="bg-base-bg p-3 rounded border border-base-border">
                  <p className="text-xs text-base-muted mb-1 font-semibold uppercase">Total Nodes</p>
                  <p className="text-lg font-bold text-base-text">{analytics?.network_stats.total_nodes ?? '—'}</p>
                </div>
              </div>
            </div>

            {analytics && analytics.key_actors.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-base-muted uppercase tracking-widest mb-3">Top actor by degree centrality</h4>
                <div className="bg-base-warning/10 border border-base-warning/30 p-4 rounded">
                  <h4 className="text-sm font-bold text-base-warning flex items-center mb-2">
                    <AlertTriangle className="w-4 h-4 mr-2" /> {analytics.key_actors[0].name}
                  </h4>
                  <p className="text-xs text-base-text/80 leading-relaxed">
                    {analytics.key_actors[0].connections} connections, degree centrality {analytics.key_actors[0].degree}, betweenness {analytics.key_actors[0].betweenness}.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-auto space-y-4">
              <button
                onClick={() => navigate('/report')}
                className="w-full py-2.5 bg-base-accent hover:brightness-110 text-base-on-accent text-sm font-semibold rounded transition-colors shadow-sm flex items-center justify-center space-x-2"
              >
                <FileText className="w-4 h-4" />
                <span>GENERATE AI ANALYSIS REPORT</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
