import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { getNextDocumentNumber } from '../lib/documentNumber.js';
import { rejectIfDelivered } from '../lib/deliveredLock.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../lib/dbError.js';
import { branchWhere, resolveBranchScope } from '../lib/branches.js';
import { computePartyInvoice, toEstimateMoneyLines } from '../lib/gstDiscount.js';

const router = Router();

/**
 * Public invoice view by ID (for customer links).
 * This route is intentionally registered before authentication middleware.
 */
router.get('/public/:id', asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const invoice = await prisma.invoice.findUnique({
    where: { id: req.params.id },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      estimate: {
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      },
      jobCard: {
        include: {
          customer: true,
          vehicle: true,
          insuranceCompany: true,
          organization: true,
          branch: true,
        },
      },
    },
  });

  if (!invoice || invoice.jobCard.deletedAt) {
    res.status(404).json({ error: 'Not found', message: 'Invoice not found.' });
    return;
  }

  res.json({
    id: invoice.id,
    jobCardId: invoice.jobCardId,
    estimateId: invoice.estimateId ?? undefined,
    billToType: (invoice.billToType ?? 'customer') as 'customer' | 'insurance',
    invoiceNumber: invoice.invoiceNumber,
    format: invoice.format ?? 'tax',
    partsAmount: toNum(invoice.partsAmount),
    labourAmount: toNum(invoice.labourAmount),
    taxAmount: toNum(invoice.taxAmount),
    discountAmount: toNum(invoice.discountAmount),
    totalAmount: toNum(invoice.totalAmount),
    paidAmount: toNum(invoice.paidAmount),
    createdAt: invoice.createdAt.toISOString(),
    lines: invoice.lines.map((line) => ({
      id: line.id,
      description: line.description,
      type: line.type,
      quantity: toNum(line.quantity),
      unitPrice: toNum(line.unitPrice),
      amount: toNum(line.amount),
    })),
    estimate: invoice.estimate ? {
      id: invoice.estimate.id,
      estimateNumber: invoice.estimate.estimateNumber,
      jobCardId: invoice.estimate.jobCardId,
      status: invoice.estimate.status,
      totalAmount: toNum(invoice.estimate.totalAmount),
      discountAmount: toNum(invoice.estimate.discountAmount),
      validUntil: invoice.estimate.validUntil?.toISOString().split('T')[0],
      sentAt: invoice.estimate.sentAt?.toISOString(),
      approvedAt: invoice.estimate.approvedAt?.toISOString(),
      rejectedAt: invoice.estimate.rejectedAt?.toISOString(),
      createdAt: invoice.estimate.createdAt.toISOString(),
      updatedAt: invoice.estimate.updatedAt.toISOString(),
      revisions: [],
      lines: invoice.estimate.lines.map((line) => ({
        id: line.id,
        description: line.description,
        type: line.type,
        quantity: toNum(line.quantity),
        unitPrice: toNum(line.unitPrice),
        amount: toNum(line.amount),
        insurancePayableMode: line.insurancePayableMode as 'percent' | 'rupees' | undefined,
        insurancePayableValue: line.insurancePayableValue == null ? undefined : toNum(line.insurancePayableValue),
      })),
    } : null,
    job: {
      id: invoice.jobCard.id,
      jobNumber: invoice.jobCard.jobNumber,
      customer: {
        id: invoice.jobCard.customer.id,
        name: invoice.jobCard.customer.name,
        phone: invoice.jobCard.customer.phone,
        email: invoice.jobCard.customer.email ?? undefined,
        address: invoice.jobCard.customer.address ?? undefined,
        gstin: invoice.jobCard.customer.gstin ?? undefined,
      },
      vehicle: {
        id: invoice.jobCard.vehicle.id,
        registrationNo: invoice.jobCard.vehicle.registrationNo,
        make: invoice.jobCard.vehicle.make,
        model: invoice.jobCard.vehicle.model,
        year: invoice.jobCard.vehicle.year ?? undefined,
        vin: invoice.jobCard.vehicle.vin ?? undefined,
        type: invoice.jobCard.vehicle.type ?? undefined,
        fuel: invoice.jobCard.vehicle.fuel ?? undefined,
      },
      insuranceCompanyId: invoice.jobCard.insuranceCompanyId ?? undefined,
      insuranceCompany: invoice.jobCard.insuranceCompany ? {
        id: invoice.jobCard.insuranceCompany.id,
        name: invoice.jobCard.insuranceCompany.name,
      } : undefined,
      branch: invoice.jobCard.branch ? {
        id: invoice.jobCard.branch.id,
        name: invoice.jobCard.branch.name,
        address: invoice.jobCard.branch.address,
        phone: invoice.jobCard.branch.phone,
        gstin: invoice.jobCard.branch.gstin,
      } : undefined,
      complaints: invoice.jobCard.complaints,
      odometerReading: invoice.jobCard.odometerReading,
      photos: [],
      stage: invoice.jobCard.stage,
      intakeMode: invoice.jobCard.intakeMode,
      scheduledAt: invoice.jobCard.scheduledAt?.toISOString(),
      assignedMechanicId: invoice.jobCard.assignedMechanicId ?? undefined,
      createdAt: invoice.jobCard.createdAt.toISOString(),
      updatedAt: invoice.jobCard.updatedAt.toISOString(),
    },
    organization: {
      name: invoice.jobCard.organization?.name ?? 'AutoCare',
      address: invoice.jobCard.organization?.address,
      phone: invoice.jobCard.organization?.phone,
      gstin: invoice.jobCard.organization?.gstin,
    },
  });
}));

router.use(requireAuth);

const invoiceLineBody = z.object({
  description: z.string().min(1).max(2000),
  type: z.enum(['part', 'labour']),
  quantity: z.number().min(0),
  unitPrice: z.number().min(0),
  amount: z.number().min(0),
});

const createBody = z.object({
  jobCardId: z.string().uuid(),
  estimateId: z.string().uuid(),
  format: z.enum(['proforma', 'tax']).optional().default('tax'),
  partsAmount: z.number().min(0),
  labourAmount: z.number().min(0),
  taxAmount: z.number().min(0),
  discountAmount: z.number().min(0).optional().default(0),
  totalAmount: z.number().min(0),
  lines: z.array(invoiceLineBody).min(1).max(200),
});

const recordPaymentBody = z.object({
  paidAmount: z.number().min(0),
  method: z.enum(['cash', 'upi', 'card', 'bank_transfer']).optional(),
  amount: z.number().optional(),
});

function toNum(v: unknown): number {
  if (typeof v === 'number' && !isNaN(v)) return v;
  if (v != null && typeof (v as { toNumber?: () => number }).toNumber === 'function') return (v as { toNumber: () => number }).toNumber();
  return Number(v);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function refreshUnpaidInvoiceTotals(jobCardId: string): Promise<void> {
  const estimate = await prisma.estimate.findFirst({
    where: { jobCardId, status: 'approved' },
    include: { lines: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!estimate) return;

  const invoices = await prisma.invoice.findMany({ where: { jobCardId } });
  const unpaid = invoices.filter((inv) => toNum(inv.paidAmount) <= 0);
  if (unpaid.length === 0) return;

  const moneyLines = toEstimateMoneyLines(estimate.lines, toNum);
  const discountAmount = toNum(estimate.discountAmount);
  const hasInsuranceSplit = estimate.lines.some((line) => {
    if (!line.insurancePayableMode) return false;
    const value = toNum(line.insurancePayableValue);
    return !isNaN(value) && value > 0;
  });

  for (const invoice of unpaid) {
    const party = hasInsuranceSplit
      ? (invoice.billToType === 'insurance' ? 'insurance' : 'customer')
      : 'full';
    const computed = computePartyInvoice(moneyLines, discountAmount, party);
    const same =
      round2(toNum(invoice.totalAmount)) === computed.totalAmount &&
      round2(toNum(invoice.taxAmount)) === computed.taxAmount &&
      round2(toNum(invoice.discountAmount)) === computed.discountAmount;
    if (same) continue;
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        partsAmount: computed.partsAmount,
        labourAmount: computed.labourAmount,
        taxAmount: computed.taxAmount,
        discountAmount: computed.discountAmount,
        totalAmount: computed.totalAmount,
      },
    });
  }
}

function mapInvoiceToDto(inv: {
  id: string;
  jobCardId: string;
  estimateId: string | null;
  billToType: string | null;
  invoiceNumber: string;
  format: string | null;
  partsAmount: unknown;
  labourAmount: unknown;
  taxAmount: unknown;
  discountAmount: unknown;
  totalAmount: unknown;
  paidAmount: unknown;
  pdfUrl: string | null;
  createdAt: Date;
  lines: Array<{ id: string; description: string; type: string; quantity: unknown; unitPrice: unknown; amount: unknown }>;
}) {
  return {
    id: inv.id,
    jobCardId: inv.jobCardId,
    estimateId: inv.estimateId ?? undefined,
    billToType: (inv.billToType ?? 'customer') as 'customer' | 'insurance',
    invoiceNumber: inv.invoiceNumber,
    format: inv.format ?? 'tax',
    partsAmount: toNum(inv.partsAmount),
    labourAmount: toNum(inv.labourAmount),
    taxAmount: toNum(inv.taxAmount),
    discountAmount: toNum(inv.discountAmount),
    totalAmount: toNum(inv.totalAmount),
    paidAmount: toNum(inv.paidAmount),
    pdfUrl: inv.pdfUrl ?? undefined,
    createdAt: inv.createdAt.toISOString(),
    lines: inv.lines.map((l) => ({
      id: l.id,
      description: l.description,
      type: l.type,
      quantity: toNum(l.quantity),
      unitPrice: toNum(l.unitPrice),
      amount: toNum(l.amount),
    })),
  };
}

/** POST /invoices – create invoice from approved estimate */
router.post('/', asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { id: string; organizationId: string | null } }).user;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const {
    jobCardId,
    estimateId,
    format,
  } = parsed.data;

  const job = await prisma.jobCard.findFirst({
    where: {
      id: jobCardId,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
  });
  if (!job) {
    res.status(404).json({ error: 'Not found', message: 'Job card not found.' });
    return;
  }

  if (rejectIfDelivered(res, job.stage)) return;

  const estimate = await prisma.estimate.findFirst({
    where: {
      id: estimateId,
      jobCardId,
      status: 'approved',
      jobCard: {
        deletedAt: null,
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
      },
    },
  });
  if (!estimate) {
    res.status(400).json({ error: 'Bad request', message: 'Estimate not found or not approved for this job.' });
    return;
  }

  const existingInvoices = await prisma.invoice.findMany({
    where: { jobCardId },
  });
  if (existingInvoices.length > 0) {
    res.status(409).json({ error: 'Conflict', message: 'Invoice(s) already exist for this job.' });
    return;
  }

  const jobWithInsurance = await prisma.jobCard.findFirst({
    where: {
      id: jobCardId,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
    include: { insuranceCompany: true },
  });
  const estimateWithLines = await prisma.estimate.findFirst({
    where: {
      id: estimateId,
      jobCardId,
      status: 'approved',
    },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
    },
  });

  const hasInsuranceSplit =
    !!jobWithInsurance?.insuranceCompanyId &&
    !!estimateWithLines?.lines.some((l) => {
      if (!l.insurancePayableMode) return false;
      const value = toNum(l.insurancePayableValue);
      return !isNaN(value) && value > 0;
    });

  if (hasInsuranceSplit && jobWithInsurance && estimateWithLines) {
    const moneyLines = toEstimateMoneyLines(estimateWithLines.lines, toNum);
    const discountAmount = toNum(estimateWithLines.discountAmount);
    const customerInvoice = computePartyInvoice(moneyLines, discountAmount, 'customer');
    const insuranceInvoice = computePartyInvoice(moneyLines, discountAmount, 'insurance');
    const customerInvoiceLines = customerInvoice.lines.map((line, index) => ({ ...line, sortOrder: index }));
    const insuranceInvoiceLines = insuranceInvoice.lines.map((line, index) => ({ ...line, sortOrder: index }));

    const invNum1 = await getNextDocumentNumber('invoice_number', 'INV');
    const invNum2 = await getNextDocumentNumber('invoice_number', 'INV');

    const created = await prisma.$transaction(async (tx) => {
      const invCustomer = await tx.invoice.create({
        data: {
          jobCardId,
          estimateId,
          billToType: 'customer',
          invoiceNumber: invNum1,
          format,
          partsAmount: customerInvoice.partsAmount,
          labourAmount: customerInvoice.labourAmount,
          taxAmount: customerInvoice.taxAmount,
          discountAmount: customerInvoice.discountAmount,
          totalAmount: customerInvoice.totalAmount,
          paidAmount: 0,
          lines: {
            create: customerInvoiceLines.length > 0
              ? customerInvoiceLines
              : [{
                sortOrder: 0,
                description: 'Customer payable',
                type: 'labour',
                quantity: 1,
                unitPrice: customerInvoice.taxableValue,
                amount: customerInvoice.taxableValue,
              }],
          },
        },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      });
      const invInsurance = await tx.invoice.create({
        data: {
          jobCardId,
          estimateId,
          billToType: 'insurance',
          invoiceNumber: invNum2,
          format,
          partsAmount: insuranceInvoice.partsAmount,
          labourAmount: insuranceInvoice.labourAmount,
          taxAmount: insuranceInvoice.taxAmount,
          discountAmount: insuranceInvoice.discountAmount,
          totalAmount: insuranceInvoice.totalAmount,
          paidAmount: 0,
          lines: {
            create: insuranceInvoiceLines.length > 0
              ? insuranceInvoiceLines
              : [{
                sortOrder: 0,
                description: 'Insurance claim',
                type: 'labour',
                quantity: 1,
                unitPrice: insuranceInvoice.taxableValue,
                amount: insuranceInvoice.taxableValue,
              }],
          },
        },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      });
      return [invCustomer, invInsurance] as const;
    });

    res.status(201).json({
      invoices: [mapInvoiceToDto(created[0]), mapInvoiceToDto(created[1])],
    });
    return;
  }

  const invoiceNumber = await getNextDocumentNumber('invoice_number', 'INV');
  const fullInvoice = computePartyInvoice(
    toEstimateMoneyLines(estimateWithLines?.lines ?? [], toNum),
    toNum(estimateWithLines?.discountAmount ?? 0),
    'full',
  );

  const invoice = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.create({
      data: {
        jobCardId,
        estimateId,
        billToType: 'customer',
        invoiceNumber,
        format,
        partsAmount: fullInvoice.partsAmount,
        labourAmount: fullInvoice.labourAmount,
        taxAmount: fullInvoice.taxAmount,
        discountAmount: fullInvoice.discountAmount,
        totalAmount: fullInvoice.totalAmount,
        paidAmount: 0,
        lines: {
          create: fullInvoice.lines.map((l, i) => ({
            sortOrder: i,
            description: l.description,
            type: l.type,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            amount: l.amount,
          })),
        },
      },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return inv;
  });

  res.status(201).json({ invoices: [mapInvoiceToDto(invoice)] });
}));

/** GET /invoices – list all invoices, or GET /invoices?jobCardId= – get single by job */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const jobCardId = req.query.jobCardId as string | undefined;

  if (jobCardId) {
    await refreshUnpaidInvoiceTotals(jobCardId);
    const invoices = await prisma.invoice.findMany({
      where: {
        jobCardId,
        jobCard: {
          deletedAt: null,
          ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        },
      },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ invoices: invoices.map(mapInvoiceToDto) });
    return;
  }

  const invoices = await prisma.invoice.findMany({
    where: {
      jobCard: {
        deletedAt: null,
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        ...branchWhere(await resolveBranchScope(req)),
      },
    },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      jobCard: { select: { jobNumber: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  const unpaidJobIds = [...new Set(invoices.filter((inv) => toNum(inv.paidAmount) <= 0).map((inv) => inv.jobCardId))];
  for (const unpaidJobId of unpaidJobIds) {
    await refreshUnpaidInvoiceTotals(unpaidJobId);
  }
  const refreshed = unpaidJobIds.length > 0
    ? await prisma.invoice.findMany({
      where: {
        jobCard: {
          deletedAt: null,
          ...(user.organizationId ? { organizationId: user.organizationId } : {}),
          ...branchWhere(await resolveBranchScope(req)),
        },
      },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
        jobCard: { select: { jobNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    : invoices;
  res.json({
    invoices: refreshed.map((inv) => ({
      ...mapInvoiceToDto(inv),
      jobNumber: inv.jobCard?.jobNumber ?? undefined,
    })),
  });
});

/** PATCH /invoices/:id – update paid amount (record payment) */
router.patch('/:id', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const id = req.params.id;
  const parsed = recordPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { paidAmount, method, amount } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: {
      id,
      jobCard: {
        deletedAt: null,
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
      },
    },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!invoice) {
    res.status(404).json({ error: 'Not found', message: 'Invoice not found.' });
    return;
  }

  await refreshUnpaidInvoiceTotals(invoice.jobCardId);
  const current = await prisma.invoice.findFirst({
    where: { id },
    include: { lines: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!current) {
    res.status(404).json({ error: 'Not found', message: 'Invoice not found.' });
    return;
  }

  const totalAmount = Number(current.totalAmount);
  if (paidAmount > totalAmount) {
    res.status(400).json({ error: 'Bad request', message: 'Paid amount cannot exceed total amount.' });
    return;
  }

  const previousPaid = Number(current.paidAmount);
  const increment = amount != null ? amount : round2(paidAmount - previousPaid);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.invoice.update({
      where: { id },
      data: { paidAmount },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (Math.abs(increment) >= 0.01) {
      await tx.payment.create({
        data: {
          invoiceId: id,
          amount: increment,
          method: method ?? 'cash',
          status: 'completed',
          paidAt: new Date(),
        },
      });
    }
    return row;
  });

  const siblings = await prisma.invoice.findMany({
    where: { jobCardId: invoice.jobCardId },
    select: { id: true, paidAmount: true, totalAmount: true },
  });
  const settled = siblings.length > 0 && siblings.every((row) => {
    const paid = row.id === updated.id ? Number(updated.paidAmount) : Number(row.paidAmount);
    return paid + 0.009 >= Number(row.totalAmount);
  });
  if (settled) {
    await prisma.jobCard.updateMany({
      where: { id: invoice.jobCardId, stage: { not: 'delivered' } },
      data: { stage: 'delivered' },
    });
  }

  res.json(mapInvoiceToDto(updated));
});

/** DELETE /invoices/:id – delete invoice and go back to estimate (only when no credit notes) */
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const id = req.params.id;

  const invoice = await prisma.invoice.findFirst({
    where: {
      id,
      jobCard: {
        deletedAt: null,
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
      },
    },
    include: {
      _count: { select: { creditNotes: true } },
      jobCard: { select: { stage: true } },
    },
  });

  if (!invoice) {
    res.status(404).json({ error: 'Not found', message: 'Invoice not found.' });
    return;
  }

  if (rejectIfDelivered(res, invoice.jobCard.stage)) return;

  if (invoice._count.creditNotes > 0) {
    res.status(400).json({ error: 'Bad request', message: 'Cannot delete invoice that has credit notes.' });
    return;
  }

  await prisma.invoice.delete({ where: { id } });
  res.status(204).send();
});

export default router;
