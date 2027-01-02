/**
 * InvoicePDF.tsx — Tax Invoice generator matching industry-standard format.
 *
 * Customer copy : standard invoice billed to vehicle owner
 * Insurance copy: invoice billed to insurance company
 *   - Table: Sr | Description | HSN/SAC | Qty | Unit Price | Tax | % | Amount
 *   - Insurance company block top-left with name, address, GSTIN
 *   - Only includes lines where insurance has a payable share
 *   - Amount = insurance's share of (subtotal + tax)
 */

import type { InvoiceDto, EstimateDto, JobCardDto } from '../api/client';
import { computePartyInvoice, round2, splitGst } from '../utils/gstDiscount';

export type OrgInfo = {
  name: string;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
  estimateTerms?: string | null;
};

export type PrintMode = 'customer' | 'insurance';

export interface PrintInvoiceParams {
  inv: InvoiceDto;
  estimate: EstimateDto;
  job: JobCardDto;
  org: OrgInfo;
  mode: PrintMode;
}

function fmt(n: number) {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtINR(n: number) {
  return '₹' + fmt(n);
}
function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function numberToWords(n: number): string {
  const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine',
    'Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function cvt(n: number): string {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n/10)] + (n%10 ? ' '+ones[n%10] : '');
    if (n < 1000) return ones[Math.floor(n/100)]+' Hundred'+(n%100 ? ' '+cvt(n%100) : '');
    if (n < 100000) return cvt(Math.floor(n/1000))+' Thousand'+(n%1000 ? ' '+cvt(n%1000) : '');
    if (n < 10000000) return cvt(Math.floor(n/100000))+' Lakh'+(n%100000 ? ' '+cvt(n%100000) : '');
    return cvt(Math.floor(n/10000000))+' Crore'+(n%10000000 ? ' '+cvt(n%10000000) : '');
  }
  const int = Math.floor(n); const dec = Math.round((n-int)*100);
  return (cvt(int)||'Zero') + (dec > 0 ? ` and ${cvt(dec)} Paise` : '') + ' Only';
}

export function buildInvoiceHtml(
  { inv, estimate, job, org, mode }: PrintInvoiceParams,
  includePrintScript = true
) {
  const isIns = mode === 'insurance';
  const insName = job.insuranceCompany?.name ?? 'Insurance Company';

  const hasInsuranceSplit = estimate.lines.some((l) => (l.insurancePayableValue ?? 0) > 0);
  const party = computePartyInvoice(
    estimate.lines,
    estimate.discountAmount ?? inv.discountAmount ?? 0,
    isIns ? 'insurance' : (hasInsuranceSplit ? 'customer' : 'full'),
  );

  interface Row {
    sr: number; description: string; type: string;
    qty: number; unitPrice: number;
    taxPct: number;
    taxOnShare: number;
    payable: number;
    hsnSac: string;
    taxable: number;
    discount: number;
  }

  const allRows: Row[] = party.lines.map((line, i) => ({
    sr: i + 1,
    description: line.description,
    type: line.type,
    qty: line.quantity,
    unitPrice: line.quantity > 0 ? round2(line.grossTaxable / line.quantity) : line.unitPrice,
    taxPct: line.taxPct,
    taxOnShare: line.taxAmt,
    payable: line.payable,
    hsnSac: line.hsnSac,
    taxable: line.amount,
    discount: line.discount,
  }));

  const parts  = allRows.filter(r => r.type === 'part');
  const labour = allRows.filter(r => r.type === 'labour');

  const subTotal   = round2(party.lines.reduce((s, r) => s + r.grossTaxable, 0));
  const discount   = party.discountAmount;
  const taxableValue = party.taxableValue;
  const totalTax   = party.taxAmount;
  const { cgst, sgst } = splitGst(totalTax);
  const grandTotal = party.totalAmount;
  const partsAmt   = party.partsAmount;
  const labourAmt  = party.labourAmount;

  const paidAmt  = isIns ? 0 : (inv.paidAmount ?? 0);
  const balance  = round2(grandTotal - paidAmt);
  const invLabel = isIns ? `${inv.invoiceNumber}-INS` : inv.invoiceNumber;
  const showLineDiscount = discount > 0;
  const itemCols = showLineDiscount ? 9 : 8;

  const taxGroups = [...allRows.reduce((groups, row) => {
    const key = `${row.hsnSac}|${row.taxPct}`;
    const current = groups.get(key) ?? { hsnSac: row.hsnSac, taxPct: row.taxPct, taxable: 0, tax: 0 };
    current.taxable = round2(current.taxable + row.taxable);
    current.tax = round2(current.tax + row.taxOnShare);
    groups.set(key, current);
    return groups;
  }, new Map<string, { hsnSac: string; taxPct: number; taxable: number; tax: number }>()).values()];

  const renderRow = (r: Row) => `
    <tr>
      <td align="center">${r.sr}</td>
      <td>${r.description}</td>
      <td align="center">${r.hsnSac}</td>
      <td align="center">${r.qty}</td>
      <td align="right">${fmtINR(r.unitPrice)}</td>
      ${showLineDiscount ? `<td align="right">${fmtINR(r.discount)}</td>` : ''}
      <td align="right">${fmtINR(r.taxOnShare)}</td>
      <td align="center">(${r.taxPct}%)</td>
      <td align="right"><b>${fmtINR(r.payable)}</b></td>
    </tr>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Tax Invoice ${invLabel}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #111; background: #fff; }
  ${includePrintScript
    ? '.page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 8mm 10mm 10mm; }'
    : '.page { width: 100%; max-width: none; min-height: 100vh; margin: 0; padding: 24px 32px; }'}

  /* Top header — dark navy banner */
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

  /* Bill to row */
  .bill-row { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #999; border-top: none; }
  .bill-cell { padding: 7px 10px; }
  .bill-cell:first-child { border-right: 1px solid #999; }
  .bill-section { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #555; margin-bottom: 4px; letter-spacing: 0.05em; }
  .bill-name { font-size: 12.5px; font-weight: 900; margin-bottom: 2px; }
  .bill-detail { font-size: 10.5px; line-height: 1.6; color: #333; }

  /* Line items */
  table { width: 100%; border-collapse: collapse; margin-top: 0; }
  .items-table { border: 1px solid #999; border-top: none; }
  .items-table th {
    background: #e8e8e8;
    font-size: 10px;
    font-weight: 700;
    padding: 5px 6px;
    border-right: 1px solid #bbb;
    border-bottom: 2px solid #999;
    text-align: left;
    white-space: nowrap;
  }
  .items-table th:last-child { border-right: none; }
  .items-table td {
    padding: 4px 6px;
    font-size: 11px;
    border-bottom: 1px solid #ddd;
    border-right: 1px solid #e0e0e0;
    vertical-align: middle;
  }
  .items-table td:last-child { border-right: none; }
  .items-table tr:last-child td { border-bottom: none; }
  .items-table tbody tr:nth-child(even) td { background: #f7f9fc; }

  .section-row td {
    background: #d8d8d8 !important;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 3px 6px;
    border-bottom: 1px solid #aaa;
    color: #111;
  }

  /* Totals section */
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

  /* Words + footer */
  .words { border: 1px solid #999; border-top: none; padding: 5px 10px; font-size: 10.5px; display: flex; gap: 5px; align-items: baseline; }
  .words b { white-space: nowrap; }
  .words i  { color: #1a3557; font-weight: 600; }
  .footer { border: 1px solid #999; border-top: none; display: grid; grid-template-columns: 1fr auto; align-items: end; padding: 8px 12px; gap: 10px; }
  .footer-note { font-size: 9px; color: #777; line-height: 1.65; }
  .sig { text-align: right; }
  .sig-line { width: 120px; border-top: 1px solid #333; margin: 22px 0 0 auto; padding-top: 3px; font-size: 9.5px; font-weight: 700; text-align: center; }

  ${isIns ? `.ins-banner {
    background: #fff9e6; border: 1px solid #e0b800; border-top: none;
    color: #7a4f00; font-size: 10.5px; font-weight: 700;
    padding: 4px 10px; text-align: center; letter-spacing: 0.04em;
  }` : ''}

  @media print {
    body { padding: 0; }
    .page { padding: 5mm 7mm; }
    @page { size: A4 portrait; margin: 0; }
  }

  @media screen and (max-width: 700px) {
    body { background: #fff; overflow-x: hidden; }
    .page { width: 100%; max-width: 100%; min-height: 100vh; margin: 0; padding: 10px 8px 16px; }
    .header-band { padding: 12px 10px; gap: 8px; }
    .org-name { font-size: 15px; }
    .org-detail { font-size: 8.5px; }
    .inv-type { font-size: 8.5px; }
    .inv-num-big { font-size: 12px; }

    .meta-strip { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .meta-strip > div { border-bottom: 1px solid #999; }
    .bill-row { grid-template-columns: 1fr; }
    .bill-cell:first-child { border-right: none; border-bottom: 1px solid #999; }

    .items-table th,
    .items-table td { font-size: 9.5px; padding: 4px 3px; }
    ${showLineDiscount
      ? `.items-table th:nth-child(3), .items-table td:nth-child(3),
         .items-table th:nth-child(5), .items-table td:nth-child(5),
         .items-table th:nth-child(6), .items-table td:nth-child(6),
         .items-table th:nth-child(7), .items-table td:nth-child(7),
         .items-table th:nth-child(8), .items-table td:nth-child(8) { display: none; }`
      : `.items-table th:nth-child(3), .items-table td:nth-child(3),
         .items-table th:nth-child(5), .items-table td:nth-child(5),
         .items-table th:nth-child(6), .items-table td:nth-child(6),
         .items-table th:nth-child(7), .items-table td:nth-child(7) { display: none; }`}

    .totals-wrap { grid-template-columns: 1fr; }
    .tax-block { border-right: none; border-bottom: 1px solid #999; padding: 8px 6px; }
    .tax-tbl { display: block; overflow-x: hidden; }
    .tax-tbl th, .tax-tbl td { padding: 2px 3px; font-size: 8px; }
    .tax-tbl th:nth-child(3), .tax-tbl td:nth-child(3),
    .tax-tbl th:nth-child(5), .tax-tbl td:nth-child(5),
    .tax-tbl th:nth-child(7), .tax-tbl td:nth-child(7) { display: none; }
    .sum-block { padding: 8px 6px; }
    .sub-line { gap: 6px; }

    .words { align-items: flex-start; }
    .words i { font-size: 9.5px; }
    .footer { grid-template-columns: 1fr; }
    .footer-note { font-size: 8px; }
    .sig { margin-top: 6px; }
  }
</style>
</head>
<body>
<div class="page">

  <!-- Dark navy header banner -->
  <div class="header-band">
    <div>
      <div class="org-name">${org.name}</div>
      <div class="org-detail">
        ${org.address ? org.address + '<br>' : ''}
        ${org.phone ? 'Ph: ' + org.phone + '<br>' : ''}
        ${org.gstin ? 'GSTIN: ' + org.gstin : ''}
      </div>
    </div>
    <div class="inv-badge">
      <div class="inv-type">Tax Invoice</div>
      <span class="inv-num-big">${invLabel}</span>
    </div>
  </div>

  <!-- Meta strip below header -->
  <div class="meta-strip" style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;border:1px solid #999;border-top:none;">
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Invoice No</div>
      <div style="font-size:11.5px;font-weight:800;font-family:'Courier New',monospace">${invLabel}</div>
    </div>
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Date</div>
      <div style="font-size:11.5px;font-weight:700">${fmtDate(inv.createdAt)}</div>
    </div>
    <div style="padding:6px 10px;border-right:1px solid #999;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Jobcard No</div>
      <div style="font-size:11.5px;font-weight:700">${job.jobNumber}</div>
    </div>
    <div style="padding:6px 10px;">
      <div style="font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:2px">Vehicle No</div>
      <div style="font-size:11.5px;font-weight:800">${job.vehicle.registrationNo}</div>
    </div>
  </div>

  ${isIns ? `<div class="ins-banner">🛡 INSURANCE COPY &nbsp;—&nbsp; Billed to: <b>${insName}</b></div>` : ''}

  <!-- Bill to + Customer/Vehicle -->
  <div class="bill-row">
    <div class="bill-cell">
      ${isIns ? `
      <div class="bill-section">Insurance Company</div>
      <div class="bill-name">${insName}</div>
      <div class="bill-detail">
        ${job.insuranceCompany?.name ? `<b>Company Name :</b> ${job.insuranceCompany.name}<br>` : ''}
        <b>Vehicle Owner :</b> ${job.customer.name}<br>
        <b>Vehicle :</b> ${job.vehicle.make} ${job.vehicle.model} &mdash; ${job.vehicle.registrationNo}
      </div>` : `
      <div class="bill-section">Customer</div>
      <div class="bill-name">${job.customer.name}</div>
      <div class="bill-detail">
        <b>Contact No. :</b> ${job.customer.phone ?? '—'}<br>
        ${job.customer.address ? `<b>Address :</b> ${job.customer.address}<br>` : ''}
        ${job.customer.gstin ? `<b>GSTIN :</b> ${job.customer.gstin}` : ''}
      </div>`}
    </div>
    <div class="bill-cell">
      <div class="bill-section">Vehicle Details</div>
      <div class="bill-name">${job.vehicle.registrationNo}</div>
      <div class="bill-detail">
        <b>Vehicle :</b> ${job.vehicle.make} ${job.vehicle.model}<br>
        <b>Kilometer :</b> ${job.odometerReading.toLocaleString('en-IN')} km
        ${job.vehicle.fuel ? `<br><b>Fuel :</b> ${job.vehicle.fuel}` : ''}
      </div>
    </div>
  </div>

  <!-- Line items table -->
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
      ${parts.length > 0 ? `
      <tr class="section-row"><td colspan="${itemCols}">PART</td></tr>
      ${parts.map(renderRow).join('')}` : ''}
      ${labour.length > 0 ? `
      <tr class="section-row"><td colspan="${itemCols}">LABOR</td></tr>
      ${labour.map(renderRow).join('')}` : ''}
    </tbody>
  </table>

  <!-- Totals -->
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
            const halfRate = round2(group.taxPct / 2);
            return `<tr>
            <td>${group.hsnSac}</td>
            <td>${fmtINR(group.taxable)}</td>
            <td>${halfRate}%</td><td>${fmtINR(half.cgst)}</td>
            <td>${halfRate}%</td><td>${fmtINR(half.sgst)}</td>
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
      <div class="sum-row"><span class="sum-lbl">SGST</span><span class="sum-val">${fmtINR(sgst)}</span></div>
      <div class="sum-row"><span class="sum-lbl">CGST</span><span class="sum-val">${fmtINR(cgst)}</span></div>
      <div class="sum-row sum-grand"><span class="sum-lbl">Total Payable</span><span class="sum-val">${fmtINR(grandTotal)}</span></div>
      ${!isIns ? `
      <div class="sum-row sum-paid"><span class="sum-lbl">Paid</span><span class="sum-val">${fmtINR(paidAmt)}</span></div>
      <div class="sum-row sum-bal"><span class="sum-lbl">Balance</span><span class="sum-val">${fmtINR(balance)}</span></div>` : ''}
    </div>
  </div>

  <!-- Amount in words -->
  <div class="words">
    <b>Amount in words:</b>
    <i>${numberToWords(grandTotal)}</i>
  </div>

  <!-- Footer -->
  <div class="footer">
    <div class="footer-note">
      ${isIns
        ? `<b>Insurance Copy</b> — Raised against <b>${insName}</b> for insurance-covered repairs on
           ${job.vehicle.registrationNo} (${job.vehicle.make} ${job.vehicle.model}).
           Owner: ${job.customer.name} &mdash; ${job.customer.phone ?? ''}<br>`
        : ''}
      THIS IS A COMPUTER GENERATED INVOICE AND REQUIRES NO SIGNATURE.
    </div>
    <div class="sig">
      <div class="sig-line">For ${org.name}</div>
    </div>
  </div>

</div>
${includePrintScript ? '<script>window.onload = function(){ window.print(); };</script>' : ''}
</body>
</html>`;

  return html;
}

export function printInvoice(params: PrintInvoiceParams) {
  const html = buildInvoiceHtml(params, true);
  const win = window.open('', '_blank');
  if (!win) { alert('Pop-up blocked. Please allow pop-ups to print invoices.'); return; }
  win.document.write(html);
  win.document.close();
}
