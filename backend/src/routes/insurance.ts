import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';

const router = Router();
router.use(requireAuth);

const nameBody = z.object({
  name: z.string().min(1).max(200),
});

function orgId(req: Request): string | null {
  return (req as Request & { user: { organizationId: string | null } }).user.organizationId;
}

/** GET /insurance-companies – list insurance companies for this garage */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.json({ companies: [] });
    return;
  }
  const list = await prisma.insuranceCompany.findMany({
    where: { organizationId },
    orderBy: { name: 'asc' },
  });
  res.json({ companies: list.map((row) => ({ id: row.id, name: row.name })) });
});

/** POST /insurance-companies – add insurance company */
router.post('/', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = nameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const name = parsed.data.name.trim();
  const existing = await prisma.insuranceCompany.findFirst({
    where: { organizationId, name },
  });
  if (existing) {
    res.status(409).json({ error: 'Conflict', message: 'This insurance company already exists.' });
    return;
  }
  const created = await prisma.insuranceCompany.create({
    data: { organizationId, name },
  });
  res.status(201).json({ id: created.id, name: created.name });
});

/** PATCH /insurance-companies/:id – rename insurance company */
router.patch('/:id', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = nameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const current = await prisma.insuranceCompany.findFirst({
    where: { id: req.params.id, organizationId },
  });
  if (!current) {
    res.status(404).json({ error: 'Not found', message: 'Insurance company not found.' });
    return;
  }
  const name = parsed.data.name.trim();
  const clash = await prisma.insuranceCompany.findFirst({
    where: { organizationId, name, NOT: { id: current.id } },
  });
  if (clash) {
    res.status(409).json({ error: 'Conflict', message: 'This insurance company already exists.' });
    return;
  }
  const updated = await prisma.insuranceCompany.update({
    where: { id: current.id },
    data: { name },
  });
  res.json({ id: updated.id, name: updated.name });
});

/** DELETE /insurance-companies/:id – remove insurance company */
router.delete('/:id', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const current = await prisma.insuranceCompany.findFirst({
    where: { id: req.params.id, organizationId },
  });
  if (!current) {
    res.status(404).json({ error: 'Not found', message: 'Insurance company not found.' });
    return;
  }
  await prisma.insuranceCompany.delete({ where: { id: current.id } });
  res.json({ ok: true });
});

export default router;
