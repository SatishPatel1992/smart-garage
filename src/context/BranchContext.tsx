import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { branches as branchesApi, me as meApi } from '../api/client';
import type { BranchDto } from '../api/client';
import { getActiveBranchId, loadActiveBranchId, setActiveBranchId } from '../auth/branch';
import { useAuth } from './AuthContext';

type BranchContextValue = {
  branches: BranchDto[];
  selectedBranchId: string;
  selectedBranch: BranchDto | null;
  maxBranches: number;
  canCreate: boolean;
  loading: boolean;
  ready: boolean;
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
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assignedBranchId, setAssignedBranchId] = useState<string | null>(user?.branchId ?? null);

  const refreshBranches = useCallback(async () => {
    if (!isAuthenticated) {
      setList([]);
      setError(null);
      setReady(true);
      return;
    }
    setLoading(true);
    try {
      await loadActiveBranchId();
      const [res, me] = await Promise.all([
        branchesApi.list(),
        meApi.get().catch(() => null),
      ]);
      const active = res.branches.filter((branch) => branch.isActive);
      const role = me?.user.role ?? user?.role ?? null;
      const assigned = me?.user.branchId && role !== 'admin' ? me.user.branchId : null;
      setAssignedBranchId(assigned);
      setList(active);
      setMaxBranches(res.maxBranches);
      setCanCreate(res.canCreate);
      setError(null);
      const stored = getActiveBranchId();
      const fallback = active.find((branch) => branch.isDefault)?.id ?? active[0]?.id ?? '';
      const next =
        assigned && active.some((branch) => branch.id === assigned)
          ? assigned
          : stored === 'all' && role === 'admin' && active.length > 1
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
      setReady(true);
    }
  }, [isAuthenticated, user?.branchId, user?.role, subscription?.canUse]);

  useEffect(() => {
    setReady(false);
    void refreshBranches();
  }, [refreshBranches]);

  const setSelectedBranchId = useCallback((id: string) => {
    if (assignedBranchId && user?.role !== 'admin') return;
    setSelectedState(id);
    setActiveBranchId(id || null);
  }, [assignedBranchId, user?.role]);

  const value = useMemo<BranchContextValue>(() => ({
    branches: list,
    selectedBranchId,
    selectedBranch: list.find((branch) => branch.id === selectedBranchId) ?? null,
    maxBranches,
    canCreate,
    loading,
    ready,
    error,
    setSelectedBranchId,
    refreshBranches,
  }), [list, selectedBranchId, maxBranches, canCreate, loading, ready, error, setSelectedBranchId, refreshBranches]);

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch(): BranchContextValue {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used within BranchProvider');
  return ctx;
}
