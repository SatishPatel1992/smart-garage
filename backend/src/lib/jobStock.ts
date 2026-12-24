import type { Prisma } from '@prisma/client';

export class StockError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'StockError';
  }
}

type StockLine = {
  description: string;
  type: string;
  quantity: number;
};

function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function findPartByName(
  tx: Prisma.TransactionClient,
  organizationId: string | null,
  name: string,
  branchId?: string | null,
) {
  const parts = await tx.part.findMany({
    where: {
      organizationId: organizationId ?? undefined,
      ...(branchId ? { branchId } : {}),
    },
  });
  return parts.find((part) => nameKey(part.name) === nameKey(name)) ?? null;
}

async function ensurePart(
  tx: Prisma.TransactionClient,
  organizationId: string | null,
  name: string,
  branchId?: string | null,
) {
  const existing = await findPartByName(tx, organizationId, name, branchId);
  if (existing) return existing;
  const code = `JOB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  return tx.part.create({
    data: {
      organizationId: organizationId ?? undefined,
      branchId: branchId ?? undefined,
      code,
      name: name.trim(),
      quantity: 0,
      minQuantity: 0,
      unit: 'piece',
      price: 0,
    },
  });
}

/** Issue or return shelf stock so the job holds exactly the part quantities on its estimate. */
export async function syncJobPartStock(
  tx: Prisma.TransactionClient,
  opts: {
    organizationId: string | null;
    branchId?: string | null;
    jobCardId: string;
    jobNumber: string;
    lines: StockLine[];
  },
): Promise<void> {
  const jobBranchId = opts.branchId ?? (await tx.jobCard.findUnique({
    where: { id: opts.jobCardId },
    select: { branchId: true },
  }))?.branchId;
  const desired = new Map<string, { name: string; qty: number }>();
  for (const line of opts.lines) {
    if (line.type !== 'part') continue;
    const name = line.description.trim();
    const qty = Number(line.quantity);
    if (!name || !(qty > 0)) continue;
    const key = nameKey(name);
    const prev = desired.get(key);
    desired.set(key, { name, qty: round2((prev?.qty ?? 0) + qty) });
  }

  const movements = await tx.stockMovement.findMany({
    where: {
      referenceId: opts.jobCardId,
      type: { in: ['issue_to_job', 'return'] },
    },
    include: { part: true },
  });

  const issued = new Map<string, { name: string; qty: number }>();
  for (const movement of movements) {
    const key = nameKey(movement.part.name);
    const prev = issued.get(key) ?? { name: movement.part.name, qty: 0 };
    prev.qty = round2(prev.qty + -Number(movement.quantity));
    issued.set(key, prev);
  }

  const keys = new Set([...desired.keys(), ...issued.keys()]);
  for (const key of keys) {
    const want = desired.get(key)?.qty ?? 0;
    const alreadyIssued = issued.get(key)?.qty ?? 0;
    const delta = round2(want - alreadyIssued);
    if (Math.abs(delta) < 0.001) continue;

    const name = desired.get(key)?.name ?? issued.get(key)!.name;
    const part = await ensurePart(tx, opts.organizationId, name, jobBranchId);

    if (delta > 0) {
      const onShelf = Number(part.quantity);
      const issueNow = round2(Math.min(delta, Math.max(0, onShelf)));
      if (issueNow < 0.001) continue;
      await tx.stockMovement.create({
        data: {
          partId: part.id,
          type: 'issue_to_job',
          quantity: -issueNow,
          referenceId: opts.jobCardId,
          referenceLabel: opts.jobNumber,
        },
      });
      await tx.part.update({
        where: { id: part.id },
        data: { quantity: { decrement: issueNow } },
      });
    } else {
      const back = round2(-delta);
      await tx.stockMovement.create({
        data: {
          partId: part.id,
          type: 'return',
          quantity: back,
          referenceId: opts.jobCardId,
          referenceLabel: opts.jobNumber,
        },
      });
      await tx.part.update({
        where: { id: part.id },
        data: { quantity: { increment: back } },
      });
    }
  }
}

export async function isInventoryTrackingEnabled(organizationId: string | null): Promise<boolean> {
  if (!organizationId) return false;
  const { prisma } = await import('./prisma.js');
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { settings: true },
  });
  const settings = (org?.settings ?? {}) as { inventoryTrackingEnabled?: boolean };
  return settings.inventoryTrackingEnabled === true;
}

export async function syncApprovedJobStock(
  tx: Prisma.TransactionClient,
  opts: {
    organizationId: string | null;
    jobCardId: string;
    jobNumber: string;
    approved: boolean;
    lines: StockLine[];
  },
): Promise<void> {
  if (!(await isInventoryTrackingEnabled(opts.organizationId))) return;
  await syncJobPartStock(tx, {
    organizationId: opts.organizationId,
    jobCardId: opts.jobCardId,
    jobNumber: opts.jobNumber,
    lines: opts.approved ? opts.lines : [],
  });
}

function estimateLines(lines: Array<{ description: string; type: string; quantity: unknown }>): StockLine[] {
  return lines.map((line) => ({
    description: line.description,
    type: line.type,
    quantity: Number(line.quantity),
  }));
}

/** Use the shelf for approved jobs, or return issued parts when tracking is off. */
export async function syncOpenJobsForTracking(
  organizationId: string | null,
  enabled: boolean,
): Promise<void> {
  const { prisma } = await import('./prisma.js');
  await prisma.$transaction(async (tx) => {
    const jobs = await tx.jobCard.findMany({
      where: {
        deletedAt: null,
        stage: { not: 'delivered' },
        ...(organizationId ? { organizationId } : {}),
        estimates: { some: {} },
      },
      include: {
        estimates: {
          include: { lines: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    for (const job of jobs) {
      const estimate = job.estimates[0];
      if (!estimate) continue;
      const approved = enabled && estimate.status === 'approved';
      await syncJobPartStock(tx, {
        organizationId: job.organizationId,
        branchId: job.branchId,
        jobCardId: job.id,
        jobNumber: job.jobNumber,
        lines: approved ? estimateLines(estimate.lines) : [],
      });
    }
  });
}

export async function issueWaitingJobsForPart(
  tx: Prisma.TransactionClient,
  organizationId: string | null,
  partName: string,
): Promise<void> {
  if (!(await isInventoryTrackingEnabled(organizationId))) return;
  const jobs = await tx.jobCard.findMany({
    where: {
      deletedAt: null,
      stage: { not: 'delivered' },
      ...(organizationId ? { organizationId } : {}),
      estimates: { some: { status: 'approved' } },
    },
    include: {
      estimates: {
        where: { status: 'approved' },
        include: { lines: true },
        take: 1,
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  for (const job of jobs) {
    const estimate = job.estimates[0];
    if (!estimate) continue;
    const needsPart = estimate.lines.some(
      (line) => line.type === 'part' && nameKey(line.description) === nameKey(partName),
    );
    if (!needsPart) continue;
    await syncJobPartStock(tx, {
      organizationId: job.organizationId,
      branchId: job.branchId,
      jobCardId: job.id,
      jobNumber: job.jobNumber,
      lines: estimate.lines.map((line) => ({
        description: line.description,
        type: line.type,
        quantity: Number(line.quantity),
      })),
    });
  }
}

export async function listJobPartNeeds(organizationId: string | null, jobCardId?: string) {
  const { prisma } = await import('./prisma.js');
  const tracking = await isInventoryTrackingEnabled(organizationId);
  if (!tracking) return { inventoryTrackingEnabled: false, jobs: [], buyList: [] };

  await syncOpenJobsForTracking(organizationId, true);

  const jobs = await prisma.jobCard.findMany({
    where: {
      deletedAt: null,
      stage: { not: 'delivered' },
      ...(organizationId ? { organizationId } : {}),
      ...(jobCardId ? { id: jobCardId } : {}),
      estimates: { some: { status: 'approved' } },
    },
    include: {
      customer: { select: { name: true } },
      vehicle: { select: { registrationNo: true } },
      estimates: {
        where: { status: 'approved' },
        include: { lines: true },
        take: 1,
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const parts = await prisma.part.findMany({
    where: { organizationId: organizationId ?? undefined },
    include: { vendor: true },
  });
  const partByName = new Map(parts.map((part) => [nameKey(part.name), part]));

  const movements = await prisma.stockMovement.findMany({
    where: {
      type: { in: ['issue_to_job', 'return'] },
      referenceId: { in: jobs.map((job) => job.id) },
    },
    include: { part: true },
  });

  const jobRows = [];
  const buy = new Map<string, {
    partId: string | null;
    name: string;
    toBuy: number;
    vendorId: string | null;
    vendorName: string | null;
    unitCost: number;
    jobs: Array<{ jobCardId: string; jobNumber: string; quantity: number }>;
  }>();

  for (const job of jobs) {
    const estimate = job.estimates[0];
    if (!estimate) continue;
    const needed = new Map<string, { name: string; qty: number }>();
    for (const line of estimate.lines) {
      if (line.type !== 'part') continue;
      const key = nameKey(line.description);
      const prev = needed.get(key);
      needed.set(key, { name: line.description.trim(), qty: round2((prev?.qty ?? 0) + Number(line.quantity)) });
    }
    const issued = new Map<string, number>();
    for (const movement of movements.filter((row) => row.referenceId === job.id)) {
      const key = nameKey(movement.part.name);
      issued.set(key, round2((issued.get(key) ?? 0) + -Number(movement.quantity)));
    }
    const partRows = [];
    for (const [key, row] of needed) {
      const fromShelf = Math.max(0, issued.get(key) ?? 0);
      const toBuy = round2(Math.max(0, row.qty - fromShelf));
      const part = partByName.get(key);
      partRows.push({
        name: row.name,
        needed: row.qty,
        fromShelf,
        toBuy,
        onShelf: part ? Number(part.quantity) : 0,
      });
      if (toBuy > 0) {
        const current = buy.get(key) ?? {
          partId: part?.id ?? null,
          name: row.name,
          toBuy: 0,
          vendorId: part?.vendorId ?? null,
          vendorName: part?.vendor?.name ?? null,
          unitCost: part?.costPrice != null ? Number(part.costPrice) : Number(part?.price ?? 0),
          jobs: [],
        };
        current.toBuy = round2(current.toBuy + toBuy);
        current.jobs.push({ jobCardId: job.id, jobNumber: job.jobNumber, quantity: toBuy });
        buy.set(key, current);
      }
    }
    jobRows.push({
      jobCardId: job.id,
      jobNumber: job.jobNumber,
      customerName: job.customer.name,
      registrationNo: job.vehicle.registrationNo,
      parts: partRows,
    });
  }

  return {
    inventoryTrackingEnabled: true,
    jobs: jobRows,
    buyList: [...buy.values()],
  };
}

export async function stockByPartName(organizationId: string): Promise<Map<string, number>> {
  const { prisma } = await import('./prisma.js');
  const parts = await prisma.part.findMany({
    where: { organizationId },
    select: { name: true, quantity: true },
  });
  const stock = new Map<string, number>();
  for (const part of parts) {
    stock.set(nameKey(part.name), Number(part.quantity));
  }
  return stock;
}
