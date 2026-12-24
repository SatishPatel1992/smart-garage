import type { Request } from 'express';
import { prisma } from './prisma.js';
import { loadEntitlements } from './entitlements.js';

export type BranchScope = {
  organizationId: string;
  branchId: string | null;
  allBranches: boolean;
  defaultBranchId: string;
};

type AuthUser = {
  id: string;
  role: string | null;
  organizationId: string | null;
  branchId?: string | null;
};

function slugCode(name: string): string {
  const code = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 8);
  return code || 'BRANCH';
}

export async function ensureDefaultBranch(organizationId: string) {
  const existing = await prisma.branch.findFirst({
    where: { organizationId, isDefault: true },
  });
  if (existing) return existing;

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true, address: true, phone: true, gstin: true },
  });
  if (!org) throw new Error('Organization not found.');

  const first = await prisma.branch.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
  });
  if (first) {
    return prisma.branch.update({ where: { id: first.id }, data: { isDefault: true } });
  }

  return prisma.branch.create({
    data: {
      organizationId,
      name: org.name,
      code: 'MAIN',
      address: org.address,
      phone: org.phone,
      gstin: org.gstin,
      isDefault: true,
      isActive: true,
    },
  });
}

export async function assertBranchLimit(organizationId: string): Promise<void> {
  const entitlements = await loadEntitlements(organizationId);
  const maxBranches = entitlements.usage.maxBranches;
  const count = await prisma.branch.count({ where: { organizationId, isActive: true } });
  if (count >= maxBranches) {
    const error = new Error(`This plan allows up to ${maxBranches} branch${maxBranches === 1 ? '' : 'es'}. Upgrade to add another workshop.`) as Error & {
      status?: number;
      code?: string;
    };
    error.status = 403;
    error.code = 'PLAN_LIMIT';
    throw error;
  }
}

export async function nextBranchCode(organizationId: string, name: string): Promise<string> {
  const base = slugCode(name);
  let code = base;
  let n = 2;
  while (await prisma.branch.findFirst({ where: { organizationId, code } })) {
    code = `${base.slice(0, 6)}${n}`;
    n += 1;
  }
  return code;
}

export async function resolveBranchScope(req: Request): Promise<BranchScope | null> {
  const user = (req as Request & { user?: AuthUser }).user;
  if (!user?.organizationId) return null;

  const defaultBranch = await ensureDefaultBranch(user.organizationId);
  const header = String(req.header('x-branch-id') ?? '').trim();
  const assignedBranchId = user.branchId ?? null;
  const canSeeAll = user.role === 'admin' || !assignedBranchId;

  if (assignedBranchId && user.role !== 'admin') {
    return {
      organizationId: user.organizationId,
      branchId: assignedBranchId,
      allBranches: false,
      defaultBranchId: defaultBranch.id,
    };
  }

  if (header === 'all' && canSeeAll) {
    return {
      organizationId: user.organizationId,
      branchId: null,
      allBranches: true,
      defaultBranchId: defaultBranch.id,
    };
  }

  if (header && header !== 'all') {
    const branch = await prisma.branch.findFirst({
      where: { id: header, organizationId: user.organizationId, isActive: true },
      select: { id: true },
    });
    if (branch) {
      return {
        organizationId: user.organizationId,
        branchId: branch.id,
        allBranches: false,
        defaultBranchId: defaultBranch.id,
      };
    }
  }

  return {
    organizationId: user.organizationId,
    branchId: defaultBranch.id,
    allBranches: false,
    defaultBranchId: defaultBranch.id,
  };
}

export function branchWhere(scope: BranchScope | null): { branchId?: string } {
  if (!scope || scope.allBranches || !scope.branchId) return {};
  return { branchId: scope.branchId };
}

export function writeBranchId(scope: BranchScope | null): string | undefined {
  if (!scope) return undefined;
  return scope.branchId ?? scope.defaultBranchId;
}
