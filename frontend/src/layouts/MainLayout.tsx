import { useState, useRef, useEffect, useMemo } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Siren, Network, LayoutDashboard, FolderOpen, Users, FileText, Activity, ShieldCheck, FileKey,
  Settings, LogOut, User as UserIcon, ChevronDown, Search, Sun, Moon, Menu, X, Bot, Check,
} from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAuth } from '../contexts/AuthContext';
import { useCase } from '../contexts/CaseContext';
import { useTheme } from '../hooks/useTheme';
import BrandMark from '../components/BrandMark';

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const navGroups = [
  {
    label: 'Overview',
    items: [
      { icon: LayoutDashboard, label: 'Dashboard', to: '/dashboard' },
      { icon: Siren, label: 'Emergency alerts', to: '/emergency' },
      { icon: FolderOpen, label: 'Cases', to: '/cases' },
    ],
  },
  {
    label: 'Investigate',
    items: [
      { icon: Network, label: 'Network analysis', to: '/network' },
      { icon: Users, label: 'Entities', to: '/entities' },
      { icon: FileText, label: 'Evidence', to: '/evidence' },
      { icon: Activity, label: 'Patterns', to: '/patterns' },
      { icon: Bot, label: 'Copilot', to: '/copilot' },
      { icon: FileKey, label: 'Case report', to: '/report' },
    ],
  },
  {
    label: 'System',
    items: [
      { icon: ShieldCheck, label: 'Integrity ledger', to: '/security' },
      { icon: Settings, label: 'Settings', to: '/settings' },
    ],
  },
];

export default function MainLayout() {
  const { user, logout, isGuest } = useAuth();
  const { cases, selectedCaseId, selectedCase, isLoading, error, selectCase } = useCase();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCaseOpen, setIsCaseOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [caseQuery, setCaseQuery] = useState('');
  const profileRef = useRef<HTMLDivElement>(null);
  const caseRef = useRef<HTMLDivElement>(null);
  const caseInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setIsProfileOpen(false);
      if (caseRef.current && !caseRef.current.contains(event.target as Node)) setIsCaseOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { setIsCaseOpen(false); setIsProfileOpen(false); setNavOpen(false); }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => { setNavOpen(false); }, [location.pathname]);
  useEffect(() => { if (isCaseOpen) caseInputRef.current?.focus(); else setCaseQuery(''); }, [isCaseOpen]);

  const filteredCases = useMemo(() => {
    const q = caseQuery.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter(c => `${c.case_id} ${c.title} ${c.police_station} ${c.incident_type}`.toLowerCase().includes(q));
  }, [cases, caseQuery]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.name || 'Investigator').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="flex h-screen bg-base-bg text-base-text font-sans overflow-hidden">
      {navOpen && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden animate-fade" onClick={() => setNavOpen(false)} aria-hidden="true" />}

      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-40 w-60 bg-base-sidebar border-r border-base-border flex flex-col',
          'transition-transform duration-300 ease-out-strong lg:translate-x-0',
          navOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-3 px-5 pt-5 pb-6">
          <BrandMark />
          <div className="min-w-0">
            <div className="font-bold text-base leading-tight">Raksha AI</div>
            <div className="font-mono text-[10px] tracking-wider text-base-muted">CRIMINAL NETWORK INTEL</div>
          </div>
          <button onClick={() => setNavOpen(false)} className="ml-auto lg:hidden p-1 text-base-muted" aria-label="Close menu"><X className="w-4 h-4" /></button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 space-y-5 pb-4">
          {navGroups.map(group => (
            <div key={group.label}>
              <div className="px-3 mb-1.5 font-mono text-[10px] tracking-wider text-base-muted uppercase">{group.label}</div>
              <ul className="space-y-0.5">
                {group.items.map(item => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'press flex items-center gap-3 px-3 py-2 rounded-sm text-sm font-medium',
                          isActive ? 'bg-base-accent/15 text-base-text' : 'text-base-text2 hover:bg-base-elevated hover:text-base-text',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon className={cn('w-4 h-4 shrink-0', isActive ? 'text-base-accent' : 'text-base-muted')} />
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="px-5 py-4 border-t border-base-border text-xs text-base-muted space-y-1">
          <div className="flex items-center gap-2">
            <span className="relative flex w-2 h-2">
              <span className="absolute inset-0 rounded-full bg-base-success ping-soft" />
              <span className="relative w-2 h-2 rounded-full bg-base-success" />
            </span>
            Graph engine online
          </div>
          <div className="font-mono">{cases.length || '—'} case graphs loaded</div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 shrink-0 border-b border-base-border bg-base-bg/85 backdrop-blur flex items-center gap-3 px-4 lg:px-7 relative z-20">
          <button onClick={() => setNavOpen(true)} className="lg:hidden p-2 -ml-2 text-base-text2" aria-label="Open menu"><Menu className="w-5 h-5" /></button>

          <div className="relative min-w-0" ref={caseRef}>
            <button
              onClick={() => setIsCaseOpen(!isCaseOpen)}
              aria-expanded={isCaseOpen}
              className="press flex items-center gap-2.5 bg-base-card border border-base-border-strong rounded pl-3 pr-2 py-2 text-sm hover:border-base-accent max-w-[min(440px,60vw)]"
            >
              <span className="font-mono text-base-accent shrink-0">{selectedCase?.case_id || '—'}</span>
              <span className="truncate text-base-text">
                {isLoading ? 'Loading cases…' : selectedCase ? selectedCase.title : 'No case selected'}
              </span>
              <ChevronDown className={cn('w-4 h-4 text-base-muted shrink-0 transition-transform duration-200', isCaseOpen && 'rotate-180')} />
            </button>
            {error && <div className="absolute top-full left-0 mt-1 text-[11px] text-base-critical max-w-[320px]">{error}</div>}
            {isCaseOpen && (
              <div className="absolute left-0 mt-2 w-[min(420px,90vw)] bg-base-card border border-base-border-strong rounded shadow-[var(--shadow)] z-50 animate-rise origin-top overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2.5 border-b border-base-border">
                  <Search className="w-4 h-4 text-base-muted" />
                  <input
                    ref={caseInputRef}
                    value={caseQuery}
                    onChange={e => setCaseQuery(e.target.value)}
                    placeholder="Search 150 cases by ID, type or station"
                    aria-label="Search cases"
                    className="flex-1 bg-transparent text-sm outline-none placeholder:text-base-muted"
                  />
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {filteredCases.length === 0 && <div className="p-4 text-sm text-base-muted">No matching cases.</div>}
                  {filteredCases.map(c => (
                    <button
                      key={c.case_id}
                      onClick={() => { selectCase(c.case_id); setIsCaseOpen(false); }}
                      className={cn(
                        'w-full text-left px-4 py-2.5 border-b border-base-border last:border-b-0 hover:bg-base-elevated transition-colors flex gap-3 items-start',
                        c.case_id === selectedCaseId && 'bg-base-accent/10',
                      )}
                    >
                      <span className="font-mono text-xs text-base-accent pt-0.5 w-12 shrink-0">{c.case_id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm truncate">{c.title}</span>
                        <span className="block text-[11px] text-base-muted">{c.person_count} people · {c.record_count} records{c.review_count ? ` · ${c.review_count} in review` : ''}</span>
                      </span>
                      {c.case_id === selectedCaseId && <Check className="w-4 h-4 text-base-accent shrink-0 mt-0.5" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={toggle}
              className="press flex items-center gap-2 border border-base-border-strong rounded px-3 py-2 text-sm text-base-text2 hover:text-base-text hover:border-base-accent"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                aria-expanded={isProfileOpen}
                className="press flex items-center gap-3 hover:bg-base-elevated px-2 py-1.5 rounded"
              >
                <div className="text-right hidden md:block leading-tight">
                  <div className="text-sm font-semibold">{user?.name || 'Investigator'}</div>
                  <div className="text-[11px] text-base-muted">{isGuest ? 'Demo access' : user?.role}</div>
                </div>
                <div className="w-8 h-8 rounded-full bg-base-accent/15 text-base-accent flex items-center justify-center text-xs font-semibold">{initials}</div>
              </button>

              {isProfileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-base-card border border-base-border-strong rounded shadow-[var(--shadow)] z-50 overflow-hidden animate-rise">
                  <div className="p-4 border-b border-base-border">
                    <p className="text-sm font-semibold">{user?.name}</p>
                    <p className="text-xs text-base-muted font-mono">{user?.investigator_id}</p>
                    <p className="mt-1 text-xs text-base-text2">{user?.department}</p>
                  </div>
                  <div className="p-1.5">
                    <button onClick={() => { setIsProfileOpen(false); navigate('/profile'); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-base-text2 hover:text-base-text hover:bg-base-elevated rounded-sm transition-colors text-left">
                      <UserIcon className="w-4 h-4" /> My profile
                    </button>
                    <button onClick={() => { setIsProfileOpen(false); navigate('/settings'); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-base-text2 hover:text-base-text hover:bg-base-elevated rounded-sm transition-colors text-left">
                      <Settings className="w-4 h-4" /> Settings
                    </button>
                    <div className="h-px bg-base-border my-1" />
                    <button onClick={handleLogout} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-base-critical hover:bg-base-critical/10 rounded-sm transition-colors text-left">
                      <LogOut className="w-4 h-4" /> {isGuest ? 'Sign in as an investigator' : 'Sign out'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto bg-base-bg">
          <div key={location.pathname} className="p-4 sm:p-6 lg:p-7 min-h-full animate-rise">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
