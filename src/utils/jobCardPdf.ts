import type { JobCard } from '../types/models';
import type { EstimateLine } from '../types/models';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildJobCardHtml(
  job: JobCard,
  org: {
    name: string;
    address?: string | null;
    phone?: string | null;
  },
  lines: EstimateLine[] = [],
): string {
  const garageName = escapeHtml(org.name || 'Workshop');
  const garageAddress = escapeHtml(org.address || '');
  const garagePhone = escapeHtml(org.phone || '');
  const customerName = escapeHtml(job.customer.name);
  const customerPhone = escapeHtml(job.customer.phone);
  const customerAddress = escapeHtml(job.customer.address || '');
  const registrationNo = escapeHtml(job.vehicle.registrationNo);
  const make = escapeHtml(job.vehicle.make);
  const model = escapeHtml(job.vehicle.model);
  const odometer = escapeHtml(job.odometerReading.toLocaleString('en-IN'));
  const complaints = escapeHtml(job.complaints || '');
  const rows = Array.from({ length: Math.max(12, lines.length) }, (_, index) => {
    const line = lines[index];
    if (!line) return '<tr><td></td><td></td></tr>';
    return `<tr><td>${escapeHtml(line.description)}</td><td>${escapeHtml(line.quantity)}</td></tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Job Card ${escapeHtml(job.jobNumber)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: Arial, sans-serif; font-size: 12px; }
  .page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 8mm; }
  .top { display: grid; grid-template-columns: 38mm 1fr 55mm; border: 2px solid #111; min-height: 34mm; }
  .brand-title { border-right: 2px solid #111; display: flex; flex-direction: column; justify-content: center; padding: 5mm; font-size: 24px; font-weight: 900; line-height: 0.92; }
  .brand-title small { display: block; margin-top: 3mm; font-size: 9px; font-weight: 500; }
  .garage { border-right: 2px solid #111; padding: 4mm; }
  .garage-name { font-size: 16px; font-weight: 800; }
  .garage-detail { margin-top: 2mm; line-height: 1.5; }
  .jobno { padding: 4mm; }
  .label { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; }
  .jobno-value { margin-top: 4mm; font-size: 18px; font-weight: 800; }
  table { width: 100%; border-collapse: collapse; }
  .customer-table { margin-top: 3mm; border: 2px solid #111; }
  .customer-table td { border-right: 1px solid #111; border-bottom: 1px solid #111; padding: 3mm; height: 15mm; vertical-align: top; }
  .customer-table td:last-child { border-right: none; }
  .value { display: block; margin-top: 2mm; font-size: 13px; font-weight: 700; }
  .checkin { margin-top: 3mm; border: 2px solid #111; }
  .checkin-head { padding: 2mm 3mm; border-bottom: 1px solid #111; }
  .checkin-grid { display: grid; grid-template-columns: 65% 35%; min-height: 48mm; }
  .car-area { border-right: 1px solid #111; padding: 3mm; }
  .car-outline { height: 38mm; border: 2px solid #111; border-radius: 45%; position: relative; margin-top: 3mm; display: grid; place-items: center; color: #777; }
  .right-check { padding: 3mm; }
  .check-row { border-bottom: 1px solid #111; padding: 2mm 0; min-height: 11mm; }
  .complaints { margin-top: 3mm; border: 2px solid #111; }
  .complaints .label { display: block; padding: 2mm 3mm; border-bottom: 1px solid #111; }
  .complaints-value { min-height: 22mm; padding: 3mm; white-space: pre-wrap; }
  .items { margin-top: 3mm; border: 2px solid #111; }
  .items th, .items td { border-right: 1px solid #111; border-bottom: 1px solid #111; padding: 1.7mm 3mm; height: 7mm; }
  .items th { text-align: left; }
  .items th:last-child, .items td:last-child { border-right: none; width: 18mm; text-align: center; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; border: 2px solid #111; border-top: none; }
  .signature { padding: 3mm; min-height: 28mm; }
  .signature:first-child { border-right: 1px solid #111; }
  .signature-text { font-size: 10px; line-height: 1.5; min-height: 12mm; }
  .sigline { margin-top: 5mm; }
  @media print { body { width: 210mm; } .page { margin: 0; } }
</style>
</head>
<body>
<div class="page">
  <div class="top">
    <div class="brand-title">JOB<br>CARD<small>Car services and repairs</small></div>
    <div class="garage">
      <div class="label">Workshop</div>
      <div class="garage-name">${garageName}</div>
      <div class="garage-detail">${garageAddress}${garageAddress && garagePhone ? '<br>' : ''}${garagePhone}</div>
    </div>
    <div class="jobno"><div class="label">Job Card No.</div><div class="jobno-value">${escapeHtml(job.jobNumber)}</div></div>
  </div>

  <table class="customer-table">
    <tr>
      <td style="width:35%"><span class="label">Customer's Name</span><span class="value">${customerName}</span></td>
      <td style="width:30%"><span class="label">Mobile Number</span><span class="value">${customerPhone}</span></td>
      <td><span class="label">Address</span><span class="value">${customerAddress || '—'}</span></td>
    </tr>
  </table>
  <table class="customer-table" style="margin-top:0">
    <tr>
      <td style="width:25%"><span class="label">Vehicle No.</span><span class="value">${registrationNo}</span></td>
      <td style="width:25%"><span class="label">Make</span><span class="value">${make}</span></td>
      <td style="width:25%"><span class="label">Model</span><span class="value">${model}</span></td>
      <td><span class="label">Odometer</span><span class="value">${odometer} km</span></td>
    </tr>
  </table>

  <div class="checkin">
    <div class="checkin-head"><span class="label">Check-in</span> Walk around the car with the customer before you take the keys.</div>
    <div class="checkin-grid">
      <div class="car-area"><span class="label">Damage when it came in</span><div class="car-outline">FRONT / LEFT / RIGHT / REAR</div></div>
      <div class="right-check">
        <div class="check-row"><span class="label">Fuel level</span><br>☐ E &nbsp; ☐ ¼ &nbsp; ☐ ½ &nbsp; ☐ ¾ &nbsp; ☐ F</div>
        <div class="check-row"><span class="label">Warning lights on</span></div>
        <div class="check-row"><span class="label">Left in the car</span></div>
        <div class="check-row"><span class="label">Check-in photos taken?</span> ☐ Yes ☐ No</div>
      </div>
    </div>
  </div>

  <div class="complaints">
    <span class="label">Customer Complains</span>
    <div class="complaints-value">${complaints || '—'}</div>
  </div>

  <table class="items">
    <thead><tr><th>Parts and Labour</th><th>Qty</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="signatures">
    <div class="signature">
      <span class="label">Customer at drop-off</span>
      <div class="signature-text">I agree to the go-ahead above and the terms on the back.</div>
      <div class="sigline">Signature ____________________ &nbsp;&nbsp; Date __________</div>
    </div>
    <div class="signature">
      <span class="label">Customer at collection</span>
      <div class="signature-text">I've collected the car and my old parts if requested.</div>
      <div class="sigline">Signature ____________________ &nbsp;&nbsp; Date __________</div>
    </div>
  </div>
</div>
</body>
</html>`;
}
