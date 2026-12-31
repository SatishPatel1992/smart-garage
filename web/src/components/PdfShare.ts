import { jsPDF } from 'jspdf';
import type { EstimateDto, InvoiceDto, JobCardDto } from '../api/client';
import { buildEstimateHtml } from './EstimatePDF';
import { buildInvoiceHtml } from './InvoicePDF';
import type { OrgInfo, PrintMode } from './InvoicePDF';
import { buildJobCardHtml } from './JobCardPDF';

async function htmlToPdfFile(fullHtml: string, name: string, timeoutMessage: string): Promise<File> {
  const A4_WIDTH_PX  = 794;
  const A4_HEIGHT_PT = 842;
  const A4_WIDTH_PT  = 595;
  const SCALE        = 2;

  const blob = new Blob([fullHtml], { type: 'text/html; charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.style.cssText = [
    'position:fixed',
    'left:-20000px',
    'top:0',
    `width:${A4_WIDTH_PX}px`,
    'height:1200px',
    'border:none',
    'visibility:hidden',
    'pointer-events:none',
  ].join(';');
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(timeoutMessage)), 15000);
      iframe.onload = () => { clearTimeout(timeout); resolve(); };
      iframe.src = blobUrl;
    });

    await new Promise(r => setTimeout(r, 300));

    const iframeDoc = iframe.contentDocument!;
    const pageEl    = iframeDoc.querySelector<HTMLElement>('.page') ?? iframeDoc.body;

    const h2c = await import('html2canvas');
    const html2canvas = h2c.default ?? h2c;

    const canvas = await html2canvas(pageEl, {
      scale:           SCALE,
      useCORS:         true,
      allowTaint:      true,
      backgroundColor: '#ffffff',
      width:           A4_WIDTH_PX,
      windowWidth:     A4_WIDTH_PX,
      logging:         false,
    });

    const canvasHeight = canvas.height;
    const canvasWidth  = canvas.width;
    const pxPerPage = Math.floor((A4_HEIGHT_PT / A4_WIDTH_PT) * canvasWidth);
    const totalPages = Math.ceil(canvasHeight / pxPerPage);

    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });

    for (let page = 0; page < totalPages; page++) {
      if (page > 0) doc.addPage();

      const srcY   = page * pxPerPage;
      const srcH   = Math.min(pxPerPage, canvasHeight - srcY);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width  = canvasWidth;
      sliceCanvas.height = srcH;
      const ctx = sliceCanvas.getContext('2d')!;
      ctx.drawImage(canvas, 0, srcY, canvasWidth, srcH, 0, 0, canvasWidth, srcH);

      const sliceHeightPt = (srcH / canvasWidth) * A4_WIDTH_PT;
      doc.addImage(sliceCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, A4_WIDTH_PT, sliceHeightPt);
    }

    const pdfBlob = doc.output('blob');
    return new File([pdfBlob], name, { type: 'application/pdf' });
  } finally {
    document.body.removeChild(iframe);
    URL.revokeObjectURL(blobUrl);
  }
}

export async function buildEstimatePdfFile(params: {
  estimate: EstimateDto;
  job: JobCardDto;
  org: OrgInfo;
}): Promise<File> {
  const html = buildEstimateHtml(params, false);
  const name = `${params.estimate.estimateNumber || 'estimate'}.pdf`;
  return htmlToPdfFile(html, name, 'Estimate iframe load timeout');
}

export async function buildInvoicePdfFile(params: {
  inv: InvoiceDto;
  estimate: EstimateDto;
  job: JobCardDto;
  org: OrgInfo;
  mode: PrintMode;
}): Promise<File> {
  const { inv, estimate, job, org, mode } = params;
  const isInsurance = mode === 'insurance';
  const fullHtml = buildInvoiceHtml({ inv, estimate, job, org, mode }, false);
  const name = `${inv.invoiceNumber}${isInsurance ? '-insurance' : '-customer'}.pdf`;
  return htmlToPdfFile(fullHtml, name, 'Invoice iframe load timeout');
}

export async function buildJobCardPdfFile(params: {
  job: JobCardDto;
  org: OrgInfo;
  estimate?: EstimateDto | null;
}): Promise<File> {
  const html = buildJobCardHtml(params.job, params.org, params.estimate);
  const name = `${params.job.jobNumber || 'job-card'}.pdf`;
  return htmlToPdfFile(html, name, 'Job card iframe load timeout');
}

