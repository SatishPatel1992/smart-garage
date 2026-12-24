import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import {
  GRACE_DAYS,
  PLAN_CATALOG,
  TRIAL_DAYS,
  TRIAL_PLAN_CODE,
  addDays,
  gstBreakdown,
  paiseToInr,
  periodEndForCycle,
  type BillingCycle,
  type FeatureCode,
} from './planCatalog.js';

export type AccessMode = 'none' | 'full' | 'grace' | 'read_only';

export type FeatureMap = Record<string, { enabled: boolean; limitValue: number | null; limitUnit: string | null }>;

export type EntitlementView = {
  active: boolean;
  canUse: boolean;
  canWrite: boolean;
  accessMode: AccessMode;
  reason: string | null;
  reminderDays: number | null;
  usage: {
    users: number;
    maxUsers: number | null;
    branches: number;
    maxBranches: number;
    customers: number;
    vehicles: number;
  };
  features: FeatureMap;
  subscription: {
    id: string;
    status: string;
    billingCycle: string;
    startsAt: string;
    endsAt: string;
    trialStartsAt: string | null;
    trialEndsAt: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    nextBillingAt: string | null;
    graceEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
    cancelledAt: string | null;
    active: boolean;
    plan: {
      code: string;
      name: string;
      description: string;
      priceInr: number;
      monthlyPriceInr: number;
      annualPriceInr: number;
      durationDays: number;
      maxUsers: number | null;
      maxBranches: number;
    };
  } | null;
};

type LoadedSubscription = Prisma.SubscriptionGetPayload<{ include: { plan: { include: { features: true } } } }>;

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function featureMap(plan: LoadedSubscription['plan']): FeatureMap {
  const map: FeatureMap = {};
  for (const feature of plan.features) {
    map[feature.featureCode] = {
      enabled: feature.featureEnabled,
      limitValue: feature.limitValue,
      limitUnit: feature.limitUnit,
    };
  }
  if (!map.MAX_USERS) {
    map.MAX_USERS = { enabled: true, limitValue: plan.maxUsers, limitUnit: 'users' };
  }
  if (!map.MAX_BRANCHES) {
    map.MAX_BRANCHES = { enabled: true, limitValue: plan.maxBranches, limitUnit: 'branches' };
  }
  return map;
}

function periodEndOf(row: LoadedSubscription): Date {
  return row.currentPeriodEnd ?? row.endsAt;
}

export function evaluateAccess(row: LoadedSubscription | null, now = new Date()): {
  accessMode: AccessMode;
  status: string;
  canUse: boolean;
  canWrite: boolean;
  reminderDays: number | null;
  reason: string | null;
} {
  if (!row) {
    return {
      accessMode: 'none',
      status: 'none',
      canUse: false,
      canWrite: false,
      reminderDays: null,
      reason: 'Complete garage onboarding to start the 14-day Professional trial.',
    };
  }

  const periodEnd = periodEndOf(row);
  const graceEndsAt = row.graceEndsAt ?? addDays(periodEnd, GRACE_DAYS);
  const cancelledButPaid = row.cancelAtPeriodEnd && now.getTime() < periodEnd.getTime();
  const inPaidWindow =
    (row.status === 'trialing' || row.status === 'active' || cancelledButPaid) && now.getTime() < periodEnd.getTime();

  if (inPaidWindow) {
    const msLeft = periodEnd.getTime() - now.getTime();
    const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
    const reminderDays = row.status === 'trialing' && (daysLeft === 7 || daysLeft === 3 || daysLeft === 1) ? daysLeft : null;
    return {
      accessMode: 'full',
      status: row.status === 'trialing' ? 'trialing' : 'active',
      canUse: true,
      canWrite: true,
      reminderDays,
      reason: null,
    };
  }

  if (now.getTime() < graceEndsAt.getTime() && row.status !== 'suspended') {
    return {
      accessMode: 'grace',
      status: 'past_due',
      canUse: true,
      canWrite: true,
      reminderDays: null,
      reason: 'Your trial or billing period has ended. Subscribe within the 7-day grace period to keep full access.',
    };
  }

  if (row.status === 'suspended') {
    return {
      accessMode: 'read_only',
      status: 'suspended',
      canUse: true,
      canWrite: false,
      reminderDays: null,
      reason: 'This subscription is suspended. Garage records stay available in read-only mode.',
    };
  }

  return {
    accessMode: 'read_only',
    status: row.status === 'cancelled' ? 'cancelled' : 'expired',
    canUse: true,
    canWrite: false,
    reminderDays: null,
    reason: 'Your subscription has ended. Records are preserved in read-only mode until you subscribe.',
  };
}

async function syncLifecycle(row: LoadedSubscription, now = new Date()): Promise<LoadedSubscription> {
  const access = evaluateAccess(row, now);
  if (access.status === row.status) return row;
  if (row.status === 'cancelled' && access.accessMode === 'full') return row;

  const updated = await prisma.subscription.update({
    where: { id: row.id },
    data: {
      status: access.status === 'none' ? row.status : access.status,
      graceEndsAt: row.graceEndsAt ?? addDays(periodEndOf(row), GRACE_DAYS),
    },
    include: { plan: { include: { features: true } } },
  });
  return updated;
}

export async function loadEntitlements(organizationId: string | null): Promise<EntitlementView> {
  if (!organizationId) {
    return emptyEntitlements('This account is not linked to a garage.');
  }

  let row = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: { include: { features: true } } },
  });

  if (!row) {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    const settings = (org?.settings as { onboardingCompleted?: boolean } | null) ?? null;
    if (settings?.onboardingCompleted) {
      await startTrial(organizationId);
      row = await prisma.subscription.findUnique({
        where: { organizationId },
        include: { plan: { include: { features: true } } },
      });
    }
  }

  if (row) row = await syncLifecycle(row);

  const [users, customers, vehicles, branches] = await Promise.all([
    prisma.user.count({ where: { organizationId, isActive: true } }),
    prisma.customer.count({ where: { organizationId } }),
    prisma.vehicle.count({ where: { customer: { organizationId } } }),
    prisma.branch.count({ where: { organizationId, isActive: true } }),
  ]);

  if (!row) {
    return {
      ...emptyEntitlements('Complete garage onboarding to start the 14-day Professional trial.'),
      usage: { users, maxUsers: null, branches: Math.max(branches, 1), maxBranches: 1, customers, vehicles },
    };
  }

  const access = evaluateAccess(row);
  const features = featureMap(row.plan);
  return {
    active: access.canUse,
    canUse: access.canUse,
    canWrite: access.canWrite,
    accessMode: access.accessMode,
    reason: access.reason,
    reminderDays: access.reminderDays,
    usage: {
      users,
      maxUsers: features.MAX_USERS?.limitValue ?? row.plan.maxUsers,
      branches: Math.max(branches, 1),
      maxBranches: features.MAX_BRANCHES?.limitValue ?? row.plan.maxBranches,
      customers,
      vehicles,
    },
    features,
    subscription: {
      id: row.id,
      status: access.status,
      billingCycle: row.billingCycle,
      startsAt: row.startsAt.toISOString(),
      endsAt: periodEndOf(row).toISOString(),
      trialStartsAt: iso(row.trialStartsAt),
      trialEndsAt: iso(row.trialEndsAt),
      currentPeriodStart: iso(row.currentPeriodStart ?? row.startsAt),
      currentPeriodEnd: iso(periodEndOf(row)),
      nextBillingAt: iso(row.nextBillingAt),
      graceEndsAt: iso(row.graceEndsAt ?? addDays(periodEndOf(row), GRACE_DAYS)),
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      cancelledAt: iso(row.cancelledAt),
      active: access.canUse,
      plan: {
        code: row.plan.code,
        name: row.plan.name,
        description: row.plan.description,
        priceInr: Number(row.plan.priceInr),
        monthlyPriceInr: paiseToInr(row.plan.monthlyPricePaise),
        annualPriceInr: paiseToInr(row.plan.annualPricePaise),
        durationDays: row.plan.durationDays,
        maxUsers: row.plan.maxUsers,
        maxBranches: row.plan.maxBranches,
      },
    },
  };
}

function emptyEntitlements(reason: string): EntitlementView {
  return {
    active: false,
    canUse: false,
    canWrite: false,
    accessMode: 'none',
    reason,
    reminderDays: null,
    usage: { users: 0, maxUsers: null, branches: 1, maxBranches: 1, customers: 0, vehicles: 0 },
    features: {},
    subscription: null,
  };
}

export function hasFeature(entitlements: EntitlementView, feature: FeatureCode): boolean {
  if (feature === 'MAX_USERS' || feature === 'MAX_BRANCHES') return true;
  return entitlements.features[feature]?.enabled === true;
}

export async function startTrial(organizationId: string): Promise<EntitlementView> {
  const existing = await prisma.subscription.findUnique({ where: { organizationId } });
  if (existing) return loadEntitlements(organizationId);

  const plan = await prisma.subscriptionPlan.findUnique({ where: { code: TRIAL_PLAN_CODE } });
  if (!plan) throw new Error('Professional plan is not configured.');

  const startsAt = new Date();
  const endsAt = addDays(startsAt, TRIAL_DAYS);
  const created = await prisma.subscription.create({
    data: {
      organizationId,
      planId: plan.id,
      billingCycle: 'monthly',
      status: 'trialing',
      startsAt,
      endsAt,
      trialStartsAt: startsAt,
      trialEndsAt: endsAt,
      currentPeriodStart: startsAt,
      currentPeriodEnd: endsAt,
      nextBillingAt: endsAt,
      graceEndsAt: addDays(endsAt, GRACE_DAYS),
      planSnapshot: planSnapshot(plan, 'monthly'),
    },
  });

  await prisma.subscriptionAuditLog.create({
    data: {
      organizationId,
      subscriptionId: created.id,
      action: 'trial_started',
      toPlanCode: plan.code,
      details: { trialDays: TRIAL_DAYS },
    },
  });

  return loadEntitlements(organizationId);
}

function planSnapshot(plan: { code: string; name: string; monthlyPricePaise: number; annualPricePaise: number }, cycle: BillingCycle) {
  return {
    code: plan.code,
    name: plan.name,
    billingCycle: cycle,
    monthlyPricePaise: plan.monthlyPricePaise,
    annualPricePaise: plan.annualPricePaise,
    capturedAt: new Date().toISOString(),
  };
}

export async function activatePaidPlan(params: {
  organizationId: string;
  planCode: string;
  billingCycle: BillingCycle;
  gateway?: string | null;
  gatewayPaymentId?: string | null;
  gatewayOrderId?: string | null;
}): Promise<EntitlementView> {
  const plan = await prisma.subscriptionPlan.findFirst({ where: { code: params.planCode, isActive: true } });
  if (!plan) throw new Error('That plan is not available.');

  const existing = await prisma.subscription.findUnique({
    where: { organizationId: params.organizationId },
    include: { plan: true },
  });

  const startsAt = new Date();
  const endsAt = periodEndForCycle(startsAt, params.billingCycle);
  const data = {
    planId: plan.id,
    billingCycle: params.billingCycle,
    status: 'active',
    startsAt,
    endsAt,
    currentPeriodStart: startsAt,
    currentPeriodEnd: endsAt,
    nextBillingAt: endsAt,
    graceEndsAt: addDays(endsAt, GRACE_DAYS),
    cancelAtPeriodEnd: false,
    cancelledAt: null,
    gateway: params.gateway ?? existing?.gateway ?? null,
    gatewaySubscriptionId: existing?.gatewaySubscriptionId ?? null,
    planSnapshot: planSnapshot(plan, params.billingCycle),
  };

  const subscription = existing
    ? await prisma.subscription.update({ where: { id: existing.id }, data })
    : await prisma.subscription.create({ data: { organizationId: params.organizationId, ...data } });

  await prisma.subscriptionAuditLog.create({
    data: {
      organizationId: params.organizationId,
      subscriptionId: subscription.id,
      action: existing ? 'plan_changed' : 'subscription_activated',
      fromPlanCode: existing?.plan.code ?? null,
      toPlanCode: plan.code,
      details: { billingCycle: params.billingCycle, gatewayPaymentId: params.gatewayPaymentId ?? null },
    },
  });

  return loadEntitlements(params.organizationId);
}

export async function cancelAtPeriodEnd(organizationId: string): Promise<EntitlementView> {
  const existing = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  if (!existing) throw new Error('No subscription found.');

  await prisma.subscription.update({
    where: { id: existing.id },
    data: { cancelAtPeriodEnd: true, cancelledAt: new Date() },
  });
  await prisma.subscriptionAuditLog.create({
    data: {
      organizationId,
      subscriptionId: existing.id,
      action: 'cancel_at_period_end',
      fromPlanCode: existing.plan.code,
      details: { endsAt: (existing.currentPeriodEnd ?? existing.endsAt).toISOString() },
    },
  });
  return loadEntitlements(organizationId);
}

export async function assertUserLimit(organizationId: string): Promise<void> {
  const entitlements = await loadEntitlements(organizationId);
  const maxUsers = entitlements.usage.maxUsers;
  if (maxUsers != null && entitlements.usage.users >= maxUsers) {
    const error = new Error(`This plan allows up to ${maxUsers} users. Upgrade to add more staff.`) as Error & { status?: number; code?: string };
    error.status = 403;
    error.code = 'PLAN_LIMIT';
    throw error;
  }
}

export function priceForCycle(plan: { monthlyPricePaise: number; annualPricePaise: number }, cycle: BillingCycle): number {
  return cycle === 'annual' ? plan.annualPricePaise : plan.monthlyPricePaise;
}

export async function nextInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `AC-SUB-${year}-`;
  const latest = await prisma.subscriptionInvoice.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: 'desc' },
    select: { invoiceNumber: true },
  });
  const current = latest ? Number(latest.invoiceNumber.slice(prefix.length)) : 0;
  return `${prefix}${String(current + 1).padStart(4, '0')}`;
}

export async function recordPaidInvoice(params: {
  organizationId: string;
  subscriptionId: string;
  paymentId: string;
  taxablePaise: number;
}): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: params.organizationId },
    select: { name: true, gstin: true, address: true },
  });
  const tax = gstBreakdown(params.taxablePaise);
  await prisma.subscriptionInvoice.create({
    data: {
      organizationId: params.organizationId,
      subscriptionId: params.subscriptionId,
      paymentId: params.paymentId,
      invoiceNumber: await nextInvoiceNumber(),
      billingName: org?.name ?? null,
      billingGstin: org?.gstin ?? null,
      billingAddress: org?.address ?? null,
      taxablePaise: params.taxablePaise,
      cgstPaise: tax.cgstPaise,
      sgstPaise: tax.sgstPaise,
      igstPaise: 0,
      totalPaise: tax.totalPaise,
      status: 'paid',
    },
  });
}

export function publicPlan(plan: {
  code: string;
  name: string;
  description: string;
  monthlyPricePaise: number;
  annualPricePaise: number;
  maxUsers: number | null;
  maxBranches: number;
  features?: Array<{ featureCode: string; featureEnabled: boolean; limitValue: number | null }>;
}) {
  const catalog = PLAN_CATALOG.find((item) => item.code === plan.code);
  const monthly = paiseToInr(plan.monthlyPricePaise);
  const annual = paiseToInr(plan.annualPricePaise);
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceInr: monthly,
    durationDays: 30,
    monthlyPriceInr: monthly,
    annualPriceInr: annual,
    monthlyPricePaise: plan.monthlyPricePaise,
    annualPricePaise: plan.annualPricePaise,
    annualSavingsInr: monthly * 12 - annual,
    maxUsers: plan.maxUsers,
    maxBranches: plan.maxBranches,
    currency: 'INR',
    gstExclusive: true,
    recommended: plan.code === 'professional',
    highlights: catalog?.highlights ?? [],
    features: (plan.features ?? []).map((feature) => ({
      code: feature.featureCode,
      enabled: feature.featureEnabled,
      limitValue: feature.limitValue,
    })),
  };
}
