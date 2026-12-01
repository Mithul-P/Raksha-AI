import { useEffect, useState } from 'react';
import { Sun, Moon, Database, FileUp, Info, Check } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { API_BASE, getBackendStatus, getSupportedFileTypes, BackendStatus } from '../lib/api';

function Card({ icon: Icon, title, children }: { icon: typeof Sun; title: string; children: React.ReactNode }) {
  return (
    <section className="bg-base-card border border-base-border rounded">
      <div className="flex items-center gap-2 px-5 py-3.5 border-b border-base-border">
        <Icon className="w-4 h-4 text-base-accent" />
        <h2 className="text-[15px] font-semibold">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export const SettingsPage = () => {
  const { theme, toggle } = useTheme();
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [types, setTypes] = useState<string[]>([]);

  useEffect(() => {
    getBackendStatus().then(setBackend).catch(() => setBackend(null));
    getSupportedFileTypes().then(setTypes).catch(() => setTypes([]));
  }, []);

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5 pb-8">
      <div>
        <span className="ink-tag">Settings</span>
        <h1 className="text-2xl font-semibold tracking-tight mt-3">Workspace settings</h1>
      </div>

      <div className="grid gap-4 stagger">
        <Card icon={theme === 'dark' ? Moon : Sun} title="Appearance">
          <div className="grid grid-cols-2 gap-3 max-w-md">
            {(['dark', 'light'] as const).map(t => (
              <button
                key={t}
                onClick={() => theme !== t && toggle()}
                aria-pressed={theme === t}
                className={`press relative rounded border p-3 text-left ${theme === t ? 'border-base-accent' : 'border-base-border hover:border-base-border-strong'}`}
              >
                <span className={`block h-14 rounded-sm mb-2 border border-base-border ${t === 'dark' ? 'bg-[#0b1416]' : 'bg-[#fdfbf6]'}`}>
                  <span className={`block h-2 w-10 m-2 rounded-full ${t === 'dark' ? 'bg-[#3cc4cc]' : 'bg-[#0e7c86]'}`} />
                  <span className={`block h-2 w-16 mx-2 rounded-full ${t === 'dark' ? 'bg-[#2c4044]' : 'bg-[#e3ddd0]'}`} />
                </span>
                <span className="text-sm font-medium capitalize">{t}{t === 'dark' ? ' (default)' : ''}</span>
                {theme === t && <Check className="w-4 h-4 text-base-accent absolute top-3 right-3" />}
              </button>
            ))}
          </div>
        </Card>

        <Card icon={Database} title="Graph backend">
          {!backend ? <p className="text-sm text-base-muted">Checking…</p> : (
            <dl className="grid sm:grid-cols-[180px_1fr] gap-y-2 text-sm">
              <dt className="text-base-muted">Engine</dt>
              <dd>{backend.backend === 'neo4j' ? 'Neo4j (persistent)' : 'In-memory graph (networkx)'}</dd>
              <dt className="text-base-muted">Neo4j</dt>
              <dd>{backend.neo4j_connected ? 'Connected' : 'Not connected, using the in-memory fallback'}</dd>
              <dt className="text-base-muted">API</dt>
              <dd className="font-mono text-xs break-all">{API_BASE}</dd>
            </dl>
          )}
        </Card>

        <Card icon={FileUp} title="Evidence file types">
          <p className="text-sm text-base-text2 mb-3">These formats get full text and entity extraction. Any other file is still hashed onto the integrity ledger.</p>
          <div className="flex flex-wrap gap-2">
            {types.map(t => <span key={t} className="font-mono text-xs px-2 py-1 rounded-sm bg-base-sunken">.{t}</span>)}
          </div>
        </Card>

        <Card icon={Info} title="About this demo">
          <p className="text-sm text-base-text2">
            Raksha AI loads 150 synthetic investigations (FIRs, call records, financial transactions, vehicles, surveillance
            and social media posts) at start-up. Accounts and uploaded evidence live in memory and reset when the server restarts.
          </p>
        </Card>
      </div>
    </div>
  );
};
