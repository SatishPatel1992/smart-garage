import type { Prisma } from '@prisma/client';

const defaultServiceItems = [
  { name: 'EGR Service', type: 'labour', defaultUnitPrice: 2850, defaultTaxRatePercent: 18 },
  { name: 'Scanning', type: 'labour', defaultUnitPrice: 800, defaultTaxRatePercent: 18 },
  { name: 'Oil Change', type: 'labour', defaultUnitPrice: 600, defaultTaxRatePercent: 18 },
  { name: 'Brake Pad Set', type: 'part', defaultUnitPrice: 2500, defaultTaxRatePercent: 18 },
  { name: 'Air Filter', type: 'part', defaultUnitPrice: 450, defaultTaxRatePercent: 18 },
  { name: 'AC Gas Refill', type: 'labour', defaultUnitPrice: 1200, defaultTaxRatePercent: 18 },
  { name: 'Wheel Alignment', type: 'labour', defaultUnitPrice: 400, defaultTaxRatePercent: 18 },
  { name: 'Engine Oil (1L)', type: 'part', defaultUnitPrice: 550, defaultTaxRatePercent: 18 },
  { name: 'Coolant', type: 'part', defaultUnitPrice: 380, defaultTaxRatePercent: 18 },
  { name: 'Tyre Replacement', type: 'labour', defaultUnitPrice: 200, defaultTaxRatePercent: 18 },
] as const;

type ServiceItemDelegate = Pick<Prisma.TransactionClient['serviceItem'], 'count' | 'createMany'>;

export async function ensureDefaultServiceItemCatalog(
  serviceItems: ServiceItemDelegate,
  organizationId: string,
): Promise<void> {
  const count = await serviceItems.count({ where: { organizationId } });
  if (count > 0) return;

  await serviceItems.createMany({
    data: defaultServiceItems.map((item) => ({
      ...item,
      organizationId,
      isActive: true,
    })),
  });
}
