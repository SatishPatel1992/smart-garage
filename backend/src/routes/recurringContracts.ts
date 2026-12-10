import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const createBody = z.object({
  customerId: z.string().uuid(),
  vehicleId: z.string().uuid().optional(),
  description: z.string().min(1).max(2000),
  amount: z.number().positive(),
  frequency: z.enum(['monthly', 'quarterly', 'yearly']),
  nextDueDate: z.string().min(8),
});

function mapContract(row: {
  id: string;
  customerId: string;
  vehicleId: string | null;
  description: string;
  amount: { toString(): string };
  frequency: string;
  nextDueDate: Date;
  createdAt: Date;
  customer?: { name: string };
}) {
  return {
    id: row.id,
    customerId: row.customerId,
    customerName: row.customer?.name,
    vehicleId: row.vehicleId,
    description: row.description,
    amount: Number(row.amount),
    frequency: row.frequency,
    nextDueDate: row.nextDueDate.toISOString().split('T')[0],
    createdAt: row.createdAt.toISOString(),
  };
}

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const rows = await prisma.recurringContract.findMany({
    where: { organizationId: user.organizationId ?? undefined },
    include: { customer: { select: { name: true } } },
    orderBy: { nextDueDate: 'asc' },
  });
  res.json({ contracts: rows.map(mapContract) });
});

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const customer = await prisma.customer.findFirst({
    where: {
      id: d.customerId,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
    select: { id: true, name: true },
  });
  if (!customer) {
    res.status(404).json({ error: 'Not found', message: 'Customer not found.' });
    return;
  }
  const due = new Date(d.nextDueDate);
  if (Number.isNaN(due.getTime())) {
    res.status(400).json({ error: 'Validation failed', message: 'Next due date is invalid.' });
    return;
  }
  const created = await prisma.recurringContract.create({
    data: {
      organizationId: user.organizationId ?? undefined,
      customerId: customer.id,
      vehicleId: d.vehicleId ?? null,
      description: d.description.trim(),
      amount: d.amount,
      frequency: d.frequency,
      nextDueDate: due,
    },
    include: { customer: { select: { name: true } } },
  });
  res.status(201).json(mapContract(created));
});

export default router;
