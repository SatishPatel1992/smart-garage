import type { Invoice, InvoiceFormat, JobCard, Estimate } from '../types/models';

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
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
  const docTitle = showGst ? 'Tax Invoice' : 'Proforma Invoice';

  interface Row {
    sr: number; description: string; type: string;
    qty: number; unitPrice: number;
    insPct: number; insShare: number; custShare: number;
    taxPct: number; taxOnShare: number; payable: number;
  }

  const sourceLines = est?.lines ?? [];
  const allRows: Row[] = sourceLines.map((l, i) => {
    const fullSub = round2(l.quantity * l.unitPrice);
    const fullTax = round2(l.amount - fullSub);
    const taxPct = fullSub > 0 ? round2((fullTax / fullSub) * 100) : 0;
    let insPct = 0;
    if (l.insurancePayableMode === 'percent') {
      insPct = l.insurancePayableValue ?? 0;
    } else if (l.insurancePayableMode === 'rupees') {
      insPct = fullSub > 0 ? round2(((l.insurancePayableValue ?? 0) / fullSub) * 100) : 0;
    }
    const insSharePreTax = round2(fullSub * insPct / 100);
    const custSharePreTax = round2(fullSub - insSharePreTax);
    const taxOnIns = round2(fullTax * insPct / 100);
    const taxOnCust = round2(fullTax - taxOnIns);
    return {
      sr: i + 1,
      description: l.description,
      type: l.type,
      qty: l.quantity,
      unitPrice: l.unitPrice,
      insPct,
      insShare: insSharePreTax,
      custShare: custSharePreTax,
      taxPct,
      taxOnShare: isIns ? taxOnIns : taxOnCust,
      payable: isIns ? round2(insSharePreTax + taxOnIns) : round2(custSharePreTax + taxOnCust),
    };
  }).filter((r) => r.payable > 0);

  const parts = allRows.filter((r) => r.type === 'part');
  const labour = allRows.filter((r) => r.type === 'labour');
  const subTotal = round2(allRows.reduce((s, r) => s + (isIns ? r.insShare : r.custShare), 0));
  const totalTax = showGst ? round2(allRows.reduce((s, r) => s + r.taxOnShare, 0)) : 0;
  const sgst = round2(totalTax / 2);
  const cgst = round2(totalTax / 2);
  const grandTotal = showGst
    ? round2(allRows.reduce((s, r) => s + r.payable, 0))
    : round2(allRows.reduce((s, r) => s + (isIns ? r.insShare : r.custShare), 0));
  const partsAmt = round2(parts.reduce((s, r) => s + (showGst ? r.payable : (isIns ? r.insShare : r.custShare)), 0));
  const labourAmt = round2(labour.reduce((s, r) => s + (showGst ? r.payable : (isIns ? r.insShare : r.custShare)), 0));
  const discount = inv.discountAmount > 0 ? inv.discountAmount : 0;
  const payableAfterDiscount = round2(Math.max(0, grandTotal - discount));
  const paidAmt = isIns ? 0 : (inv.paidAmount ?? 0);
  const balance = round2(payableAfterDiscount - paidAmt);

  const renderRow = (r: Row) => `
    <tr>
      <td align="center">${r.sr}</td>
      <td>${escapeHtml(r.description)}</td>
      <td align="center">—</td>
      <td align="center">${r.qty}</td>
      <td align="right">${fmtINR(r.unitPrice)}</td>
      <td align="right">${showGst ? fmtINR(r.taxOnShare) : '—'}</td>
      <td align="center">${showGst ? `(${r.taxPct}%)` : '—'}</td>
      <td align="right"><b>${fmtINR(showGst ? r.payable : (isIns ? r.insShare : r.custShare))}</b></td>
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
        ${org.phone ? 'Ph: ' + escapeHtml(org.phone) : ''}
        ${org.gstin ? ' &nbsp;|&nbsp; GSTIN: ' + escapeHtml(org.gstin) : ''}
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
        <th style="width:68px" align="right">Tax (₹)</th>
        <th style="width:38px" align="center">%</th>
        <th style="width:80px" align="right">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${parts.length > 0 ? `<tr class="section-row"><td colspan="8">PART</td></tr>${parts.map(renderRow).join('')}` : ''}
      ${labour.length > 0 ? `<tr class="section-row"><td colspan="8">LABOR</td></tr>${labour.map(renderRow).join('')}` : ''}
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
          <tr>
            <td>—</td>
            <td>${fmtINR(subTotal)}</td>
            <td>${showGst ? '9%' : '—'}</td><td>${fmtINR(cgst)}</td>
            <td>${showGst ? '9%' : '—'}</td><td>${fmtINR(sgst)}</td>
            <td><b>${fmtINR(totalTax)}</b></td>
          </tr>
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
      ${showGst ? `<div class="sum-row"><span class="sum-lbl">SGST (9%)</span><span class="sum-val">${fmtINR(sgst)}</span></div>
      <div class="sum-row"><span class="sum-lbl">CGST (9%)</span><span class="sum-val">${fmtINR(cgst)}</span></div>` : ''}
      ${discount > 0 ? `<div class="sum-row"><span class="sum-lbl">Discount</span><span class="sum-val" style="color:#d97706">- ${fmtINR(discount)}</span></div>` : ''}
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
