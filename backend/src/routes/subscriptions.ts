import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { loadSubscription } from '../lib/subscriptionAccess.js';

const router = Router();

function mapPlan(plan: {
  code: string;
  name: string;
  description: string;
  priceInr: { toString(): string } | number;
  durationDays: number;
  maxUsers: number | null;
}) {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceInr: Number(plan.priceInr),
    durationDays: plan.durationDays,
    maxUsers: plan.maxUsers,
  };
}

/** GET /subscriptions/plans – public catalogue */
router.get('/plans', async (_req: Request, res: Response): Promise<void> => {
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  res.json({ plans: plans.map(mapPlan) });
});

router.use(requireAuth);

/** GET /subscriptions/current – whether this garage can use the portal */
router.get('/current', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const subscription = await loadSubscription(user.organizationId);
  res.json({
    active: subscription?.active === true,
    reason: subscription?.active
      ? null
      : subscription
        ? 'Your subscription has ended. Choose a plan to continue.'
        : 'Choose a subscription to use the portal.',
    subscription,
  });
});

const activateBody = z.object({
  planCode: z.string().min(2).max(40),
});

/** POST /subscriptions – start or renew the garage subscription (admin) */
router.post('/', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = activateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const plan = await prisma.subscriptionPlan.findFirst({
    where: { code: parsed.data.planCode, isActive: true },
  });
  if (!plan) {
    res.status(404).json({ error: 'Not found', message: 'That plan is not available.' });
    return;
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt);
  endsAt.setDate(endsAt.getDate() + plan.durationDays);

  await prisma.subscription.upsert({
    where: { organizationId: user.organizationId },
    create: {
      organizationId: user.organizationId,
      planId: plan.id,
      status: 'active',
      startsAt,
      endsAt,
    },
    update: {
      planId: plan.id,
      status: 'active',
      startsAt,
      endsAt,
    },
  });

  const subscription = await loadSubscription(user.organizationId);
  res.status(201).json({
    active: true,
    reason: null,
    subscription,
  });
});

export default router;
