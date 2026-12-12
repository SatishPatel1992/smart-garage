import { prisma } from './prisma.js';

export type SubscriptionView = {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
  plan: {
    code: string;
    name: string;
    description: string;
    priceInr: number;
    durationDays: number;
    maxUsers: number | null;
  };
};

export function subscriptionIsActive(status: string, endsAt: Date, now = new Date()): boolean {
  return status === 'active' && endsAt.getTime() > now.getTime();
}

export async function loadSubscription(organizationId: string | null): Promise<SubscriptionView | null> {
  if (!organizationId) return null;
  const row = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  if (!row) return null;
  return {
    id: row.id,
    status: subscriptionIsActive(row.status, row.endsAt) ? 'active' : 'expired',
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    active: subscriptionIsActive(row.status, row.endsAt),
    plan: {
      code: row.plan.code,
      name: row.plan.name,
      description: row.plan.description,
      priceInr: Number(row.plan.priceInr),
      durationDays: row.plan.durationDays,
      maxUsers: row.plan.maxUsers,
    },
  };
}
