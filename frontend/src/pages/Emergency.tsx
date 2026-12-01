import React, { useEffect, useState } from 'react';
import CytoscapeComponent from 'react-cytoscapejs';
import { 
  Siren, Clock, AlertTriangle, Activity, 
  Search, ShieldAlert, Cpu, FileText, CheckCircle, Upload, X, Bot, ArrowRight
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../lib/api';

export default function Emergency() {
  const [cases, setCases] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { getToken } = useAuth();

  useEffect(() => {
    fetch(API_BASE + '/api/emergency/cases', {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    })
      .then(res => res.json())
      .then(data => setCases(data))
      .catch(err => console.error(err));

    fetch(API_BASE + '/api/emergency/alerts', {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    })
      .then(res => res.json())
      .then(data => setAlerts(data))
      .catch(err => console.error(err));
  }, [getToken]);

  if (selectedCase) {
    return <EmergencyCaseDetail emergencyCase={selectedCase} alerts={alerts.filter(a => a.case_id === selectedCase.case_id)} onBack={() => setSelectedCase(null)} />;
  }

  return (
    <div className="h-full flex flex-col space-y-6 overflow-hidden">
      <div className="bg-base-warning/10 border border-base-warning/30 rounded-sm px-4 py-2 text-xs text-base-warning shrink-0">
        Demo data — the missing-persons/emergency triage domain isn't backed by the real case pipeline yet (different data model than FIR/CDR/financial investigations). This module shows illustrative data only.
      </div>
      <div className="flex items-center justify-between border-b border-base-border pb-4">
        <div>
          <h2 className="text-xl font-semibold text-base-text uppercase tracking-widest flex items-center">
            <Siren className="w-6 h-6 text-base-critical mr-2" /> RAKSHA EMERGENCY AGENT
          </h2>
          <p className="text-sm text-base-muted mt-1">24-Hour Critical Investigation & Alerting</p>
        </div>
        <button 
          onClick={() => setIsUploading(true)}
          className="px-4 py-2 bg-base-accent text-base-on-accent text-xs font-semibold uppercase rounded hover:brightness-110 flex items-center transition-colors"
        >
          <Upload className="w-4 h-4 mr-2" /> New Emergency Case
        </button>
      </div>

      <div className="flex-1 overflow-auto flex space-x-6  pb-6">
        
        {/* Cases Column */}
        <div className="w-2/3 flex flex-col space-y-4">
           <h3 className="text-xs font-semibold text-base-text uppercase tracking-widest flex items-center">
             <Activity className="w-4 h-4 mr-2 text-base-accent" /> Active Emergency Cases
           </h3>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cases.map(c => (
                <div key={c.id} className="bg-base-card border border-base-border rounded flex flex-col shadow-sm cursor-pointer hover:border-base-accent transition-colors" onClick={() => setSelectedCase(c)}>
                   <div className={`p-3 ${c.status === 'CRITICAL' ? '' : ''} border-b border-base-border flex justify-between items-center bg-base-elevated`}>
                      <div>
                        <p className="text-[10px] text-base-muted uppercase font-bold tracking-widest">{c.case_id}</p>
                        <h3 className="text-sm font-bold text-base-text">{c.type}</h3>
                      </div>
                      <span className={`text-[10px] font-bold tracking-widest px-2 py-1 rounded-sm uppercase ${c.status === 'CRITICAL' ? 'bg-base-critical/20 text-base-critical border border-base-critical/30' : 'bg-base-warning/20 text-base-warning border border-base-warning/30'}`}>
                        {c.status}
                      </span>
                   </div>
                   <div className="p-4 space-y-4 flex-1">
                      <div className="flex justify-between items-center text-sm">
                         <div>
                           <p className="text-[10px] text-base-muted uppercase font-bold">Victim</p>
                           <p className="font-bold text-base-text">{c.victim.name} ({c.victim.age}{c.victim.gender})</p>
                         </div>
                         <div className="text-right">
                           <p className="text-[10px] text-base-muted uppercase font-bold">Risk Score</p>
                           <p className={`font-semibold text-lg ${c.score >= 90 ? 'text-base-critical' : 'text-base-warning'}`}>{c.score}/100</p>
                         </div>
                      </div>
                      <div className="bg-base-bg p-3 rounded border border-base-border">
                        <div className="flex justify-between items-center mb-1">
                          <p className="text-[10px] text-base-muted uppercase font-bold flex items-center"><Clock className="w-3 h-3 mr-1"/> 24H Timeline</p>
                          <p className="text-[10px] font-bold text-base-critical">{c.time_remaining_hours}h Remaining</p>
                        </div>
                        <div className="w-full bg-base-elevated rounded-full h-1.5 overflow-hidden">
                           <div className={`h-full ${c.time_elapsed_hours >= 18 ? 'bg-base-critical' : 'bg-base-warning'}`} style={{ width: `${(c.time_elapsed_hours / 24) * 100}%`}}></div>
                        </div>
                        <p className="text-xs text-right mt-1 font-semibold text-base-muted">{c.time_elapsed_hours}h elapsed</p>
                      </div>
                   </div>
                </div>
              ))}
           </div>
        </div>

        {/* Alerts Column */}
        <div className="w-1/3 flex flex-col space-y-4">
           <h3 className="text-xs font-semibold text-base-text uppercase tracking-widest flex items-center">
             <ShieldAlert className="w-4 h-4 mr-2 text-base-critical" /> Alert Center
           </h3>
           <div className="space-y-4">
             {alerts.map(a => (
                <div key={a.id} className="bg-base-card border border-base-border rounded shadow-sm overflow-hidden">
                   <div className={`px-3 py-2 text-[10px] font-bold uppercase tracking-widest ${a.level === 'CRITICAL' ? 'bg-base-critical text-white' : 'bg-base-warning text-white'}`}>
                     {a.level} ALERT
                   </div>
                   <div className="p-4 space-y-3">
                     <div>
                       <p className="text-[10px] text-base-muted uppercase font-bold">{a.case_id} • {new Date(a.timestamp).toLocaleTimeString()}</p>
                       <h4 className="text-sm font-bold text-base-text mt-1">{a.title}</h4>
                     </div>
                     <p className="text-xs text-base-text leading-relaxed bg-base-elevated p-2 rounded border border-base-border">
                       {a.what_changed}
                     </p>
                     <button onClick={() => {
                        const relatedCase = cases.find(c => c.case_id === a.case_id);
                        if (relatedCase) setSelectedCase(relatedCase);
                     }} className="text-xs font-bold text-base-accent uppercase flex items-center hover:underline">
                        Review Alert <ArrowRight className="w-3 h-3 ml-1" />
                     </button>
                   </div>
                </div>
             ))}
           </div>
        </div>

      </div>
      
      {isUploading && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
           <div className="bg-base-bg border border-base-border rounded max-w-lg w-full p-6 shadow-2xl relative">
              <button onClick={() => setIsUploading(false)} className="absolute top-4 right-4 text-base-muted hover:text-base-text">
                <X className="w-5 h-5" />
              </button>
              <h3 className="text-lg font-semibold text-base-text uppercase tracking-widest mb-2 flex items-center">
                 <Siren className="w-5 h-5 text-base-critical mr-2"/> New Emergency Case
              </h3>
              <p className="text-sm text-base-muted mb-6">Upload FIR, missing person report, or witness statement. AI will extract entities and begin cross-case analysis automatically.</p>
              
              <div className="border-2 border-dashed border-base-border rounded p-8 text-center bg-base-card mb-6">
                 <Upload className="w-8 h-8 text-base-muted mx-auto mb-3" />
                 <p className="text-sm font-semibold text-base-text mb-1">Drag and drop documents here</p>
                 <p className="text-xs text-base-muted">Supports PDF, JPG, PNG (OCR enabled)</p>
                 <button className="press mt-4 px-4 py-2 bg-base-elevated border border-base-border text-xs font-bold text-base-text uppercase rounded hover:bg-base-border transition-colors">
                   Browse Files
                 </button>
              </div>
              
              <button onClick={() => setIsUploading(false)} className="w-full py-3 bg-base-critical text-white text-sm font-bold uppercase rounded hover:brightness-110 transition-colors">
                Initialize Emergency Agent
              </button>
           </div>
        </div>
      )}
    </div>
  );
}

function EmergencyCaseDetail({ emergencyCase, alerts, onBack }: { emergencyCase: any, alerts: any[], onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<'timeline'|'graph'|'copilot'>('timeline');

  // Dummy Graph Data
  const elements = [
    { data: { id: 'victim', label: emergencyCase.victim.name, type: 'Victim' } },
    { data: { id: 'phone', label: '9876543210', type: 'Phone' } },
    { data: { id: 'suspect', label: 'John Doe', type: 'Person' } },
    { data: { id: 'vehicle', label: 'TN01AB1234', type: 'Vehicle' } },
    { data: { id: 'location', label: emergencyCase.last_known_location, type: 'Location' } },
    { data: { id: 'old_case', label: 'CASE-2025-0911', type: 'Case' } },
    
    { data: { source: 'victim', target: 'phone', label: 'owns' } },
    { data: { source: 'phone', target: 'location', label: 'pinged at' } },
    { data: { source: 'location', target: 'suspect', label: 'seen near' } },
    { data: { source: 'suspect', target: 'vehicle', label: 'drives' } },
    { data: { source: 'vehicle', target: 'old_case', label: 'involved in' } }
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-base-bg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-base-border pb-4 shrink-0">
        <div className="flex items-center space-x-4">
          <button onClick={onBack} className="text-base-muted hover:text-base-text transition-colors flex items-center">
            <X className="w-5 h-5 mr-1" />
            <span className="text-sm font-semibold uppercase tracking-widest">Close</span>
          </button>
          <div className="h-5 w-px bg-base-border"></div>
          <div>
            <h2 className="text-lg font-semibold text-base-text uppercase tracking-widest flex items-center">
              <Siren className={`w-5 h-5 mr-2 ${emergencyCase.status === 'CRITICAL' ? 'text-base-critical' : 'text-base-warning'}`} />
              {emergencyCase.case_id} — {emergencyCase.type}
            </h2>
            <p className="text-[10px] text-base-muted font-bold uppercase tracking-widest mt-1">Reported: {new Date(emergencyCase.reported_time).toLocaleString()}</p>
          </div>
        </div>
        <div className="flex space-x-2">
           <button className="press px-3 py-1.5 border border-base-border text-base-muted hover:text-base-text hover:bg-base-elevated text-xs font-bold rounded uppercase">
             Acknowledge Alerts
           </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden mt-4 space-x-6">
        
        {/* Left: Score & Factors */}
        <div className="w-1/4 shrink-0 overflow-y-auto space-y-6 pr-2 ">
          
          <div className="bg-base-card border border-base-border rounded p-6 text-center">
             <p className="text-[10px] font-bold text-base-muted uppercase tracking-widest mb-2">Emergency Score</p>
             <div className="text-5xl font-semibold text-base-critical mb-2">{emergencyCase.score}</div>
             <div className="inline-block px-3 py-1 bg-base-critical/20 text-base-critical border border-base-critical/30 rounded-sm text-xs font-bold uppercase tracking-widest">
               {emergencyCase.status}
             </div>
          </div>

          <div className="bg-base-card border border-base-border rounded p-4">
             <h3 className="text-xs font-semibold text-base-text uppercase tracking-widest mb-3 border-b border-base-border pb-2 flex items-center">
               <Activity className="w-4 h-4 mr-2 text-base-accent" /> Why is this critical?
             </h3>
             <ul className="space-y-2">
               {emergencyCase.reasons.map((r: string, i: number) => (
                 <li key={i} className="text-xs font-semibold text-base-text flex items-start">
                   <AlertTriangle className="w-3 h-3 text-base-warning mt-0.5 mr-2 shrink-0" />
                   {r}
                 </li>
               ))}
             </ul>
          </div>

          <div className="bg-base-card border border-base-border rounded p-4">
             <h3 className="text-xs font-semibold text-base-text uppercase tracking-widest mb-3 border-b border-base-border pb-2 flex items-center">
               <ShieldAlert className="w-4 h-4 mr-2 text-base-critical" /> Active Alerts
             </h3>
             <div className="space-y-3">
               {alerts.map(a => (
                 <div key={a.id} className="border border-base-critical/30 bg-base-critical/5 p-3 rounded">
                   <p className="text-[10px] text-base-critical font-bold uppercase mb-1">{a.level}</p>
                   <p className="text-xs font-bold text-base-text mb-1">{a.title}</p>
                   <p className="text-[10px] text-base-muted">{a.what_changed}</p>
                 </div>
               ))}
             </div>
          </div>

        </div>

        {/* Center: Tabs & Main Content */}
        <div className="flex-1 flex flex-col">
           <div className="flex space-x-1 border-b border-base-border mb-4">
             <button onClick={() => setActiveTab('timeline')} className={`px-4 py-2 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'timeline' ? 'border-base-critical text-base-text' : 'border-transparent text-base-muted hover:text-base-text'}`}>
               24-Hour Timeline
             </button>
             <button onClick={() => setActiveTab('graph')} className={`px-4 py-2 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'graph' ? 'border-base-critical text-base-text' : 'border-transparent text-base-muted hover:text-base-text'}`}>
               Knowledge Graph
             </button>
             <button onClick={() => setActiveTab('copilot')} className={`px-4 py-2 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'copilot' ? 'border-base-critical text-base-text' : 'border-transparent text-base-muted hover:text-base-text'}`}>
               Investigator Copilot
             </button>
           </div>
           
           <div className="flex-1 overflow-auto ">
             {activeTab === 'timeline' && (
                <div className="space-y-6">
                  {/* Timer Header */}
                  <div className="bg-base-card border border-base-border rounded p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold text-base-muted uppercase">Time Elapsed</p>
                      <p className="text-xl font-semibold text-base-text">{emergencyCase.time_elapsed_hours} Hours</p>
                    </div>
                    <div className="flex-1 px-8">
                       <div className="w-full bg-base-elevated rounded-full h-2 overflow-hidden relative">
                         <div className="absolute top-0 left-0 h-full bg-base-critical transition-all" style={{width: `${(emergencyCase.time_elapsed_hours/24)*100}%`}}></div>
                         <div className="absolute top-0 left-0 h-full w-px bg-white" style={{left: '25%'}}></div>
                         <div className="absolute top-0 left-0 h-full w-px bg-white" style={{left: '50%'}}></div>
                         <div className="absolute top-0 left-0 h-full w-px bg-white" style={{left: '75%'}}></div>
                       </div>
                       <div className="flex justify-between text-[10px] font-bold text-base-muted mt-2">
                         <span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span>
                       </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-base-muted uppercase">Remaining</p>
                      <p className="text-xl font-semibold text-base-critical">{emergencyCase.time_remaining_hours} Hours</p>
                    </div>
                  </div>

                  {/* Timeline Events */}
                  <div className="bg-base-card border border-base-border rounded p-6">
                     <h3 className="text-xs font-semibold text-base-text uppercase tracking-widest mb-6">Event Log</h3>
                     <div className="space-y-6">
                       {emergencyCase.timeline.map((item: any, i: number) => (
                         <div key={i} className="flex">
                           <div className="w-16 text-xs font-bold text-base-muted pt-1">{item.time}</div>
                           <div className="flex-1 relative pl-6 border-l-2 border-base-border pb-6">
                             <div className={`absolute w-3 h-3 rounded-full -left-[7px] top-1 ${i === emergencyCase.timeline.length -1 ? 'bg-base-critical ring-4 ring-base-critical/20' : 'bg-base-muted'}`}></div>
                             <h4 className="text-sm font-bold text-base-text mb-1">{item.event}</h4>
                             <p className="text-xs text-base-muted">{item.description}</p>
                           </div>
                         </div>
                       ))}
                     </div>
                  </div>
                </div>
             )}

             {activeTab === 'graph' && (
                <div className="h-full bg-base-card border border-base-border rounded relative">
                   <div className="absolute top-4 left-4 z-10 bg-base-bg/80 backdrop-blur p-2 rounded border border-base-border text-xs text-base-muted">
                     Showing 1-Hop cross-case connections
                   </div>
                   <CytoscapeComponent
                      elements={elements}
                      style={{ width: '100%', height: '100%' }}
                      stylesheet={[
                        {
                          selector: 'node',
                          style: {
                            'background-color': '#4B5563',
                            'label': 'data(label)',
                            'font-size': '10px',
                            'color': '#E5E7EB',
                            'text-valign': 'bottom',
                            'text-margin-y': 5,
                            'width': 25,
                            'height': 25
                          }
                        },
                        {
                          selector: 'edge',
                          style: {
                            'width': 2,
                            'line-color': '#374151',
                            'target-arrow-color': '#374151',
                            'target-arrow-shape': 'triangle',
                            'curve-style': 'bezier',
                            'label': 'data(label)',
                            'font-size': '8px',
                            'color': '#9CA3AF',
                            'text-rotation': 'autorotate'
                          }
                        },
                        {
                          selector: 'node[type="Victim"]',
                          style: { 'background-color': '#DC2626', 'width': 35, 'height': 35 }
                        },
                        {
                          selector: 'node[type="Case"]',
                          style: { 'background-color': '#F59E0B', 'shape': 'rectangle' }
                        }
                      ]}
                      layout={{ name: 'cose', padding: 50 }}
                   />
                </div>
             )}

             {activeTab === 'copilot' && (
                <div className="h-full flex flex-col bg-base-card border border-base-border rounded overflow-hidden">
                   <div className="flex-1 p-4 overflow-y-auto space-y-4">
                      <div className="flex items-start space-x-3">
                         <div className="w-8 h-8 rounded bg-base-elevated flex items-center justify-center border border-base-border shrink-0">
                           <Bot className="w-4 h-4 text-base-accent" />
                         </div>
                         <div className="bg-base-elevated border border-base-border rounded p-3 text-sm text-base-text flex-1">
                           Hello Investigator. I am actively monitoring {emergencyCase.case_id}. I have identified {emergencyCase.reasons.length} risk factors pushing this case to CRITICAL status. How can I assist you?
                         </div>
                      </div>
                   </div>
                   <div className="p-4 border-t border-base-border bg-base-bg">
                      <div className="flex space-x-2">
                        <input type="text" placeholder="e.g. Why is this case marked critical?" className="flex-1 bg-base-card border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                        <button className="press px-4 py-2 bg-base-accent text-base-bg text-sm font-bold uppercase rounded">Ask</button>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-3">
                        <button className="press text-[10px] font-semibold text-base-muted bg-base-elevated px-2 py-1 rounded hover:text-base-text border border-base-border">What new connections were discovered?</button>
                        <button className="press text-[10px] font-semibold text-base-muted bg-base-elevated px-2 py-1 rounded hover:text-base-text border border-base-border">Show all cases connected to this vehicle.</button>
                      </div>
                   </div>
                </div>
             )}
           </div>
        </div>

      </div>
    </div>
  );
}
