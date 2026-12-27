import { prisma } from './prisma.js';
import { branchWhere, type BranchScope } from './branches.js';
import {
  allocatePreTaxDiscount,
  insuranceSplitRatio,
  round2,
  toEstimateMoneyLines,
} from './gstDiscount.js';

const LABOUR_SAC = '998729';
const PARTS_HSN = '8708';

function toNum(value: unknown): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (value != null && typeof (value as { toNumber?: () => number }).toNumber === 'function') {
    return (value as { toNumber: () => number }).toNumber();
  }
  return Number(value);
}

function splitGst(tax: number): { cgst: number; sgst: number } {
  const cgst = round2(tax / 2);
  return { cgst, sgst: round2(tax - cgst) };
}

function hsnSacForLine(type: string): string {
  return type === 'labour' ? LABOUR_SAC : PARTS_HSN;
}

function istBound(ymd: string, endOfDay: boolean): Date {
  return new Date(`${ymd}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+05:30`);
}

export type GstReportInvoice = {
  id: string;
  invoiceNumber: string;
  date: string;
  jobNumber: string;
  billToType: 'customer' | 'insurance';
  supplyType: 'B2B' | 'B2C' | 'Insurance';
  customerName: string;
  billToName: string;
  gstin: string | null;
  discountAmount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  taxAmount: number;
  totalAmount: number;
};

export type GstReportHsnRow = {
  hsnSac: string;
  description: string;
  taxPct: number;
  quantity: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  taxAmount: number;
};

export type GstReportCreditNote = {
  id: string;
  creditNoteNumber: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  taxAmount: number;
  reason: string;
};

export type GstReport = {
  from: string;
  to: string;
  gstin: string | null;
  summary: {
    invoiceCount: number;
    discountAmount: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    taxAmount: number;
    invoiceTotal: number;
    creditNoteCount: number;
    creditTaxable: number;
    creditCgst: number;
    creditSgst: number;
    creditTax: number;
    netTaxable: number;
    netCgst: number;
    netSgst: number;
    netTax: number;
    b2bTaxable: number;
    b2bTax: number;
    b2cTaxable: number;
    b2cTax: number;
  };
  invoices: GstReportInvoice[];
  hsn: GstReportHsnRow[];
  creditNotes: GstReportCreditNote[];
};

type PartyLine = {
  type: string;
  quantity: number;
  taxPct: number;
  taxable: number;
  taxAmt: number;
  discount: number;
};

function partyLines(
  lines: ReturnType<typeof toEstimateMoneyLines>,
  discountAmount: number,
  party: 'customer' | 'insurance' | 'full',
): { lines: PartyLine[]; discountAmount: number; taxableValue: number; taxAmount: number; totalAmount: number } {
  const allocated = allocatePreTaxDiscount(lines, discountAmount);
  const out: PartyLine[] = [];
  let partyDiscount = 0;
  let taxableValue = 0;
  let taxAmount = 0;

  for (const line of allocated) {
    const insRatio = insuranceSplitRatio(line);
    const ratio = party === 'full' ? 1 : party === 'insurance' ? insRatio : round2(1 - insRatio);
    if (ratio <= 0) continue;
    const discount = party === 'customer'
      ? round2(line.discount - round2(line.discount * insRatio))
      : round2(line.discount * ratio);
    const taxable = party === 'customer'
      ? round2(line.taxableAfter - round2(line.taxableAfter * insRatio))
      : round2(line.taxableAfter * ratio);
    const taxAmt = party === 'customer'
      ? round2(line.taxAmt - round2(line.taxAmt * insRatio))
      : round2(line.taxAmt * ratio);
    if (taxable <= 0 && taxAmt <= 0) continue;
    out.push({
      type: line.type,
      quantity: line.quantity || 1,
      taxPct: line.taxPct,
      taxable,
      taxAmt,
      discount,
    });
    partyDiscount = round2(partyDiscount + discount);
    taxableValue = round2(taxableValue + taxable);
    taxAmount = round2(taxAmount + taxAmt);
  }

  return {
    lines: out,
    discountAmount: partyDiscount,
    taxableValue,
    taxAmount,
    totalAmount: round2(taxableValue + taxAmount),
  };
}

export async function buildGstReport(params: {
  organizationId: string;
  scope: BranchScope | null;
  from: string;
  to: string;
}): Promise<GstReport> {
  const fromDate = istBound(params.from, false);
  const toDate = istBound(params.to, true);

  const org = await prisma.organization.findUnique({
    where: { id: params.organizationId },
    select: { gstin: true },
  });

  const invoices = await prisma.invoice.findMany({
    where: {
      createdAt: { gte: fromDate, lte: toDate },
      jobCard: {
        deletedAt: null,
        organizationId: params.organizationId,
        ...branchWhere(params.scope),
      },
    },
    include: {
      jobCard: {
        select: {
          jobNumber: true,
          insuranceCompany: { select: { name: true } },
          customer: { select: { name: true, gstin: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const estimateIds = [...new Set(invoices.map((inv) => inv.estimateId).filter((id): id is string => Boolean(id)))];
  const estimates = estimateIds.length
    ? await prisma.estimate.findMany({
      where: { id: { in: estimateIds } },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    })
    : [];
  const estimateById = new Map(estimates.map((estimate) => [estimate.id, estimate]));

  const hsnMap = new Map<string, GstReportHsnRow>();
  const reportInvoices: GstReportInvoice[] = [];
  const invoiceFigures = new Map<string, { taxableValue: number; taxAmount: number; totalAmount: number }>();

  for (const invoice of invoices) {
    const estimate = invoice.estimateId ? estimateById.get(invoice.estimateId) : undefined;
    const billToType = invoice.billToType === 'insurance' ? 'insurance' : 'customer';
    let discountAmount = toNum(invoice.discountAmount);
    let taxableValue = round2(toNum(invoice.totalAmount) - toNum(invoice.taxAmount));
    let taxAmount = toNum(invoice.taxAmount);
    let totalAmount = toNum(invoice.totalAmount);
    let lines: PartyLine[] = [];

    if (estimate) {
      const moneyLines = toEstimateMoneyLines(estimate.lines, toNum);
      const hasSplit = moneyLines.some((line) => insuranceSplitRatio(line) > 0);
      const party = billToType === 'insurance' ? 'insurance' : hasSplit ? 'customer' : 'full';
      const computed = partyLines(moneyLines, toNum(estimate.discountAmount), party);
      discountAmount = computed.discountAmount;
      taxableValue = computed.taxableValue;
      taxAmount = computed.taxAmount;
      totalAmount = computed.totalAmount;
      lines = computed.lines;
    }

    const { cgst, sgst } = splitGst(taxAmount);
    const customerGstin = invoice.jobCard.customer.gstin?.trim() || null;
    const supplyType = billToType === 'insurance' ? 'Insurance' : customerGstin ? 'B2B' : 'B2C';
    const billToName = billToType === 'insurance'
      ? (invoice.jobCard.insuranceCompany?.name ?? 'Insurance company')
      : invoice.jobCard.customer.name;

    reportInvoices.push({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      date: invoice.createdAt.toISOString(),
      jobNumber: invoice.jobCard.jobNumber,
      billToType,
      supplyType,
      customerName: invoice.jobCard.customer.name,
      billToName,
      gstin: billToType === 'customer' ? customerGstin : null,
      discountAmount,
      taxableValue,
      cgst,
      sgst,
      taxAmount,
      totalAmount,
    });
    invoiceFigures.set(invoice.id, { taxableValue, taxAmount, totalAmount });

    for (const line of lines) {
      const hsnSac = hsnSacForLine(line.type);
      const key = `${hsnSac}|${line.taxPct}`;
      const current = hsnMap.get(key) ?? {
        hsnSac,
        description: line.type === 'labour' ? 'Labour' : 'Parts',
        taxPct: line.taxPct,
        quantity: 0,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        taxAmount: 0,
      };
      const split = splitGst(line.taxAmt);
      current.quantity = round2(current.quantity + line.quantity);
      current.taxableValue = round2(current.taxableValue + line.taxable);
      current.cgst = round2(current.cgst + split.cgst);
      current.sgst = round2(current.sgst + split.sgst);
      current.taxAmount = round2(current.taxAmount + line.taxAmt);
      hsnMap.set(key, current);
    }
  }

  const notes = await prisma.creditNote.findMany({
    where: {
      createdAt: { gte: fromDate, lte: toDate },
      invoice: {
        jobCard: {
          deletedAt: null,
          organizationId: params.organizationId,
          ...branchWhere(params.scope),
        },
      },
    },
    include: { invoice: { select: { id: true, invoiceNumber: true, totalAmount: true, taxAmount: true } } },
    orderBy: { createdAt: 'asc' },
  });

  const creditNotes: GstReportCreditNote[] = notes.map((note) => {
    const figures = invoiceFigures.get(note.invoice.id);
    const invoiceTotal = figures?.totalAmount ?? toNum(note.invoice.totalAmount);
    const invoiceTax = figures?.taxAmount ?? toNum(note.invoice.taxAmount);
    const invoiceTaxable = figures?.taxableValue ?? round2(invoiceTotal - invoiceTax);
    const amount = toNum(note.amount);
    const ratio = invoiceTotal > 0 ? Math.min(1, amount / invoiceTotal) : 0;
    const taxAmount = round2(invoiceTax * ratio);
    const taxableValue = round2(invoiceTaxable * ratio);
    const split = splitGst(taxAmount);
    return {
      id: note.id,
      creditNoteNumber: note.creditNoteNumber,
      invoiceNumber: note.invoice.invoiceNumber,
      date: note.createdAt.toISOString(),
      amount,
      taxableValue,
      cgst: split.cgst,
      sgst: split.sgst,
      taxAmount,
      reason: note.reason,
    };
  });

  const sum = (pick: (row: GstReportInvoice) => number) => round2(reportInvoices.reduce((total, row) => total + pick(row), 0));
  const creditSum = (pick: (row: GstReportCreditNote) => number) => round2(creditNotes.reduce((total, row) => total + pick(row), 0));
  const taxableValue = sum((row) => row.taxableValue);
  const cgst = sum((row) => row.cgst);
  const sgst = sum((row) => row.sgst);
  const taxAmount = sum((row) => row.taxAmount);
  const creditTaxable = creditSum((row) => row.taxableValue);
  const creditCgst = creditSum((row) => row.cgst);
  const creditSgst = creditSum((row) => row.sgst);
  const creditTax = creditSum((row) => row.taxAmount);
  const b2b = reportInvoices.filter((row) => row.supplyType === 'B2B');
  const b2c = reportInvoices.filter((row) => row.supplyType === 'B2C');

  return {
    from: params.from,
    to: params.to,
    gstin: org?.gstin ?? null,
    summary: {
      invoiceCount: reportInvoices.length,
      discountAmount: sum((row) => row.discountAmount),
      taxableValue,
      cgst,
      sgst,
      taxAmount,
      invoiceTotal: sum((row) => row.totalAmount),
      creditNoteCount: creditNotes.length,
      creditTaxable,
      creditCgst,
      creditSgst,
      creditTax,
      netTaxable: round2(taxableValue - creditTaxable),
      netCgst: round2(cgst - creditCgst),
      netSgst: round2(sgst - creditSgst),
      netTax: round2(taxAmount - creditTax),
      b2bTaxable: round2(b2b.reduce((total, row) => total + row.taxableValue, 0)),
      b2bTax: round2(b2b.reduce((total, row) => total + row.taxAmount, 0)),
      b2cTaxable: round2(b2c.reduce((total, row) => total + row.taxableValue, 0)),
      b2cTax: round2(b2c.reduce((total, row) => total + row.taxAmount, 0)),
    },
    invoices: reportInvoices,
    hsn: [...hsnMap.values()].sort((a, b) => a.hsnSac.localeCompare(b.hsnSac) || a.taxPct - b.taxPct),
    creditNotes,
  };
}
