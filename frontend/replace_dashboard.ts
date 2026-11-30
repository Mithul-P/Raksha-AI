import fs from 'fs';

const content = `import React, { useState } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { Database, ChevronDown } from 'lucide-react';

// Update data for Knowledge Graph Activity
const data = [
  { name: 'Jan', entities: 65, links: 130, anomalies: 80 },
  { name: 'Feb', entities: 195, links: 110, anomalies: 145 },
  { name: 'Mar', entities: 100, links: 140, anomalies: 95 },
  { name: 'Apr', entities: 290, links: 200, anomalies: 110 },
  { name: 'May', entities: 140, links: 150, anomalies: 70 },
  { name: 'Jun', entities: 240, links: 80, anomalies: 125 },
];

// Update list to Key Persons of Interest (or Top Nodes)
const topEntities = [
  { name: 'John Doe', role: 'Primary Suspect', color: '#EF4444', progress: 95, avatar: 'JD' },
  { name: 'Jane Smith', role: 'Known Associate', color: '#F97316', progress: 82, avatar: 'JS' },
  { name: 'TN01AB1234', role: 'Flagged Vehicle', color: '#F59E0B', progress: 78, avatar: 'V' },
  { name: 'Shadow Corp', role: 'Front Organization', color: '#3B82F6', progress: 65, avatar: 'SC' },
  { name: '9876543210', role: 'Burner Phone', color: '#10B981', progress: 55, avatar: 'P' },
];

const Gauge = ({ value, color, gradient }: { value: number, color?: string, gradient?: boolean }) => {
  const r = 70;
  const length = Math.PI * r;
  const offset = length - (value / 100) * length;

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
        {/* Background track */}
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke="#374151" 
          strokeWidth="16"
          strokeLinecap="round"
        />
        {/* Value track */}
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
        <span className="text-3xl font-black text-base-text">{value}%</span>
      </div>
    </div>
  );
};

export default function Dashboard() {
  return (
    <div className="h-full flex flex-col space-y-6 overflow-y-auto custom-scrollbar pb-8">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-base-border pb-4 shrink-0">
        <div>
          <h2 className="text-xl font-black text-base-text uppercase tracking-widest flex items-center">
            <Database className="w-5 h-5 text-base-accent mr-2" /> Global Intelligence Overview
          </h2>
          <p className="text-sm text-base-muted mt-1">Real-time knowledge graph metrics and data integrity.</p>
        </div>
      </div>

      {/* Top Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Card 1 */}
        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Data Integrity Rating</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             Overall quality and verification level of extracted entities across cases.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             <Gauge value={84} color="#3B82F6" />
           </div>
        </div>

        {/* Card 2 */}
        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Cross-Case Risk Index</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             Potential systemic threats based on interconnected historical records.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             <Gauge value={62} color="#F97316" />
           </div>
        </div>

        {/* Card 3 */}
        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
           <h3 className="text-base font-bold text-base-text mb-1">Entity Resolution Confidence</h3>
           <p className="text-xs text-base-muted leading-relaxed min-h-[32px]">
             AI confidence in deduplicating and merging cross-case network nodes.
           </p>
           <div className="flex-1 flex flex-col justify-end">
             <Gauge value={91} gradient={true} />
           </div>
        </div>

      </div>

      {/* Middle Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Line Chart */}
        <div className="lg:col-span-2 bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-base font-bold text-base-text">Knowledge Graph Expansion</h3>
            <button className="flex items-center space-x-2 px-3 py-1.5 bg-base-elevated border border-base-border rounded text-xs font-semibold text-base-text hover:bg-base-bg transition-colors">
              <span>Monthly</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
          
          <div className="flex-1 min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#9CA3AF', fontSize: 12 }} 
                  dy={10} 
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#9CA3AF', fontSize: 12 }} 
                  dx={-10}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1F2937', borderColor: '#374151', borderRadius: '8px' }}
                  itemStyle={{ color: '#E5E7EB' }}
                />
                <Legend 
                  iconType="circle" 
                  wrapperStyle={{ paddingTop: '20px', fontSize: '12px', color: '#9CA3AF' }}
                />
                <Line type="linear" dataKey="entities" name="Entities Extracted" stroke="#3B82F6" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
                <Line type="linear" dataKey="links" name="Links Formed" stroke="#10B981" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
                <Line type="linear" dataKey="anomalies" name="Anomalies Detected" stroke="#F59E0B" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* High Centrality Nodes */}
        <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-base-text mb-6">High Centrality Nodes</h3>
          <div className="space-y-6">
            {topEntities.map((ent, idx) => (
              <div key={idx} className="flex items-center space-x-4">
                <div className="w-10 h-10 rounded-full bg-base-elevated border border-base-border flex items-center justify-center shrink-0 text-sm font-bold text-base-text">
                   {ent.avatar}
                </div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-base-text leading-tight">{ent.name}</h4>
                  <p className="text-xs text-base-muted">{ent.role}</p>
                </div>
                <div className="w-20">
                   <div className="h-1.5 w-full bg-base-elevated rounded-full overflow-hidden">
                     <div className="h-full rounded-full" style={{ width: \`\${ent.progress}%\`, backgroundColor: ent.color }}></div>
                   </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
         <div className="bg-base-card border border-base-border rounded-xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-base-text mb-4">NLP Extraction Rate</h3>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-base-text">Unstructured Data</p>
                <p className="text-xs text-base-muted">OCR & Text Parsing Success</p>
              </div>
              <div className="relative w-12 h-12 flex items-center justify-center">
                 <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
                    <circle cx="24" cy="24" r="20" fill="none" stroke="#374151" strokeWidth="6" />
                    <circle cx="24" cy="24" r="20" fill="none" stroke="#374151" strokeWidth="6" strokeDasharray="125.6" strokeDashoffset="10.048" strokeLinecap="round" className="stroke-[#10B981]" />
                 </svg>
                 <span className="absolute text-[10px] font-bold text-base-text">92%</span>
              </div>
            </div>
         </div>

         <div className="md:col-span-2 bg-base-card border border-base-border rounded-xl p-6 shadow-sm flex flex-col justify-center">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-base-text">Frequent Network Anomalies</h3>
              <button className="flex items-center space-x-2 px-3 py-1.5 bg-base-elevated border border-base-border rounded text-xs font-semibold text-base-text hover:bg-base-bg transition-colors">
                <span>Monthly</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>
            <div className="flex space-x-4">
               <div className="flex-1 bg-base-elevated p-3 rounded border border-base-border">
                  <p className="text-[10px] font-bold text-base-muted uppercase tracking-widest mb-1">Burner Rings</p>
                  <p className="text-lg font-black text-base-text">1,204 <span className="text-xs text-base-warning ml-1">▲ 12%</span></p>
               </div>
               <div className="flex-1 bg-base-elevated p-3 rounded border border-base-border">
                  <p className="text-[10px] font-bold text-base-muted uppercase tracking-widest mb-1">Shell Orgs</p>
                  <p className="text-lg font-black text-base-text">342 <span className="text-xs text-base-success ml-1">▼ 5%</span></p>
               </div>
               <div className="flex-1 bg-base-elevated p-3 rounded border border-base-border">
                  <p className="text-[10px] font-bold text-base-muted uppercase tracking-widest mb-1">Pass-throughs</p>
                  <p className="text-lg font-black text-base-text">89 <span className="text-xs text-base-critical ml-1">▲ 24%</span></p>
               </div>
            </div>
         </div>
      </div>
    </div>
  );
}
`;

fs.writeFileSync('src/pages/Dashboard.tsx', content, 'utf8');
