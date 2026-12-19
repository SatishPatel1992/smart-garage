import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function dayBounds(date: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(`${date}T00:00:00+05:30`);
  if (Number.isNaN(start.getTime())) return null;
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

function todayIst(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** GET /payments/day-close?date=YYYY-MM-DD – cash, UPI, card and bank totals for one day */
router.get('/day-close', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIst();
  const bounds = dayBounds(date);
  if (!bounds) {
    res.status(400).json({ error: 'Validation failed', message: 'Use a date like 2026-12-18.' });
    return;
  }

  const payments = await prisma.payment.findMany({
    where: {
      status: 'completed',
      paidAt: { gte: bounds.start, lt: bounds.end },
      invoice: {
        jobCard: {
          deletedAt: null,
          ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        },
      },
    },
    include: {
      invoice: { select: { invoiceNumber: true, jobCard: { select: { jobNumber: true } } } },
    },
    orderBy: { paidAt: 'asc' },
  });

  const totals = { cash: 0, upi: 0, card: 0, bank_transfer: 0 };
  for (const payment of payments) {
    const method = payment.method as keyof typeof totals;
    if (method in totals) totals[method] += Number(payment.amount);
  }
  const collected = totals.cash + totals.upi + totals.card + totals.bank_transfer;

  res.json({
    date,
    cash: Math.round(totals.cash * 100) / 100,
    upi: Math.round(totals.upi * 100) / 100,
    card: Math.round(totals.card * 100) / 100,
    bankTransfer: Math.round(totals.bank_transfer * 100) / 100,
    collected: Math.round(collected * 100) / 100,
    payments: payments.map((payment) => ({
      id: payment.id,
      invoiceNumber: payment.invoice.invoiceNumber,
      jobNumber: payment.invoice.jobCard.jobNumber,
      amount: Number(payment.amount),
      method: payment.method,
      paidAt: payment.paidAt?.toISOString() ?? payment.createdAt.toISOString(),
    })),
  });
});

export default router;
