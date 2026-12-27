import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { branches as branchesApi, getActiveBranchId, setActiveBranchId } from '../api/client';
import type { BranchDto } from '../api/client';
import { useAuth } from './AuthContext';

type BranchContextValue = {
  branches: BranchDto[];
  selectedBranchId: string;
  selectedBranch: BranchDto | null;
  maxBranches: number;
  canCreate: boolean;
  loading: boolean;
  error: string | null;
  setSelectedBranchId: (id: string) => void;
  refreshBranches: () => Promise<void>;
};

const BranchContext = createContext<BranchContextValue | null>(null);

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, subscription } = useAuth();
  const [list, setList] = useState<BranchDto[]>([]);
  const [selectedBranchId, setSelectedState] = useState<string>(getActiveBranchId() ?? '');
  const [maxBranches, setMaxBranches] = useState(1);
  const [canCreate, setCanCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshBranches = useCallback(async () => {
    if (!isAuthenticated) {
      setList([]);
      setError(null);
      return;
    }
    setLoading(true);
    try {
      const res = await branchesApi.list();
      const active = res.branches.filter((branch) => branch.isActive);
      setList(active);
      setMaxBranches(res.maxBranches);
      setCanCreate(res.canCreate);
      setError(null);
      const stored = getActiveBranchId();
      const assigned = user?.branchId && user.role !== 'admin' ? user.branchId : null;
      const fallback = active.find((branch) => branch.isDefault)?.id ?? active[0]?.id ?? '';
      const next =
        assigned && active.some((branch) => branch.id === assigned)
          ? assigned
          : stored === 'all' && user?.role === 'admin' && active.length > 1
            ? 'all'
            : stored && active.some((branch) => branch.id === stored)
              ? stored
              : fallback;
      setSelectedState(next);
      setActiveBranchId(next || null);
    } catch (err) {
      setList([]);
      setCanCreate(false);
      setError(err instanceof Error ? err.message : 'Could not load branches.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.branchId, user?.role, subscription?.canUse]);

  useEffect(() => {
    void refreshBranches();
  }, [refreshBranches]);

  const setSelectedBranchId = useCallback((id: string) => {
    setSelectedState(id);
    setActiveBranchId(id || null);
  }, []);

  const value = useMemo<BranchContextValue>(() => ({
    branches: list,
    selectedBranchId,
    selectedBranch: list.find((branch) => branch.id === selectedBranchId) ?? null,
    maxBranches,
    canCreate,
    loading,
    error,
    setSelectedBranchId,
    refreshBranches,
  }), [list, selectedBranchId, maxBranches, canCreate, loading, error, setSelectedBranchId, refreshBranches]);

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch(): BranchContextValue {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used within BranchProvider');
  return ctx;
}
