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

export function showPdfPreview(html: string, title: string, fileName: string): void {
  const existing = document.getElementById('smart-garage-pdf-preview');
  existing?.remove();

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let pdfUrl: string | null = null;

  const overlay = document.createElement('div');
  overlay.id = 'smart-garage-pdf-preview';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', title);
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;' +
    'box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);' +
    'padding-bottom:env(safe-area-inset-bottom,0px);background:#fff';

  const toolbar = document.createElement('div');
  toolbar.style.cssText =
    'display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;' +
    'gap:8px;min-height:60px;padding:8px 12px;border-bottom:1px solid #dbe3ec;' +
    'background:#fff;font:600 14px Arial,sans-serif';

  const makeButton = (label: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText =
      'min-height:44px;padding:0 12px;border:0;border-radius:8px;' +
      'background:#eff6ff;color:#1d4ed8;font:600 14px Arial,sans-serif;' +
      'white-space:nowrap;touch-action:manipulation';
    return button;
  };

  const closeButton = makeButton('Close');
  closeButton.addEventListener('click', () => {
    overlay.remove();
    if (pdfUrl) window.setTimeout(() => URL.revokeObjectURL(pdfUrl!), 60000);
    if (previousFocus?.isConnected) previousFocus.focus();
  });

  const titleElement = document.createElement('div');
  titleElement.textContent = title;
  titleElement.style.cssText =
    'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center';

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px';

  const printButton = makeButton('Print');
  printButton.addEventListener('click', () => {
    const printFrame = document.createElement('iframe');
    printFrame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
    printFrame.onload = () => {
      printFrame.contentWindow?.print();
      window.setTimeout(() => printFrame.remove(), 60000);
    };
    printFrame.srcdoc = html;
    document.body.appendChild(printFrame);
  });

  const downloadButton = makeButton('Download PDF');
  downloadButton.addEventListener('click', async () => {
    downloadButton.disabled = true;
    downloadButton.textContent = 'Preparing…';
    try {
      const blob = await createPdfBlob(html, title);
      pdfUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create the PDF.');
      downloadButton.disabled = false;
      downloadButton.textContent = 'Try Again';
      return;
    }
    downloadButton.disabled = false;
    downloadButton.textContent = 'Download PDF';
  });

  actions.append(printButton, downloadButton);
  toolbar.append(closeButton, titleElement, actions);

  const preview = document.createElement('iframe');
  preview.title = title;
  preview.style.cssText =
    'display:block;width:100%;min-height:0;flex:1 1 auto;border:0;background:#f3f4f6';
  preview.srcdoc = html;

  overlay.append(toolbar, preview);
  document.body.appendChild(overlay);
  closeButton.focus();
}
