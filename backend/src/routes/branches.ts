import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { assertBranchLimit, ensureDefaultBranch, nextBranchCode } from '../lib/branches.js';
import { loadEntitlements } from '../lib/entitlements.js';

const router = Router();
router.use(requireAuth);

const branchBody = z.object({
  name: z.string().min(1).max(200),
  address: z.string().max(500).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  gstin: z.string().max(50).optional().nullable(),
});

function mapBranch(branch: {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  gstin: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: branch.id,
    name: branch.name,
    code: branch.code,
    address: branch.address,
    phone: branch.phone,
    gstin: branch.gstin,
    isDefault: branch.isDefault,
    isActive: branch.isActive,
    createdAt: branch.createdAt.toISOString(),
  };
}

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null; branchId: string | null; role: string | null } }).user;
  if (!user.organizationId) {
    res.json({ branches: [], maxBranches: 1, canCreate: false });
    return;
  }

  await ensureDefaultBranch(user.organizationId);
  const entitlements = await loadEntitlements(user.organizationId);
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: user.organizationId,
      ...(user.role !== 'admin' && user.branchId ? { id: user.branchId } : {}),
    },
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
  });
  const activeCount = branches.filter((branch) => branch.isActive).length;
  res.json({
    branches: branches.map(mapBranch),
    maxBranches: entitlements.usage.maxBranches,
    canCreate: user.role === 'admin' && activeCount < entitlements.usage.maxBranches,
  });
});

router.post('/', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = branchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  await ensureDefaultBranch(user.organizationId);
  try {
    await assertBranchLimit(user.organizationId);
  } catch (error) {
    const err = error as Error & { status?: number; code?: string };
    res.status(err.status ?? 403).json({ error: err.code ?? 'PLAN_LIMIT', message: err.message });
    return;
  }

  const created = await prisma.branch.create({
    data: {
      organizationId: user.organizationId,
      name: parsed.data.name.trim(),
      code: await nextBranchCode(user.organizationId, parsed.data.name),
      address: parsed.data.address?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      gstin: parsed.data.gstin?.trim() || null,
      isDefault: false,
      isActive: true,
    },
  });
  res.status(201).json(mapBranch(created));
});

router.patch('/:id', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = branchBody.partial().extend({ isActive: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const existing = await prisma.branch.findFirst({
    where: { id: req.params.id, organizationId: user.organizationId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Not found', message: 'Branch not found.' });
    return;
  }
  if (existing.isDefault && parsed.data.isActive === false) {
    res.status(400).json({ error: 'Validation failed', message: 'The default branch cannot be deactivated.' });
    return;
  }

  const updated = await prisma.branch.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.name !== undefined && { name: parsed.data.name.trim() }),
      ...(parsed.data.address !== undefined && { address: parsed.data.address?.trim() || null }),
      ...(parsed.data.phone !== undefined && { phone: parsed.data.phone?.trim() || null }),
      ...(parsed.data.gstin !== undefined && { gstin: parsed.data.gstin?.trim() || null }),
      ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
    },
  });
  res.json(mapBranch(updated));
});

export default router;
