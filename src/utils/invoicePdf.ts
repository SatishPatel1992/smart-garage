import type { Invoice, InvoiceFormat, JobCard, Estimate } from '../types/models';
import { computePartyInvoice, round2 as gstRound2, splitGst } from './gstDiscount';

export type InvoiceCompanyInfo = {
  name: string;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
  logoUrl?: string | null;
  estimateTerms?: string | null;
};

/** Optional bill-to override (e.g. insurance company name for insurance invoice). */
export type BillToOverride = {
  name: string;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
};

/** A4 page size in points, matching the web print layout. */
export const A4_PDF = { width: 595, height: 842 };

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function round2(n: number) { return Math.round(n * 100) / 100; }
function fmt(n: number) {
  const value = Number.isFinite(n) ? n : 0;
  return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtINR(n: number) { return '₹' + fmt(n); }
function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function numberToWords(n: number): string {
  const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine',
    'Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function cvt(num: number): string {
    if (num === 0) return '';
    if (num < 20) return ones[num];
    if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
    if (num < 1000) return ones[Math.floor(num / 100)] + ' Hundred' + (num % 100 ? ' ' + cvt(num % 100) : '');
    if (num < 100000) return cvt(Math.floor(num / 1000)) + ' Thousand' + (num % 1000 ? ' ' + cvt(num % 1000) : '');
    if (num < 10000000) return cvt(Math.floor(num / 100000)) + ' Lakh' + (num % 100000 ? ' ' + cvt(num % 100000) : '');
    return cvt(Math.floor(num / 10000000)) + ' Crore' + (num % 10000000 ? ' ' + cvt(num % 10000000) : '');
  }
  const int = Math.floor(n); const dec = Math.round((n - int) * 100);
  return (cvt(int) || 'Zero') + (dec > 0 ? ` and ${cvt(dec)} Paise` : '') + ' Only';
}

/**
 * Invoice HTML matching the web tax-invoice layout
 * (navy header, bill-to, parts/labour table, GST summary, amount in words).
 */
export function buildInvoiceHtml(
  inv: Invoice,
  format: InvoiceFormat,
  job?: JobCard | null,
  est?: Estimate | null,
  company?: InvoiceCompanyInfo | null,
  gstEnabled?: boolean,
  billToOverride?: BillToOverride | null
): string {
  const showGst = gstEnabled !== false && format !== 'proforma';
  const isIns = inv.billToType === 'insurance' || !!billToOverride;
  const org = {
    name: company?.name?.trim() || 'AutoCare',
    address: company?.address?.trim() || '',
    phone: company?.phone?.trim() || '',
    gstin: showGst ? (company?.gstin?.trim() || '') : '',
  };
  const insName = billToOverride?.name?.trim() || job?.insuranceCompany?.name || 'Insurance Company';
  const invLabel = isIns ? `${inv.invoiceNumber}-INS` : inv.invoiceNumber;
  const docTitle = format === 'proforma' ? 'Proforma Invoice' : 'Tax Invoice';

  interface Row {
    sr: number; description: string; type: string;
    qty: number; unitPrice: number;
    taxPct: number; taxOnShare: number; payable: number;
    hsnSac: string; taxable: number; discount: number;
  }

  const sourceLines = est?.lines ?? [];
  const hasInsuranceSplit = sourceLines.some((l) => (l.insurancePayableValue ?? 0) > 0);
  const party = computePartyInvoice(
    sourceLines,
    est?.discountAmount ?? inv.discountAmount ?? 0,
    isIns ? 'insurance' : (hasInsuranceSplit ? 'customer' : 'full'),
  );
  const allRows: Row[] = party.lines.map((line, i) => ({
    sr: i + 1,
    description: line.description,
    type: line.type,
    qty: line.quantity,
    unitPrice: line.quantity > 0 ? gstRound2(line.grossTaxable / line.quantity) : line.unitPrice,
    taxPct: line.taxPct,
    taxOnShare: showGst ? line.taxAmt : 0,
    payable: showGst ? line.payable : line.amount,
    hsnSac: line.hsnSac,
    taxable: line.amount,
    discount: line.discount,
  }));

  const parts = allRows.filter((r) => r.type === 'part');
  const labour = allRows.filter((r) => r.type === 'labour');
  const subTotal = gstRound2(party.lines.reduce((s, r) => s + r.grossTaxable, 0));
  const discount = party.discountAmount;
  const taxableValue = party.taxableValue;
  const totalTax = showGst ? party.taxAmount : 0;
  const { cgst, sgst } = splitGst(totalTax);
  const grandTotal = showGst ? party.totalAmount : taxableValue;
  const partsAmt = showGst ? party.partsAmount : gstRound2(parts.reduce((s, r) => s + r.taxable, 0));
  const labourAmt = showGst ? party.labourAmount : gstRound2(labour.reduce((s, r) => s + r.taxable, 0));
  const payableAfterDiscount = grandTotal;
  const showLineDiscount = discount > 0;
  const itemCols = showLineDiscount ? 9 : 8;
  const paidAmt = isIns ? 0 : (inv.paidAmount ?? 0);
  const balance = round2(payableAfterDiscount - paidAmt);
  const taxGroups = [...allRows.reduce((groups, row) => {
    const key = `${row.hsnSac}|${row.taxPct}`;
    const current = groups.get(key) ?? { hsnSac: row.hsnSac, taxPct: row.taxPct, taxable: 0, tax: 0 };
    current.taxable = gstRound2(current.taxable + row.taxable);
    current.tax = gstRound2(current.tax + row.taxOnShare);
    groups.set(key, current);
    return groups;
  }, new Map<string, { hsnSac: string; taxPct: number; taxable: number; tax: number }>()).values()];

  const renderRow = (r: Row) => `
    <tr>
      <td align="center">${r.sr}</td>
      <td>${escapeHtml(r.description)}</td>
      <td align="center">${r.hsnSac}</td>
      <td align="center">${r.qty}</td>
      <td align="right">${fmtINR(r.unitPrice)}</td>
      ${showLineDiscount ? `<td align="right">${fmtINR(r.discount)}</td>` : ''}
      <td align="right">${showGst ? fmtINR(r.taxOnShare) : '—'}</td>
      <td align="center">${showGst ? `(${r.taxPct}%)` : '—'}</td>
      <td align="right"><b>${fmtINR(showGst ? r.payable : r.taxable)}</b></td>
    </tr>`;

  const customer = job?.customer;
  const vehicle = job?.vehicle;
  const km = job?.odometerReading != null ? `${job.odometerReading.toLocaleString('en-IN')} km` : '—';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>${docTitle} ${escapeHtml(invLabel)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #111; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 8mm 10mm 10mm; }
  .header-band {
    background: #1a3557; color: #fff;
    padding: 10px 16px 9px; border-radius: 4px 4px 0 0;
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  }
  .org-name  { font-size: 18px; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; line-height: 1.2; }
  .org-detail{ font-size: 10px; opacity: 0.8; margin-top: 3px; line-height: 1.5; }
  .inv-badge { text-align: right; flex-shrink: 0; }
  .inv-type  { font-size: 10px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; opacity: 0.7; }
  .inv-num-big { font-size: 16px; font-weight: 800; letter-spacing: 0.03em; font-family: 'Courier New', monospace; margin-top: 2px; display: block; }
  .bill-row { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #999; border-top: none; }
  .bill-cell { padding: 7px 10px; }
  .bill-cell:first-child { border-right: 1px solid #999; }
  .bill-section { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #555; margin-bottom: 4px; letter-spacing: 0.05em; }
  .bill-name { font-size: 12.5px; font-weight: 900; margin-bottom: 2px; }
  .bill-detail { font-size: 10.5px; line-height: 1.6; color: #333; }
  table { width: 100%; border-collapse: collapse; margin-top: 0; }
  .items-table { border: 1px solid #999; border-top: none; }
  .items-table th {
    background: #e8e8e8; font-size: 10px; font-weight: 700; padding: 5px 6px;
    border-right: 1px solid #bbb; border-bottom: 2px solid #999; text-align: left; white-space: nowrap;
  }
  .items-table th:last-child { border-right: none; }
  .items-table td {
    padding: 4px 6px; font-size: 11px; border-bottom: 1px solid #ddd;
    border-right: 1px solid #e0e0e0; vertical-align: middle;
  }
  .items-table td:last-child { border-right: none; }
  .items-table tr:last-child td { border-bottom: none; }
  .items-table tbody tr:nth-child(even) td { background: #f7f9fc; }
  .section-row td {
    background: #d8d8d8 !important; font-size: 10px; font-weight: 800; text-transform: uppercase;
    letter-spacing: 0.06em; padding: 3px 6px; border-bottom: 1px solid #aaa; color: #111;
  }
  .totals-wrap { display: grid; grid-template-columns: 1fr 200px; border: 1px solid #999; border-top: none; }
  .tax-block { padding: 8px 10px; border-right: 1px solid #999; }
  .tax-title { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #555; margin-bottom: 6px; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
  .tax-tbl   { width: 100%; border-collapse: collapse; font-size: 10px; }
  .tax-tbl th { font-size: 9px; font-weight: 700; color: #555; padding: 2px 5px; border-bottom: 1px solid #ddd; text-align: right; }
  .tax-tbl th:first-child { text-align: left; }
  .tax-tbl td { padding: 2px 5px; text-align: right; color: #222; }
  .tax-tbl td:first-child { text-align: left; }
  .sub-line  { font-size: 10.5px; margin-top: 8px; display: flex; gap: 16px; flex-wrap: wrap; }
  .sub-line b { color: #333; }
  .sum-block { padding: 8px 10px; }
  .sum-row   { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 11px; border-bottom: 1px solid #eee; gap: 6px; }
  .sum-row:last-child { border-bottom: none; }
  .sum-lbl   { color: #444; }
  .sum-val   { font-weight: 600; font-variant-numeric: tabular-nums; }
  .sum-grand { border-top: 2px solid #000; border-bottom: none; margin-top: 4px; padding-top: 6px; }
  .sum-grand .sum-lbl { font-weight: 900; font-size: 12px; }
  .sum-grand .sum-val { font-weight: 900; font-size: 14px; }
  .sum-paid  .sum-val { color: #166534; }
  .sum-bal   .sum-val { color: #b91c1c; font-weight: 800; }
  .words { border: 1px solid #999; border-top: none; padding: 5px 10px; font-size: 10.5px; display: flex; gap: 5px; align-items: baseline; }
  .words b { white-space: nowrap; }
  .words i  { color: #1a3557; font-weight: 600; }
  .footer { border: 1px solid #999; border-top: none; display: grid; grid-template-columns: 1fr auto; align-items: end; padding: 8px 12px; gap: 10px; }
  .footer-note { font-size: 9px; color: #777; line-height: 1.65; }
  .sig { text-align: right; }
  .sig-line { width: 120px; border-top: 1px solid #333; margin: 22px 0 0 auto; padding-top: 3px; font-size: 9.5px; font-weight: 700; text-align: center; }
  .ins-banner {
    background: #fff9e6; border: 1px solid #e0b800; border-top: none;
    color: #7a4f00; font-size: 10.5px; font-weight: 700;
    padding: 4px 10px; text-align: center; letter-spacing: 0.04em;
  }
  @media print {
    body { padding: 0; }
    .page { padding: 5mm 7mm; }
    @page { size: A4 portrait; margin: 0; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header-band">
    <div>
      <div class="org-name">${escapeHtml(org.name)}</div>
      <div class="org-detail">
        ${org.address ? escapeHtml(org.address) + '<br>' : ''}
        ${org.phone ? 'Ph: ' + escapeHtml(org.phone) + '<br>' : ''}
        ${org.gstin ? 'GSTIN: ' + escapeHtml(org.gstin) : ''}
      </div>
    </div>
    <div class="inv-badge">
      <div class="inv-type">${docTitle}</div>
      <span class="inv-num-big">${escapeHtml(invLabel)}</span>
    </div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;border:1px solid #999;border-top:none;">
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Invoice No</div>
      <div style="font-size:11.5px;font-weight:800;font-family:'Courier New',monospace">${escapeHtml(invLabel)}</div>
    </div>
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Date</div>
      <div style="font-size:11.5px;font-weight:700">${fmtDate(inv.createdAt)}</div>
    </div>
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Jobcard No</div>
      <div style="font-size:11.5px;font-weight:700">${escapeHtml(job?.jobNumber ?? '—')}</div>
    </div>
    <div style="padding:6px 10px;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Vehicle No</div>
      <div style="font-size:11.5px;font-weight:800">${escapeHtml(vehicle?.registrationNo ?? '—')}</div>
    </div>
  </div>
  ${isIns ? `<div class="ins-banner">INSURANCE COPY &nbsp;—&nbsp; Billed to: <b>${escapeHtml(insName)}</b></div>` : ''}
  <div class="bill-row">
    <div class="bill-cell">
      ${isIns ? `
      <div class="bill-section">Insurance Company</div>
      <div class="bill-name">${escapeHtml(insName)}</div>
      <div class="bill-detail">
        <b>Company Name :</b> ${escapeHtml(insName)}<br>
        <b>Vehicle Owner :</b> ${escapeHtml(customer?.name ?? '—')}<br>
        <b>Vehicle :</b> ${escapeHtml(vehicle ? `${vehicle.make} ${vehicle.model}` : '—')} &mdash; ${escapeHtml(vehicle?.registrationNo ?? '—')}
      </div>` : `
      <div class="bill-section">Customer</div>
      <div class="bill-name">${escapeHtml(customer?.name ?? '—')}</div>
      <div class="bill-detail">
        <b>Contact No. :</b> ${escapeHtml(customer?.phone ?? '—')}<br>
        ${customer?.address ? `<b>Address :</b> ${escapeHtml(customer.address)}<br>` : ''}
        ${showGst && customer?.gstin ? `<b>GSTIN :</b> ${escapeHtml(customer.gstin)}` : ''}
      </div>`}
    </div>
    <div class="bill-cell">
      <div class="bill-section">Vehicle Details</div>
      <div class="bill-name">${escapeHtml(vehicle?.registrationNo ?? '—')}</div>
      <div class="bill-detail">
        <b>Vehicle :</b> ${escapeHtml(vehicle ? `${vehicle.make} ${vehicle.model}` : '—')}<br>
        <b>Kilometer :</b> ${km}
        ${vehicle?.fuel ? `<br><b>Fuel :</b> ${escapeHtml(vehicle.fuel)}` : ''}
      </div>
    </div>
  </div>
  <table class="items-table">
    <thead>
      <tr>
        <th style="width:28px" align="center">SrNo</th>
        <th>Description</th>
        <th style="width:64px" align="center">HSN/SAC</th>
        <th style="width:30px" align="center">Qty</th>
        <th style="width:80px" align="right">Unit Price (₹)</th>
        ${showLineDiscount ? '<th style="width:68px" align="right">Discount</th>' : ''}
        <th style="width:68px" align="right">Tax (₹)</th>
        <th style="width:38px" align="center">%</th>
        <th style="width:80px" align="right">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${parts.length > 0 ? `<tr class="section-row"><td colspan="${itemCols}">PART</td></tr>${parts.map(renderRow).join('')}` : ''}
      ${labour.length > 0 ? `<tr class="section-row"><td colspan="${itemCols}">LABOR</td></tr>${labour.map(renderRow).join('')}` : ''}
    </tbody>
  </table>
  <div class="totals-wrap">
    <div class="tax-block">
      <div class="tax-title">HSN/SAC Tax Summary</div>
      <table class="tax-tbl">
        <thead>
          <tr>
            <th style="text-align:left">HSN/SAC</th>
            <th>Taxable Amt</th>
            <th>CGST Rate</th>
            <th>CGST Amt</th>
            <th>SGST Rate</th>
            <th>SGST Amt</th>
            <th>Total Tax</th>
          </tr>
        </thead>
        <tbody>
          ${taxGroups.map((group) => {
            const half = splitGst(group.tax);
            const halfRate = gstRound2(group.taxPct / 2);
            return `<tr>
            <td>${group.hsnSac}</td>
            <td>${fmtINR(group.taxable)}</td>
            <td>${showGst ? halfRate + '%' : '—'}</td><td>${fmtINR(half.cgst)}</td>
            <td>${showGst ? halfRate + '%' : '—'}</td><td>${fmtINR(half.sgst)}</td>
            <td><b>${fmtINR(group.tax)}</b></td>
          </tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="sub-line">
        <span><b>Parts Total:</b> ${fmtINR(partsAmt)}</span>
        <span><b>Labour Total:</b> ${fmtINR(labourAmt)}</span>
        <span><b>Sub Total:</b> ${fmtINR(subTotal)}</span>
      </div>
    </div>
    <div class="sum-block">
      <div class="sum-row"><span class="sum-lbl">Sub Total</span><span class="sum-val">${fmtINR(subTotal)}</span></div>
      ${discount > 0 ? `<div class="sum-row"><span class="sum-lbl">Discount</span><span class="sum-val" style="color:#d97706">- ${fmtINR(discount)}</span></div>` : ''}
      ${discount > 0 ? `<div class="sum-row"><span class="sum-lbl">Taxable Value</span><span class="sum-val">${fmtINR(taxableValue)}</span></div>` : ''}
      ${showGst ? `<div class="sum-row"><span class="sum-lbl">SGST</span><span class="sum-val">${fmtINR(sgst)}</span></div>
      <div class="sum-row"><span class="sum-lbl">CGST</span><span class="sum-val">${fmtINR(cgst)}</span></div>` : ''}
      <div class="sum-row sum-grand"><span class="sum-lbl">Total Payable</span><span class="sum-val">${fmtINR(payableAfterDiscount)}</span></div>
      ${!isIns ? `<div class="sum-row sum-paid"><span class="sum-lbl">Paid</span><span class="sum-val">${fmtINR(paidAmt)}</span></div>
      <div class="sum-row sum-bal"><span class="sum-lbl">Balance</span><span class="sum-val">${fmtINR(balance)}</span></div>` : ''}
    </div>
  </div>
  <div class="words">
    <b>Amount in words:</b>
    <i>${numberToWords(payableAfterDiscount)}</i>
  </div>
  <div class="footer">
    <div class="footer-note">
      ${isIns
        ? `<b>Insurance Copy</b> — Raised against <b>${escapeHtml(insName)}</b> for insurance-covered repairs on
           ${escapeHtml(vehicle?.registrationNo ?? '')} (${escapeHtml(vehicle ? `${vehicle.make} ${vehicle.model}` : '')}).
           Owner: ${escapeHtml(customer?.name ?? '')} &mdash; ${escapeHtml(customer?.phone ?? '')}<br>`
        : ''}
      THIS IS A COMPUTER GENERATED INVOICE AND REQUIRES NO SIGNATURE.
    </div>
    <div class="sig">
      <div class="sig-line">For ${escapeHtml(org.name)}</div>
    </div>
  </div>
</div>
</body>
</html>`;
}
