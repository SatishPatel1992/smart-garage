import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const createBody = z.object({
  customerId: z.string().uuid(),
  vehicleId: z.string().uuid().optional().nullable(),
  type: z.enum(['service_due', 'warranty_expiry', 'recall', 'other']).optional().default('service_due'),
  dueDate: z.string().min(8),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional().nullable(),
});

function mapReminder(row: {
  id: string;
  customerId: string;
  vehicleId: string | null;
  type: string;
  dueDate: Date;
  title: string;
  description: string | null;
  createdAt: Date;
  customer: { name: string; phone: string };
  vehicle: { registrationNo: string; make: string; model: string } | null;
}) {
  return {
    id: row.id,
    customerId: row.customerId,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    vehicleId: row.vehicleId,
    vehicleRegistrationNo: row.vehicle?.registrationNo ?? null,
    vehicleLabel: row.vehicle ? `${row.vehicle.make} ${row.vehicle.model}` : null,
    type: row.type,
    dueDate: row.dueDate.toISOString().slice(0, 10),
    title: row.title,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
  };
}

const include = {
  customer: { select: { name: true, phone: true } },
  vehicle: { select: { registrationNo: true, make: true, model: true } },
} as const;

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : undefined;
  const rows = await prisma.reminder.findMany({
    where: {
      organizationId: user.organizationId ?? undefined,
      ...(customerId ? { customerId } : {}),
    },
    include,
    orderBy: { dueDate: 'asc' },
  });
  res.json({ reminders: rows.map(mapReminder) });
});

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const due = new Date(d.dueDate);
  if (Number.isNaN(due.getTime())) {
    res.status(400).json({ error: 'Validation failed', message: 'Due date is invalid.' });
    return;
  }
  const customer = await prisma.customer.findFirst({
    where: {
      id: d.customerId,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
    select: { id: true },
  });
  if (!customer) {
    res.status(404).json({ error: 'Not found', message: 'Customer not found.' });
    return;
  }
  if (d.vehicleId) {
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: d.vehicleId, customerId: customer.id, deletedAt: null },
      select: { id: true },
    });
    if (!vehicle) {
      res.status(404).json({ error: 'Not found', message: 'Vehicle not found for this customer.' });
      return;
    }
  }
  const created = await prisma.reminder.create({
    data: {
      organizationId: user.organizationId ?? undefined,
      customerId: customer.id,
      vehicleId: d.vehicleId ?? null,
      type: d.type,
      dueDate: due,
      title: d.title.trim(),
      description: d.description?.trim() || null,
    },
    include,
  });
  res.status(201).json(mapReminder(created));
});

router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const existing = await prisma.reminder.findFirst({
    where: { id: req.params.id, organizationId: user.organizationId ?? undefined },
    select: { id: true },
  });
  if (!existing) {
    res.status(404).json({ error: 'Not found', message: 'Reminder not found.' });
    return;
  }
  await prisma.reminder.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

export default router;
