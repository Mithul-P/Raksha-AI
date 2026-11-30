import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { CaseSummary, getCases } from '../lib/api';

interface CaseContextType {
  cases: CaseSummary[];
  selectedCaseId: string | null;
  selectedCase: CaseSummary | null;
  isLoading: boolean;
  error: string | null;
  selectCase: (caseId: string) => void;
  refreshCases: () => Promise<void>;
}

const CaseContext = createContext<CaseContextType | undefined>(undefined);

const LAST_CASE_KEY = 'raksha_selected_case_id';

export function CaseProvider({ children }: { children: ReactNode }) {
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    () => localStorage.getItem(LAST_CASE_KEY)
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshCases = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await getCases();
      setCases(list);
      setSelectedCaseId(prev => {
        if (prev && list.some(c => c.case_id === prev)) return prev;
        return list.length > 0 ? list[0].case_id : null;
      });
    } catch (e: any) {
      setError(e.message || 'Failed to reach the Raksha AI backend. Is it running on the configured VITE_API_BASE?');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCases();
  }, [refreshCases]);

  const selectCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    localStorage.setItem(LAST_CASE_KEY, caseId);
  };

  const selectedCase = cases.find(c => c.case_id === selectedCaseId) || null;

  return (
    <CaseContext.Provider value={{ cases, selectedCaseId, selectedCase, isLoading, error, selectCase, refreshCases }}>
      {children}
    </CaseContext.Provider>
  );
}

export function useCase() {
  const context = useContext(CaseContext);
  if (context === undefined) {
    throw new Error('useCase must be used within a CaseProvider');
  }
  return context;
}
