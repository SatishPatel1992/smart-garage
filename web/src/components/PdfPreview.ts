import { jsPDF } from 'jspdf';

async function createPdfBlob(html: string, title: string): Promise<Blob> {
  const pageWidthPx = 794;
  const pageWidthPt = 595;
  const pageHeightPt = 842;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:794px;height:1200px;border:0;opacity:0;pointer-events:none';
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error('PDF preview took too long to load.')),
        15000,
      );
      iframe.onload = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      iframe.srcdoc = html;
    });

    const frameDocument = iframe.contentDocument;
    if (!frameDocument) throw new Error('Could not render the PDF preview.');
    await frameDocument.fonts?.ready;

    const html2canvasModule = await import('html2canvas');
    const html2canvas = html2canvasModule.default ?? html2canvasModule;
    const page = frameDocument.querySelector<HTMLElement>('.page') ?? frameDocument.body;
    const canvas = await html2canvas(page, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: pageWidthPx,
      windowWidth: pageWidthPx,
      logging: false,
    });

    if (!canvas.width || !canvas.height) throw new Error('The PDF preview is empty.');

    const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
    pdf.setProperties({ title });
    const pageHeightPx = Math.floor((pageHeightPt / pageWidthPt) * canvas.width);
    const pageCount = Math.ceil(canvas.height / pageHeightPx);

    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
      if (pageIndex > 0) pdf.addPage();
      const sourceY = pageIndex * pageHeightPx;
      const sourceHeight = Math.min(pageHeightPx, canvas.height - sourceY);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = sourceHeight;
      const context = pageCanvas.getContext('2d');
      if (!context) throw new Error('Could not prepare a PDF page.');
      context.drawImage(canvas, 0, sourceY, canvas.width, sourceHeight, 0, 0, canvas.width, sourceHeight);
      const pageHeight = (sourceHeight / canvas.width) * pageWidthPt;
      pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pageWidthPt, pageHeight);
    }

    return pdf.output('blob');
  } finally {
    iframe.remove();
  }
}

export async function showPdfPreview(html: string, title: string, fileName: string): Promise<void> {
  const viewer = window.open('', '_blank');

  if (viewer) {
    viewer.document.open();
    viewer.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, '')}</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;display:grid;place-items:center;min-height:100vh;font:16px Arial,sans-serif;color:#334155">Preparing PDF…</body></html>`);
    viewer.document.close();
  }

  try {
    const blob = await createPdfBlob(html, title);
    const pdfUrl = URL.createObjectURL(blob);

    if (viewer && !viewer.closed) {
      viewer.location.replace(pdfUrl);
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 5 * 60 * 1000);
      return;
    }

    const downloadLink = document.createElement('a');
    downloadLink.href = pdfUrl;
    downloadLink.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
  } catch (error) {
    if (viewer && !viewer.closed) viewer.close();
    window.alert(error instanceof Error ? error.message : 'Could not open the PDF.');
  }
}
