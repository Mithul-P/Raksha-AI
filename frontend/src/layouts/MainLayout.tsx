import React, { useState, useRef, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { Siren, Network, LayoutDashboard, FolderOpen, Users, FileText, Activity, Clock, ShieldAlert, FileKey, Settings, Search, LogOut, User as UserIcon, ChevronDown, FolderGit2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAuth } from '../contexts/AuthContext';
import { useCase } from '../contexts/CaseContext';

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/dashboard' },
  { icon: Siren, label: 'Emergency Alerts', to: '/emergency' },
  { icon: FolderOpen, label: 'Cases', to: '/cases' },
  { icon: Network, label: 'Network Analysis', to: '/network' },
  { icon: Users, label: 'Data Info', to: '/entities' },
  { icon: FileText, label: 'Evidence', to: '/evidence' },
  { icon: Activity, label: 'Patterns', to: '/patterns' },
  { icon: ShieldAlert, label: 'Investigation Copilot', to: '/copilot' },
  { icon: FileKey, label: 'Security & Audit', to: '/security' },
  { icon: Settings, label: 'Settings', to: '/settings' },
];

export default function MainLayout() {
  const { user, logout } = useAuth();
  const { cases, selectedCaseId, selectedCase, isLoading, error, selectCase } = useCase();
  const navigate = useNavigate();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCaseOpen, setIsCaseOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const caseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
      if (caseRef.current && !caseRef.current.contains(event.target as Node)) {
        setIsCaseOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-base-bg text-[#e0e0e0] font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-base-sidebar border-r border-base-border flex flex-col">
        <div className="p-6 border-b border-base-border">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-base-critical rounded-sm flex items-center justify-center font-bold text-xs text-base-text">R-AI</div>
            <div>
              <h1 className="text-xl font-semibold text-base-text serif">Raksha <span className="text-base-critical font-bold">AI</span></h1>
              <p className="text-[9px] text-base-muted uppercase font-semibold mt-1">Intelligence Platform</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-4">
          <ul className="space-y-1 px-3">
            {navItems.map((item) => (
              <li key={item.label}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center space-x-3 px-3 py-2.5 rounded-sm text-sm font-medium transition-colors duration-200",
                      isActive 
                        ? "bg-base-elevated text-base-text" 
                        : "text-base-muted hover:bg-base-card hover:text-base-text"
                    )
                  }
                >
                  <item.icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="p-4 border-t border-base-border text-xs text-base-muted flex flex-col space-y-2 font-semibold">
          <div className="flex justify-between items-center">
            <span>System Status</span>
            <span className="text-base-success">Online</span>
          </div>
          <div className="flex justify-between items-center">
            <span>Access Level</span>
            <span className="text-base-accent">{user?.role || 'Restricted'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-base-sidebar border-b border-base-border flex items-center justify-between px-6 relative">
          <div className="relative" ref={caseRef}>
            <button
              onClick={() => setIsCaseOpen(!isCaseOpen)}
              className="flex items-center space-x-2 bg-base-card border border-base-border rounded-sm pl-3 pr-2 py-2 text-sm text-base-text hover:border-base-critical transition-all min-w-[280px]"
            >
              <FolderGit2 className="w-4 h-4 text-base-muted shrink-0" />
              <span className="flex-1 text-left truncate">
                {isLoading ? 'Loading cases…' : selectedCase ? `${selectedCase.case_id} — ${selectedCase.title}` : 'No case selected'}
              </span>
              <ChevronDown className="w-4 h-4 text-base-muted shrink-0" />
            </button>
            {error && (
              <div className="absolute top-full left-0 mt-1 text-[10px] text-base-critical max-w-[320px]">
                {error}
              </div>
            )}
            {isCaseOpen && (
              <div className="absolute left-0 mt-2 w-96 bg-base-sidebar border border-base-border rounded-md shadow-2xl z-50 max-h-96 overflow-y-auto">
                {cases.length === 0 && !isLoading && (
                  <div className="p-4 text-sm text-base-muted">No cases yet — create one from the Cases page.</div>
                )}
                {cases.map(c => (
                  <button
                    key={c.case_id}
                    onClick={() => { selectCase(c.case_id); setIsCaseOpen(false); }}
                    className={cn(
                      "w-full text-left px-4 py-2.5 border-b border-base-border last:border-b-0 hover:bg-base-card transition-colors",
                      c.case_id === selectedCaseId && "bg-base-elevated"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-base-text">{c.case_id}</span>
                      {c.source === 'manual' && <span className="text-[9px] px-1.5 py-0.5 rounded-sm bg-base-accent/20 text-base-accent font-bold">NEW</span>}
                    </div>
                    <div className="text-xs text-base-muted truncate">{c.title}</div>
                    <div className="text-[9px] text-base-muted mt-1">{c.person_count} people · {c.record_count} records{c.review_count ? ` · ${c.review_count} in review` : ''}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          
          {/* User Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button 
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center space-x-3 hover:bg-base-card p-2 rounded-md transition-colors focus:outline-none"
            >
              <div className="text-right hidden md:block">
                <div className="text-sm font-bold text-base-text">{user?.name || 'Investigator'}</div>
                <div className="text-xs font-semibold text-base-muted">[{user?.investigator_id || 'ID-XXX'}] {user?.role || 'Investigator'} ▾</div>
              </div>
              <div className="w-10 h-10 rounded-full border border-base-border bg-base-card flex items-center justify-center text-sm font-bold text-base-text uppercase">
                {user?.name ? user.name.substring(0, 2) : 'IA'}
              </div>
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-base-sidebar border border-base-border rounded-md shadow-2xl z-50 overflow-hidden">
                <div className="p-4 border-b border-base-border bg-base-bg">
                  <p className="text-sm font-bold text-base-text">{user?.name}</p>
                  <p className="text-xs font-semibold text-base-muted">{user?.investigator_id}</p>
                  <div className="mt-2 text-xs text-base-muted">
                    <span className="font-semibold text-base-text">Dept:</span> {user?.department}
                  </div>
                </div>
                <div className="p-2">
                  <button 
                    onClick={() => { setIsProfileOpen(false); navigate('/profile'); }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-sm text-base-muted hover:text-base-text hover:bg-base-card rounded-md transition-colors text-left"
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>My Profile</span>
                  </button>
                  <button 
                    onClick={() => { setIsProfileOpen(false); navigate('/security'); }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-sm text-base-muted hover:text-base-text hover:bg-base-card rounded-md transition-colors text-left"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Security Settings</span>
                  </button>
                  <div className="h-px bg-base-border my-1"></div>
                  <button 
                    onClick={handleLogout}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-sm text-base-critical hover:bg-base-critical/10 rounded-md transition-colors text-left font-semibold"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto bg-base-sidebar p-6 relative">
          <div className="relative z-10 h-full">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
