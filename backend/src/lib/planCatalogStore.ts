import { prisma } from './prisma.js';
import { PLAN_CATALOG } from './planCatalog.js';

export async function ensurePlanCatalog(): Promise<void> {
  for (const plan of PLAN_CATALOG) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      create: {
        id: plan.id,
        code: plan.code,
        name: plan.name,
        description: plan.description,
        priceInr: plan.monthlyPricePaise / 100,
        durationDays: 30,
        monthlyPricePaise: plan.monthlyPricePaise,
        annualPricePaise: plan.annualPricePaise,
        currency: 'INR',
        maxUsers: plan.maxUsers,
        maxBranches: plan.maxBranches,
        isActive: true,
        sortOrder: plan.sortOrder,
      },
      update: {
        name: plan.name,
        description: plan.description,
        priceInr: plan.monthlyPricePaise / 100,
        durationDays: 30,
        monthlyPricePaise: plan.monthlyPricePaise,
        annualPricePaise: plan.annualPricePaise,
        currency: 'INR',
        maxUsers: plan.maxUsers,
        maxBranches: plan.maxBranches,
        isActive: true,
        sortOrder: plan.sortOrder,
      },
    });

    const stored = await prisma.subscriptionPlan.findUnique({ where: { code: plan.code }, select: { id: true } });
    if (!stored) continue;

    for (const feature of plan.features) {
      await prisma.planFeature.upsert({
        where: { planId_featureCode: { planId: stored.id, featureCode: feature.featureCode } },
        create: {
          planId: stored.id,
          featureCode: feature.featureCode,
          featureEnabled: feature.featureEnabled,
          limitValue: feature.limitValue,
          limitUnit: feature.limitUnit,
        },
        update: {
          featureEnabled: feature.featureEnabled,
          limitValue: feature.limitValue,
          limitUnit: feature.limitUnit,
        },
      });
    }
  }
}
