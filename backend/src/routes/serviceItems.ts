import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { stockByPartName } from '../lib/jobStock.js';

const router = Router();
router.use(requireAuth);

const createBody = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(['part', 'labour']),
  defaultUnitPrice: z.number().min(0),
  defaultTaxRatePercent: z.number().min(0).max(100),
});

/** GET /service-items?q=&type= – list/search parts and labour for estimate builder */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }

  const q = (req.query.q as string)?.trim() ?? '';
  const type = req.query.type as string | undefined;
  const itemType = type === 'part' || type === 'labour' ? type : undefined;

  if (q) {
    const items = await searchServiceItems(user.organizationId, q, itemType);
    res.json({ items: await withShelfStock(user.organizationId, items) });
    return;
  }

  const items = await prisma.serviceItem.findMany({
    where: {
      organizationId: user.organizationId,
      isActive: true,
      ...(itemType ? { type: itemType } : {}),
    },
    orderBy: [{ name: 'asc' }],
    select: {
      id: true,
      name: true,
      type: true,
      defaultUnitPrice: true,
      defaultTaxRatePercent: true,
    },
  });
  res.json({
    items: await withShelfStock(user.organizationId, items.map((i) => ({
      id: i.id,
      name: i.name,
      type: i.type,
      defaultUnitPrice: Number(i.defaultUnitPrice),
      defaultTaxRatePercent: Number(i.defaultTaxRatePercent),
    }))),
  });
});

async function withShelfStock<T extends { name: string; type: string }>(organizationId: string, items: T[]) {
  const stock = await stockByPartName(organizationId);
  return items.map((item) => ({
    ...item,
    stockQuantity: item.type === 'part' ? (stock.get(item.name.trim().toLowerCase()) ?? 0) : null,
  }));
}

type ServiceItemRow = {
  id: string;
  name: string;
  type: string;
  defaultUnitPrice: unknown;
  defaultTaxRatePercent: unknown;
};

function mapServiceItem(row: ServiceItemRow) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    defaultUnitPrice: Number(row.defaultUnitPrice),
    defaultTaxRatePercent: Number(row.defaultTaxRatePercent),
  };
}

function likeTerm(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function fullTextQuery(value: string): string | null {
  const tokens = value
    .split(/\s+/)
    .map((token) => token.replace(/[+\-><()~*"@]/g, ''))
    .filter((token) => token.length >= 3);
  if (tokens.length === 0) return null;
  return tokens.map((token) => `+${token}*`).join(' ');
}

async function searchServiceItems(organizationId: string, q: string, type?: 'part' | 'labour') {
  const term = likeTerm(q);
  const prefix = `${term}%`;
  const contains = `%${term}%`;
  const seen = new Set<string>();
  const rows: ServiceItemRow[] = [];

  const take = (found: ServiceItemRow[]) => {
    for (const row of found) {
      if (seen.has(row.id) || rows.length >= 20) continue;
      seen.add(row.id);
      rows.push(row);
    }
  };

  const ft = fullTextQuery(q);
  if (ft) {
    try {
      take(type
        ? await prisma.$queryRaw<ServiceItemRow[]>`
            SELECT id, name, type,
                   default_unit_price AS defaultUnitPrice,
                   default_tax_rate_percent AS defaultTaxRatePercent
            FROM service_items
            WHERE organization_id = ${organizationId}
              AND is_active = true
              AND type = ${type}
              AND MATCH(name) AGAINST (${ft} IN BOOLEAN MODE)
            ORDER BY name ASC
            LIMIT 20
          `
        : await prisma.$queryRaw<ServiceItemRow[]>`
            SELECT id, name, type,
                   default_unit_price AS defaultUnitPrice,
                   default_tax_rate_percent AS defaultTaxRatePercent
            FROM service_items
            WHERE organization_id = ${organizationId}
              AND is_active = true
              AND MATCH(name) AGAINST (${ft} IN BOOLEAN MODE)
            ORDER BY name ASC
            LIMIT 20
          `);
    } catch {
      // Full-text index is applied by migration; prefix search still works without it.
    }
  }

  if (rows.length < 20) {
    take(type
      ? await prisma.$queryRaw<ServiceItemRow[]>`
          SELECT id, name, type,
                 default_unit_price AS defaultUnitPrice,
                 default_tax_rate_percent AS defaultTaxRatePercent
          FROM service_items
          WHERE organization_id = ${organizationId}
            AND is_active = true
            AND type = ${type}
            AND name LIKE ${prefix}
          ORDER BY name ASC
          LIMIT 20
        `
      : await prisma.$queryRaw<ServiceItemRow[]>`
          SELECT id, name, type,
                 default_unit_price AS defaultUnitPrice,
                 default_tax_rate_percent AS defaultTaxRatePercent
          FROM service_items
          WHERE organization_id = ${organizationId}
            AND is_active = true
            AND name LIKE ${prefix}
          ORDER BY name ASC
          LIMIT 20
        `);
  }

  if (rows.length < 20) {
    take(type
      ? await prisma.$queryRaw<ServiceItemRow[]>`
          SELECT id, name, type,
                 default_unit_price AS defaultUnitPrice,
                 default_tax_rate_percent AS defaultTaxRatePercent
          FROM service_items
          WHERE organization_id = ${organizationId}
            AND is_active = true
            AND type = ${type}
            AND name LIKE ${contains}
          ORDER BY name ASC
          LIMIT 20
        `
      : await prisma.$queryRaw<ServiceItemRow[]>`
          SELECT id, name, type,
                 default_unit_price AS defaultUnitPrice,
                 default_tax_rate_percent AS defaultTaxRatePercent
          FROM service_items
          WHERE organization_id = ${organizationId}
            AND is_active = true
            AND name LIKE ${contains}
          ORDER BY name ASC
          LIMIT 20
        `);
  }

  return rows.map(mapServiceItem);
}

async function ensureShelfPart(organizationId: string, name: string, price: number) {
  const parts = await prisma.part.findMany({ where: { organizationId }, select: { id: true, name: true } });
  if (parts.some((part) => part.name.trim().toLowerCase() === name.trim().toLowerCase())) return;
  const code = `SI-${Date.now().toString(36).toUpperCase()}`;
  await prisma.part.create({
    data: {
      organizationId,
      code,
      name: name.trim(),
      quantity: 0,
      minQuantity: 0,
      unit: 'piece',
      price,
    },
  });
}

/** POST /service-items – add part or labour item (admin or advisor) */
router.post('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }

  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { name, type, defaultUnitPrice, defaultTaxRatePercent } = parsed.data;
  const created = await prisma.serviceItem.create({
    data: {
      organizationId: user.organizationId,
      name: name.trim(),
      type,
      defaultUnitPrice,
      defaultTaxRatePercent,
      isActive: true,
    },
  });
  if (type === 'part') {
    await ensureShelfPart(user.organizationId, created.name, defaultUnitPrice);
  }
  res.status(201).json({
    id: created.id,
    name: created.name,
    type: created.type,
    defaultUnitPrice: Number(created.defaultUnitPrice),
    defaultTaxRatePercent: Number(created.defaultTaxRatePercent),
    stockQuantity: type === 'part' ? 0 : null,
  });
});

export default router;
