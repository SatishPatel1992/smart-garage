import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const createBody = z.object({
  partId: z.string().uuid(),
  type: z.enum(['purchase', 'issue_to_job', 'return']),
  quantity: z.number().positive(),
  referenceId: z.string().max(100).optional(),
  referenceLabel: z.string().max(200).optional(),
  unitCost: z.number().min(0).optional(),
});

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const movements = await prisma.stockMovement.findMany({
    where: {
      part: { organizationId: user.organizationId ?? undefined },
    },
    include: { part: { select: { id: true, code: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({
    movements: movements.map((m) => ({
      id: m.id,
      partId: m.partId,
      partCode: m.part.code,
      partName: m.part.name,
      type: m.type,
      quantity: Number(m.quantity),
      referenceId: m.referenceId,
      referenceLabel: m.referenceLabel,
      unitCost: m.unitCost != null ? Number(m.unitCost) : null,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const part = await prisma.part.findFirst({
    where: { id: d.partId, organizationId: user.organizationId ?? undefined },
  });
  if (!part) {
    res.status(404).json({ error: 'Not found', message: 'Part not found.' });
    return;
  }
  const signed = d.type === 'issue_to_job' ? -d.quantity : d.quantity;
  if (Number(part.quantity) + signed < 0) {
    res.status(400).json({ error: 'Validation failed', message: 'Not enough stock to issue this quantity.' });
    return;
  }

  const created = await prisma.$transaction(async (tx) => {
    const movement = await tx.stockMovement.create({
      data: {
        partId: part.id,
        type: d.type,
        quantity: signed,
        referenceId: d.referenceId ?? null,
        referenceLabel: d.referenceLabel ?? null,
        unitCost: d.unitCost ?? null,
      },
    });
    await tx.part.update({
      where: { id: part.id },
      data: { quantity: { increment: signed } },
    });
    return movement;
  });

  res.status(201).json({
    id: created.id,
    partId: created.partId,
    type: created.type,
    quantity: Number(created.quantity),
    referenceId: created.referenceId,
    referenceLabel: created.referenceLabel,
    unitCost: created.unitCost != null ? Number(created.unitCost) : null,
    createdAt: created.createdAt.toISOString(),
  });
});

export default router;
