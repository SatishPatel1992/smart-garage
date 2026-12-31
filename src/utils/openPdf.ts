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
  const viewer = window.open('', '_blank');
  if (viewer) {
    viewer.document.open();
    viewer.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${dialogTitle.replace(/[<>&"]/g, '')}</title></head><body style="margin:0;display:grid;place-items:center;min-height:100vh;font:16px Arial,sans-serif;color:#334155">Preparing PDF…</body></html>`);
    viewer.document.close();
  }

  try {
    const blob = await createPdfBlob(html, dialogTitle);
    const pdfUrl = URL.createObjectURL(blob);
    const fileName = `${dialogTitle.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ') || 'AutoCare'}.pdf`;

    if (viewer && !viewer.closed) {
      viewer.location.replace(pdfUrl);
    } else {
      window.location.assign(pdfUrl);
    }

    const downloadLink = document.createElement('a');
    downloadLink.href = pdfUrl;
    downloadLink.download = fileName;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();

    window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 5 * 60 * 1000);
  } catch (error) {
    if (viewer && !viewer.closed) viewer.close();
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
