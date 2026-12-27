import type { Estimate, JobCard } from '../types/models';
import type { InvoiceCompanyInfo } from './invoicePdf';
import { computeEstimateTotals, splitGst } from './gstDiscount';

function publicEstimateUrl(estimateId: string): string {
  const base = (process.env.EXPO_PUBLIC_WEB_URL || 'https://autocare.sptechsolution.com').trim().replace(/\/$/, '');
  return `${base}/public/estimate/${estimateId}`;
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function round2(n: number) { return Math.round(n * 100) / 100; }
function fmtINR(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
}
function numberToWords(n: number): string {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven',
    'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
    'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function convert(num: number): string {
    if (num === 0) return '';
    if (num < 20) return ones[num];
    if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
    if (num < 1000) return ones[Math.floor(num / 100)] + ' Hundred' + (num % 100 ? ' ' + convert(num % 100) : '');
    if (num < 100000) return convert(Math.floor(num / 1000)) + ' Thousand' + (num % 1000 ? ' ' + convert(num % 1000) : '');
    if (num < 10000000) return convert(Math.floor(num / 100000)) + ' Lakh' + (num % 100000 ? ' ' + convert(num % 100000) : '');
    return convert(Math.floor(num / 10000000)) + ' Crore' + (num % 10000000 ? ' ' + convert(num % 10000000) : '');
  }
  const integer = Math.floor(n);
  const decimal = Math.round((n - integer) * 100);
  let words = convert(integer) || 'Zero';
  if (decimal > 0) words += ` and ${convert(decimal)} Paise`;
  return words + ' Only';
}

/** Estimate HTML matching the web service-estimate layout. */
export function buildEstimateHtml(
  estimate: Estimate,
  job: JobCard,
  org: InvoiceCompanyInfo,
): string {
  const totals = computeEstimateTotals(estimate.lines, estimate.discountAmount ?? 0);
  const lines = totals.allocated.map((l, i) => ({
    sr: i + 1,
    description: l.description ?? '',
    type: l.type,
    qty: l.quantity,
    unitPrice: l.unitPrice,
    subtotal: l.taxableAfter,
    taxPct: l.taxPct,
    taxAmt: l.taxAmt,
    total: l.total,
    discount: l.discount,
  }));
  const partsLines = lines.filter((l) => l.type === 'part');
  const labourLines = lines.filter((l) => l.type === 'labour');
  const subTotal = totals.grossTaxable;
  const totalTax = totals.taxAmount;
  const { cgst, sgst } = splitGst(totalTax);
  const hasGST = totalTax > 0 || lines.some((l) => l.taxPct > 0);
  const partsTotal = round2(partsLines.reduce((s, l) => s + l.total, 0));
  const labourTotal = round2(labourLines.reduce((s, l) => s + l.total, 0));
  const isExpired = estimate.validUntil ? new Date(estimate.validUntil) < new Date() : false;
  const statusColors: Record<string, { bg: string; color: string; border: string }> = {
    draft: { bg: '#f6f8fa', color: '#374151', border: '#d0d7de' },
    sent: { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
    approved: { bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' },
    rejected: { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' },
  };
  const sc = statusColors[estimate.status] ?? statusColors.draft;
  const orgName = org.name?.trim() || 'AutoCare';
  const discount = totals.discount;
  const showLineDiscount = discount > 0;
  const cols = (hasGST ? 7 : 5) + (showLineDiscount ? 1 : 0);
  const payable = totals.totalAmount;
  const taxableValue = totals.taxableValue;
  const taxGroups = [...lines.reduce((groups, line) => {
    if (line.taxPct <= 0 || line.taxAmt <= 0) return groups;
    const current = groups.get(line.taxPct) ?? { taxable: 0, tax: 0 };
    current.taxable = round2(current.taxable + line.subtotal);
    current.tax = round2(current.tax + line.taxAmt);
    groups.set(line.taxPct, current);
    return groups;
  }, new Map<number, { taxable: number; tax: number }>())].sort((a, b) => a[0] - b[0]);
  const defaultTerms = [
    'This estimate is valid for the period mentioned above. Prices may change after the validity date.',
    'Final invoice may vary slightly if additional repairs are discovered during service.',
    'Parts replaced remain the property of the customer. Old parts will be returned on request.',
    'Payment is due upon delivery of the vehicle. We accept Cash, UPI, Card & Bank Transfer.',
    'Warranty on parts: as per manufacturer warranty. Labour warranty: 30 days or 1,000 km, whichever is earlier.',
  ];
  const customTerms = (org.estimateTerms ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const termsHtml = (customTerms.length > 0 ? customTerms : defaultTerms).map((line) => `<li>${escapeHtml(line)}</li>`).join('');

  const renderLine = (l: typeof lines[number]) => `
    <tr>
      <td class="center">${l.sr}</td>
      <td class="desc">${escapeHtml(l.description)}</td>
      <td class="num">${l.qty}</td>
      <td class="num">${fmtINR(l.unitPrice)}</td>
      ${showLineDiscount ? `<td class="num">${fmtINR(l.discount)}</td>` : ''}
      ${hasGST ? `<td class="num tax-col">${l.taxPct > 0 ? l.taxPct + '%' : '—'}</td>` : ''}
      ${hasGST ? `<td class="num tax-col">${l.taxAmt > 0 ? fmtINR(l.taxAmt) : '—'}</td>` : ''}
      <td class="num total-col">${fmtINR(l.total)}</td>
    </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Estimate ${escapeHtml(estimate.estimateNumber)} – ${escapeHtml(job.customer.name)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #1a1a1a; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 10mm 12mm 12mm; display: flex; flex-direction: column; gap: 0; }
  .header {
    display: grid; grid-template-columns: 1fr auto; gap: 12px;
    padding: 12px 16px 10px; background: #0f2744; border-radius: 6px 6px 0 0; color: #fff;
  }
  .org-name { font-size: 18px; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; line-height: 1.2; margin-bottom: 4px; }
  .org-detail { font-size: 10px; opacity: 0.78; line-height: 1.6; }
  .doc-title-block { text-align: right; }
  .doc-label { font-size: 10px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; opacity: 0.65; margin-bottom: 3px; }
  .doc-number { font-size: 17px; font-weight: 800; letter-spacing: 0.04em; font-family: 'Courier New', monospace; }
  .doc-status {
    display: inline-block; margin-top: 5px; padding: 2px 10px; border-radius: 20px;
    font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
    background: ${sc.bg}; color: ${sc.color}; border: 1px solid ${sc.border};
  }
  .expiry-banner { background: #fef3c7; border: 1px solid #fbbf24; border-top: none; color: #92400e; font-size: 10.5px; font-weight: 700; padding: 5px 14px; text-align: center; }
  .meta-strip { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #dde3ec; border-top: none; }
  .meta-cell { padding: 7px 10px; border-right: 1px solid #dde3ec; }
  .meta-cell:last-child { border-right: none; }
  .meta-label { font-size: 8.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; margin-bottom: 2px; }
  .meta-value { font-size: 11.5px; font-weight: 700; color: #1a1a1a; }
  .meta-value.expires { color: ${isExpired ? '#dc2626' : '#166534'}; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #dde3ec; border-top: none; }
  .info-cell { padding: 9px 12px; border-right: 1px solid #dde3ec; }
  .info-cell:last-child { border-right: none; }
  .info-section-label { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; margin-bottom: 5px; padding-bottom: 4px; border-bottom: 1px solid #e5e7eb; }
  .info-name { font-size: 13px; font-weight: 800; color: #0f2744; margin-bottom: 3px; }
  .info-detail { font-size: 11px; color: #4b5563; line-height: 1.65; }
  .info-detail b { color: #374151; }
  .intro-note { border: 1px solid #dde3ec; border-top: none; padding: 8px 12px; font-size: 11px; color: #374151; background: #f9fafb; line-height: 1.5; }
  .concern-box { border: 1px solid #dde3ec; border-top: none; padding: 10px 12px; background: #fffbeb; }
  .concern-label { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #92400e; margin-bottom: 4px; }
  .concern-text { font-size: 12px; color: #1f2937; line-height: 1.55; white-space: pre-wrap; }
  .items-wrap { border: 1px solid #dde3ec; border-top: none; overflow: hidden; }
  table { width: 100%; border-collapse: collapse; }
  thead tr { background: #e8edf5; }
  th { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; color: #374151; padding: 7px 8px; border-bottom: 2px solid #c5cfe0; border-right: 1px solid #d0d9e8; white-space: nowrap; }
  th:last-child { border-right: none; }
  td { padding: 5px 8px; font-size: 11px; border-bottom: 1px solid #eaeff7; border-right: 1px solid #eaeff7; vertical-align: middle; line-height: 1.4; }
  td:last-child { border-right: none; }
  tr:last-child td { border-bottom: none; }
  tbody tr:nth-child(even) td { background: #f7f9fc; }
  .section-row td { background: #eef2fa !important; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #0f2744; padding: 4px 8px; border-bottom: 1px solid #c5cfe0; }
  .center { text-align: center; }
  .num { text-align: right; }
  .desc { font-weight: 500; }
  .tax-col { color: #6b7280; }
  .total-col { font-weight: 700; color: #0f2744; }
  .type-badge { display: inline-block; padding: 1px 7px; border-radius: 20px; font-size: 9px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
  .type-part { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
  .type-labour { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
  .totals-area { display: grid; grid-template-columns: 1fr 210px; border: 1px solid #dde3ec; border-top: none; }
  .gst-block { padding: 10px 12px; border-right: 1px solid #dde3ec; }
  .gst-title { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px solid #e5e7eb; }
  .gst-table { width: 100%; border-collapse: collapse; font-size: 10px; }
  .gst-table th { font-size: 8.5px; font-weight: 700; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; padding: 2px 6px; border: none; border-bottom: 1px solid #e5e7eb; background: transparent; text-align: right; }
  .gst-table th:first-child { text-align: left; }
  .gst-table td { padding: 3px 6px; border: none; text-align: right; color: #374151; background: transparent !important; }
  .gst-table td:first-child { text-align: left; }
  .subtotals { display: flex; gap: 20px; margin-top: 10px; font-size: 10.5px; }
  .subtotals span b { color: #374151; }
  .summary-col { padding: 10px 12px; }
  .sum-row { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 11px; border-bottom: 1px solid #f0f0f0; gap: 8px; }
  .sum-row:last-child { border-bottom: none; }
  .sum-label { color: #4b5563; }
  .sum-value { font-weight: 600; }
  .sum-row.grand { padding: 7px 0 5px; border-top: 2px solid #0f2744; border-bottom: none; margin-top: 5px; }
  .sum-row.grand .sum-label { font-weight: 800; font-size: 12px; color: #0f2744; }
  .sum-row.grand .sum-value { font-weight: 800; font-size: 15px; color: #0f2744; }
  .words-row { border: 1px solid #dde3ec; border-top: none; padding: 6px 12px; font-size: 10.5px; }
  .words-label { font-weight: 700; color: #374151; }
  .words-value { font-style: italic; color: #0f2744; font-weight: 600; }
  .terms { border: 1px solid #dde3ec; border-top: none; padding: 9px 12px; background: #f9fafb; }
  .terms-title { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; margin-bottom: 5px; }
  .terms-list { font-size: 10.5px; color: #4b5563; line-height: 1.7; padding-left: 16px; }
  .footer { border: 1px solid #dde3ec; border-top: none; display: grid; grid-template-columns: 1fr auto; align-items: end; padding: 10px 14px; gap: 10px; }
  .footer-note { font-size: 9px; color: #9ca3af; line-height: 1.7; }
  .sig-block { text-align: right; }
  .sig-line { width: 130px; border-top: 1px solid #374151; margin: 22px 0 0 auto; padding-top: 4px; font-size: 10px; font-weight: 700; color: #374151; text-align: center; }
  .approval-cta { border: 2px dashed #0d9488; border-radius: 8px; padding: 10px 16px; margin-top: 0; border-top: none; background: #f0fdf4; text-align: center; font-size: 11px; color: #166534; }
  .approval-cta strong { font-size: 12px; display: block; margin-bottom: 2px; }
  .approval-link { display: block; margin-top: 4px; font-family: 'Courier New', monospace; font-size: 10px; color: #0d9488; word-break: break-all; text-decoration: underline; }
  @media print {
    body { padding: 0; }
    .page { padding: 6mm 8mm; }
    @page { size: A4 portrait; margin: 0; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div>
      <div class="org-name">${escapeHtml(orgName)}</div>
      <div class="org-detail">
        ${org.address ? escapeHtml(org.address).replace(/\n/g, '<br>') + '<br>' : ''}
        ${org.phone ? 'Ph: ' + escapeHtml(org.phone) : ''}
        ${org.gstin ? '<br>GSTIN: ' + escapeHtml(org.gstin) : ''}
      </div>
    </div>
    <div class="doc-title-block">
      <div class="doc-label">Service Estimate</div>
      <div class="doc-number">${escapeHtml(estimate.estimateNumber)}</div>
      <div class="doc-status">${escapeHtml(estimate.status.toUpperCase())}</div>
    </div>
  </div>
  ${isExpired ? `<div class="expiry-banner">This estimate expired on ${fmtDate(estimate.validUntil)} — please contact us for a revised quote.</div>` : ''}
  <div class="meta-strip">
    <div class="meta-cell"><div class="meta-label">Estimate No.</div><div class="meta-value">${escapeHtml(estimate.estimateNumber)}</div></div>
    <div class="meta-cell"><div class="meta-label">Date Issued</div><div class="meta-value">${fmtDate(estimate.createdAt)}</div></div>
    <div class="meta-cell"><div class="meta-label">Valid Until</div><div class="meta-value expires">${fmtDate(estimate.validUntil)}</div></div>
    <div class="meta-cell"><div class="meta-label">Job Card No.</div><div class="meta-value">${escapeHtml(job.jobNumber)}</div></div>
  </div>
  <div class="info-grid">
    <div class="info-cell">
      <div class="info-section-label">Prepared For</div>
      <div class="info-name">${escapeHtml(job.customer.name)}</div>
      <div class="info-detail">
        ${job.customer.phone ? `<b>Ph:</b> ${escapeHtml(job.customer.phone)}<br>` : ''}
        ${job.customer.email ? `<b>Email:</b> ${escapeHtml(job.customer.email)}<br>` : ''}
        ${job.customer.address ? `<b>Address:</b> ${escapeHtml(job.customer.address)}<br>` : ''}
        ${job.customer.gstin ? `<b>GSTIN:</b> ${escapeHtml(job.customer.gstin)}` : ''}
      </div>
    </div>
    <div class="info-cell">
      <div class="info-section-label">Vehicle</div>
      <div class="info-name">${escapeHtml(job.vehicle.registrationNo)}</div>
      <div class="info-detail">
        <b>Make / Model:</b> ${escapeHtml(job.vehicle.make)} ${escapeHtml(job.vehicle.model)}<br>
        <b>Odometer:</b> ${job.odometerReading != null ? job.odometerReading.toLocaleString('en-IN') : '—'} km
        ${job.vehicle.fuel ? `<br><b>Fuel:</b> ${escapeHtml(job.vehicle.fuel)}` : ''}
      </div>
    </div>
  </div>
  <div class="concern-box">
    <div class="concern-label">Customer complaints and concerns</div>
    <div class="concern-text">${escapeHtml(job.complaints || '—').replace(/\n/g, '<br>')}</div>
  </div>
  <div class="items-wrap">
    <table>
      <thead>
        <tr>
          <th class="center" style="width:26px">Sr.</th>
          <th>Description</th>
          <th class="num" style="width:34px">Qty</th>
          <th class="num" style="width:80px">Unit (₹)</th>
          ${showLineDiscount ? '<th class="num" style="width:72px">Discount</th>' : ''}
          ${hasGST ? '<th class="num" style="width:46px">GST %</th>' : ''}
          ${hasGST ? '<th class="num" style="width:72px">Tax (₹)</th>' : ''}
          <th class="num" style="width:90px">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${partsLines.length > 0 ? `<tr class="section-row"><td colspan="${cols}">Parts</td></tr>${partsLines.map(renderLine).join('')}` : ''}
        ${labourLines.length > 0 ? `<tr class="section-row"><td colspan="${cols}">Labour</td></tr>${labourLines.map(renderLine).join('')}` : ''}
      </tbody>
    </table>
  </div>
  <div class="totals-area">
    <div class="gst-block">
      ${hasGST ? `
      <div class="gst-title">Tax Summary</div>
      <table class="gst-table">
        <thead><tr><th>Taxable Amt</th><th>GST %</th><th>CGST Amt</th><th>SGST Amt</th><th>Total Tax</th></tr></thead>
        <tbody>${taxGroups.map(([rate, group]) => `<tr>
          <td>${fmtINR(group.taxable)}</td><td>${rate}%</td><td>${fmtINR(splitGst(group.tax).cgst)}</td><td>${fmtINR(splitGst(group.tax).sgst)}</td><td><strong>${fmtINR(group.tax)}</strong></td>
        </tr>`).join('')}</tbody>
      </table>` : '<div class="gst-title">No GST applied on this estimate</div>'}
      <div class="subtotals">
        <span><b>Parts Total:</b> ${fmtINR(partsTotal)}</span>
        <span><b>Labour Total:</b> ${fmtINR(labourTotal)}</span>
      </div>
    </div>
    <div class="summary-col">
      <div class="sum-row"><span class="sum-label">Sub Total</span><span class="sum-value">${fmtINR(subTotal)}</span></div>
      ${discount > 0 ? `<div class="sum-row"><span class="sum-label">Discount</span><span class="sum-value">- ${fmtINR(discount)}</span></div>` : ''}
      ${discount > 0 ? `<div class="sum-row"><span class="sum-label">Taxable Value</span><span class="sum-value">${fmtINR(taxableValue)}</span></div>` : ''}
      ${hasGST ? `<div class="sum-row"><span class="sum-label">CGST</span><span class="sum-value">${fmtINR(cgst)}</span></div>
      <div class="sum-row"><span class="sum-label">SGST</span><span class="sum-value">${fmtINR(sgst)}</span></div>` : ''}
      <div class="sum-row grand"><span class="sum-label">Total Estimate</span><span class="sum-value">${fmtINR(payable)}</span></div>
    </div>
  </div>
  <div class="words-row">
    <span class="words-label">Estimate amount:</span>
    <span class="words-value">${numberToWords(payable)}</span>
  </div>
  <div class="terms">
    <div class="terms-title">Terms &amp; Conditions</div>
    <ul class="terms-list">${termsHtml}</ul>
  </div>
  <div class="approval-cta">
    <strong>Approve this estimate online</strong>
    Visit the link below to review and approve (or request changes):
    <a class="approval-link" href="${escapeHtml(publicEstimateUrl(estimate.id))}">${escapeHtml(publicEstimateUrl(estimate.id))}</a>
  </div>
  <div class="footer">
    <div class="footer-note">
      Thank you for trusting <strong>${escapeHtml(orgName)}</strong> with your vehicle.<br>
      For queries, please contact us at ${org.phone ? escapeHtml(org.phone) : 'our service centre'}.<br>
      This is a computer-generated estimate and requires no signature.
    </div>
    <div class="sig-block"><div class="sig-line">Authorised by<br>${escapeHtml(orgName)}</div></div>
  </div>
</div>
</body>
</html>`;
}
