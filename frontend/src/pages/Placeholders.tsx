import React from 'react';
import { Users, FileText, Activity, Clock, ShieldAlert, FileKey, Settings } from 'lucide-react';

export function PlaceholderPage({ title, icon: Icon, description }: { title: string, icon: any, description: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-base-muted">
      <div className="w-16 h-16 rounded-sm bg-base-card border border-base-border flex items-center justify-center mb-6">
        <Icon className="w-8 h-8 text-base-muted" />
      </div>
      <h2 className="text-xs font-bold text-base-muted mb-3">{title}</h2>
      <p className="text-sm font-semibold max-w-sm text-center leading-relaxed">{description}</p>
    </div>
  );
}

export const Entities = () => <PlaceholderPage title="Entity Intelligence Profiles" icon={Users} description="View detailed intelligence dossiers on individuals, organizations, and other extracted entities." />;
export const Evidence = () => <PlaceholderPage title="Evidence Repository" icon={FileText} description="Browse, search, and verify the integrity of all uploaded evidentiary documents." />;
export const Patterns = () => <PlaceholderPage title="Suspicious Patterns" icon={Activity} description="Review anomalies, cross-case connections, and high-priority leads identified by AI/ML." />;
export const Timeline = () => <PlaceholderPage title="Temporal Analysis" icon={Clock} description="Analyze the network's evolution and specific events chronologically." />;
export const Security = () => <PlaceholderPage title="Security & Audit Ledger" icon={FileKey} description="Monitor access logs, verify blockchain-based evidence integrity, and configure RBAC." />;
export const SettingsPage = () => <PlaceholderPage title="System Settings" icon={Settings} description="Configure database connections, NLP models, and API keys." />;
