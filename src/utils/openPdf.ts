import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { A4_PDF } from './invoicePdf';

async function createPdfBlob(html: string, title: string): Promise<Blob> {
  const pageWidthPx = 794;
  const pageWidthPt = 595;
  const pageHeightPt = 842;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = [
    'position:fixed',
    'left:-10000px',
    'top:0',
    `width:${pageWidthPx}px`,
    'height:1200px',
    'border:0',
    'opacity:0',
    'pointer-events:none',
    'z-index:-1',
  ].join(';');
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('PDF preview took too long to load.')), 15000);
      iframe.addEventListener('load', () => {
        window.clearTimeout(timeout);
        resolve();
      }, { once: true });
      iframe.srcdoc = html;
    });

    const frameDocument = iframe.contentDocument;
    if (!frameDocument) throw new Error('Could not render the PDF preview.');
    await frameDocument.fonts?.ready;

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);
    const page = frameDocument.querySelector<HTMLElement>('.page') ?? frameDocument.body;
    const canvas = await html2canvas(page, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: pageWidthPx,
      windowWidth: pageWidthPx,
      logging: false,
    });
    if (canvas.width === 0 || canvas.height === 0) throw new Error('The PDF preview is empty.');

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

function showWebPdfPreview(html: string, dialogTitle: string): void {
  const existingPreview = document.getElementById('autocare-pdf-preview');
  existingPreview?.remove();

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let pdfUrl: string | null = null;
  const overlay = document.createElement('div');
  overlay.id = 'autocare-pdf-preview';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', dialogTitle);
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'display:flex',
    'flex-direction:column',
    'box-sizing:border-box',
    'padding-top:env(safe-area-inset-top, 0px)',
    'padding-bottom:env(safe-area-inset-bottom, 0px)',
    'background:#fff',
  ].join(';');

  const toolbar = document.createElement('div');
  toolbar.style.cssText = [
    'display:grid',
    'grid-template-columns:auto minmax(0, 1fr) auto',
    'align-items:center',
    'gap:8px',
    'flex:0 0 auto',
    'padding:8px 12px',
    'border-bottom:1px solid #dbe3ec',
    'background:#fff',
    'font:600 14px Arial, sans-serif',
  ].join(';');

  const makeButton = (label: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText = [
      'min-height:44px',
      'padding:0 12px',
      'border:0',
      'border-radius:8px',
      'background:#eff6ff',
      'color:#1d4ed8',
      'font:inherit',
      'white-space:nowrap',
      'touch-action:manipulation',
    ].join(';');
    return button;
  };
  const actionStyles = [
    'min-height:44px',
    'padding:0 12px',
    'border:0',
    'border-radius:8px',
    'background:#eff6ff',
    'color:#1d4ed8',
    'font:600 14px Arial, sans-serif',
    'white-space:nowrap',
    'touch-action:manipulation',
  ].join(';');

  const closeButton = makeButton('Close');
  closeButton.setAttribute('aria-label', 'Close PDF preview');
  closeButton.addEventListener('click', () => {
    overlay.remove();
    if (pdfUrl) window.setTimeout(() => URL.revokeObjectURL(pdfUrl!), 60000);
    if (previousFocus?.isConnected) previousFocus.focus();
  });

  const title = document.createElement('div');
  title.textContent = dialogTitle;
  title.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center';

  const downloadButton = makeButton('Download PDF');
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  status.style.cssText = 'padding:8px 12px;color:#334155;font:13px Arial,sans-serif';
  status.hidden = true;

  const preview = document.createElement('iframe');
  preview.title = dialogTitle;
  preview.style.cssText = 'display:block;width:100%;min-height:0;flex:1 1 auto;border:0;background:#f3f4f6';
  downloadButton.addEventListener('click', async () => {
    downloadButton.disabled = true;
    downloadButton.textContent = 'Preparing…';
    status.hidden = false;
    status.textContent = 'Preparing your PDF…';
    try {
      const blob = await createPdfBlob(html, dialogTitle);
      pdfUrl = URL.createObjectURL(blob);
      const saveLink = document.createElement('a');
      saveLink.href = pdfUrl;
      saveLink.download = `${dialogTitle.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ') || 'AutoCare'}.pdf`;
      saveLink.textContent = 'Save PDF';
      saveLink.style.cssText = actionStyles;
      toolbar.replaceChild(saveLink, downloadButton);
      status.textContent = 'PDF ready. Tap Save PDF to download it.';
      saveLink.focus();
    } catch (error) {
      downloadButton.disabled = false;
      downloadButton.textContent = 'Try Again';
      status.textContent = error instanceof Error ? `Could not create the PDF: ${error.message}` : 'Could not create the PDF.';
    }
  });

  toolbar.append(closeButton, title, downloadButton);
  overlay.append(toolbar, status, preview);
  document.body.appendChild(overlay);
  preview.srcdoc = html;
  closeButton.focus();
}

/** Build a PDF from HTML and open it so the invoice can be viewed or sent. */
export async function openHtmlAsPdf(html: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    showWebPdfPreview(html, dialogTitle);
    return;
  }

  try {
    const { uri } = await Print.printToFileAsync({ html, width: A4_PDF.width, height: A4_PDF.height });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle,
        UTI: 'com.adobe.pdf',
      });
      return;
    }
    await Print.printAsync({ uri });
  } catch (fileError) {
    try {
      await Print.printAsync({ html, width: A4_PDF.width, height: A4_PDF.height });
    } catch {
      throw fileError instanceof Error ? fileError : new Error('Could not open the PDF.');
    }
  }
}
