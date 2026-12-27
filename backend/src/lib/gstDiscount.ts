/** GST invoice-time discount: reduce taxable value first, then compute tax. */

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type EstimateMoneyLine = {
  description?: string;
  type: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  insurancePayableMode?: string | null;
  insurancePayableValue?: number | null;
};

function lineTaxPct(quantity: number, unitPrice: number, amount: number): number {
  const taxable = round2(quantity * unitPrice);
  if (taxable <= 0) return 0;
  return round2(((amount - taxable) / taxable) * 100);
}

function capPreTaxDiscount(discountAmount: number, taxableSubtotal: number): number {
  if (!Number.isFinite(discountAmount) || discountAmount <= 0) return 0;
  return round2(Math.min(discountAmount, Math.max(0, taxableSubtotal)));
}

type AllocatedLine = EstimateMoneyLine & {
  taxable: number;
  taxPct: number;
  discount: number;
  taxableAfter: number;
  taxAmt: number;
  total: number;
};

export function allocatePreTaxDiscount(lines: EstimateMoneyLine[], discountAmount: number): AllocatedLine[] {
  const prepared = lines.map((line) => ({
    ...line,
    taxable: round2(line.quantity * line.unitPrice),
    taxPct: lineTaxPct(line.quantity, line.unitPrice, line.amount),
  }));
  const subtotal = round2(prepared.reduce((sum, line) => sum + line.taxable, 0));
  const discount = capPreTaxDiscount(discountAmount, subtotal);
  let lastTaxableIndex = -1;
  for (let i = 0; i < prepared.length; i += 1) {
    if (prepared[i].taxable > 0) lastTaxableIndex = i;
  }

  let allocated = 0;
  return prepared.map((line, index) => {
    let share = 0;
    if (discount > 0 && subtotal > 0 && line.taxable > 0) {
      share = index === lastTaxableIndex
        ? round2(discount - allocated)
        : round2((discount * line.taxable) / subtotal);
    }
    allocated = round2(allocated + share);
    const taxableAfter = round2(Math.max(0, line.taxable - share));
    const taxAmt = round2(taxableAfter * (line.taxPct || 0) / 100);
    return {
      ...line,
      discount: share,
      taxableAfter,
      taxAmt,
      total: round2(taxableAfter + taxAmt),
    };
  });
}

export function computeEstimateTotals(lines: EstimateMoneyLine[], discountAmount: number) {
  const allocated = allocatePreTaxDiscount(lines, discountAmount);
  const grossTaxable = round2(allocated.reduce((sum, line) => sum + line.taxable, 0));
  const discount = round2(allocated.reduce((sum, line) => sum + line.discount, 0));
  const taxableValue = round2(allocated.reduce((sum, line) => sum + line.taxableAfter, 0));
  const taxAmount = round2(allocated.reduce((sum, line) => sum + line.taxAmt, 0));
  return {
    allocated,
    grossTaxable,
    discount,
    taxableValue,
    taxAmount,
    totalAmount: round2(taxableValue + taxAmount),
  };
}

export function insuranceSplitRatio(line: EstimateMoneyLine): number {
  const taxable = round2(line.quantity * line.unitPrice);
  if (line.insurancePayableMode === 'percent' && line.insurancePayableValue != null) {
    return Math.min(1, Math.max(0, Number(line.insurancePayableValue) / 100));
  }
  if (line.insurancePayableMode === 'rupees' && line.insurancePayableValue != null && taxable > 0) {
    return Math.min(1, Math.max(0, Number(line.insurancePayableValue) / taxable));
  }
  return 0;
}

export type PartyInvoiceTotals = {
  partsAmount: number;
  labourAmount: number;
  taxAmount: number;
  discountAmount: number;
  taxableValue: number;
  totalAmount: number;
  lines: Array<{
    description: string;
    type: 'part' | 'labour';
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
};

export function computePartyInvoice(
  lines: EstimateMoneyLine[],
  discountAmount: number,
  party: 'customer' | 'insurance' | 'full',
): PartyInvoiceTotals {
  const allocated = allocatePreTaxDiscount(lines, discountAmount);
  const invoiceLines: PartyInvoiceTotals['lines'] = [];
  let partsAmount = 0;
  let labourAmount = 0;
  let taxAmount = 0;
  let partyDiscount = 0;
  let taxableValue = 0;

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
    const payable = round2(taxable + taxAmt);
    if (payable <= 0 && taxable <= 0) continue;

    const quantity = line.quantity || 1;
    invoiceLines.push({
      description: line.description ?? '',
      type: line.type === 'part' ? 'part' : 'labour',
      quantity,
      unitPrice: round2(taxable / quantity),
      amount: taxable,
    });

    if (line.type === 'part') partsAmount = round2(partsAmount + payable);
    else labourAmount = round2(labourAmount + payable);
    taxAmount = round2(taxAmount + taxAmt);
    partyDiscount = round2(partyDiscount + discount);
    taxableValue = round2(taxableValue + taxable);
  }

  return {
    partsAmount,
    labourAmount,
    taxAmount,
    discountAmount: partyDiscount,
    taxableValue,
    totalAmount: round2(taxableValue + taxAmount),
    lines: invoiceLines,
  };
}

export function toEstimateMoneyLines(
  lines: Array<{
    description?: string;
    type: string;
    quantity: unknown;
    unitPrice: unknown;
    amount: unknown;
    insurancePayableMode?: string | null;
    insurancePayableValue?: unknown;
  }>,
  toNum: (value: unknown) => number,
): EstimateMoneyLine[] {
  return lines.map((line) => ({
    description: line.description,
    type: line.type,
    quantity: toNum(line.quantity),
    unitPrice: toNum(line.unitPrice),
    amount: toNum(line.amount),
    insurancePayableMode: line.insurancePayableMode,
    insurancePayableValue: line.insurancePayableValue == null ? null : toNum(line.insurancePayableValue),
  }));
}
