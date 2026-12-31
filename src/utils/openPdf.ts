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

async function showWebPdfPreview(html: string, dialogTitle: string): Promise<void> {
  try {
    const blob = await createPdfBlob(html, dialogTitle);
    const fileName = `${dialogTitle.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ') || 'AutoCare'}.pdf`;
    const file = new File([blob], fileName, { type: 'application/pdf' });
    const existingPreview = document.getElementById('autocare-pdf-preview');
    existingPreview?.remove();

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
      'padding-top:env(safe-area-inset-top,0px)',
      'padding-bottom:env(safe-area-inset-bottom,0px)',
      'background:#fff',
    ].join(';');

    const toolbar = document.createElement('div');
    toolbar.style.cssText = [
      'display:grid',
      'grid-template-columns:auto minmax(0,1fr) auto',
      'align-items:center',
      'gap:8px',
      'flex:0 0 auto',
      'min-height:60px',
      'padding:8px 12px',
      'border-bottom:1px solid #dbe3ec',
      'background:#fff',
      'font:600 14px Arial,sans-serif',
    ].join(';');

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Close';
    closeButton.style.cssText = 'min-height:44px;padding:0 12px;border:0;border-radius:8px;background:#eff6ff;color:#1d4ed8;font:600 14px Arial,sans-serif';

    const title = document.createElement('div');
    title.textContent = dialogTitle;
    title.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px';

    const shareButton = document.createElement('button');
    shareButton.type = 'button';
    shareButton.textContent = 'Share PDF';
    shareButton.style.cssText = 'min-height:44px;padding:0 12px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:600 14px Arial,sans-serif;white-space:nowrap';

    closeButton.addEventListener('click', () => {
      overlay.remove();
      if (previousFocus?.isConnected) previousFocus.focus();
    });

    shareButton.addEventListener('click', async () => {
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
          await navigator.share({ title: dialogTitle, text: dialogTitle, files: [file] });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
    });

    actions.append(shareButton);
    toolbar.append(closeButton, title, actions);

    const previewViewport = document.createElement('div');
    previewViewport.style.cssText =
      'position:relative;display:block;width:100%;min-height:0;flex:1 1 auto;' +
      'overflow:hidden;background:#f3f4f6';

    const preview = document.createElement('iframe');
    preview.title = dialogTitle;
    preview.setAttribute('scrolling', 'no');
    preview.srcdoc = html;
    preview.style.cssText =
      'position:absolute;top:0;left:0;width:794px;height:1123px;border:0;' +
      'background:#fff;transform-origin:top left';

    const fitPreview = () => {
      const viewportWidth = previewViewport.clientWidth;
      const viewportHeight = previewViewport.clientHeight;
      const scale = Math.min(viewportWidth / 794, viewportHeight / 1123);
      preview.style.transform = `scale(${scale})`;
      preview.style.left = `${Math.max(0, (viewportWidth - 794 * scale) / 2)}px`;
      preview.style.top = `${Math.max(0, (viewportHeight - 1123 * scale) / 2)}px`;
    };
    preview.onload = fitPreview;
    window.addEventListener('resize', fitPreview);
    closeButton.addEventListener('click', () => window.removeEventListener('resize', fitPreview), { once: true });

    previewViewport.appendChild(preview);
    overlay.append(toolbar, previewViewport);
    document.body.appendChild(overlay);
    closeButton.focus();
  } catch (error) {
    throw error;
  }
}

/** Build a PDF from HTML and open it so the invoice can be viewed or sent. */
export async function openHtmlAsPdf(html: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    await showWebPdfPreview(html, dialogTitle);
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
