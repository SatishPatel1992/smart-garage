import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { A4_PDF } from './invoicePdf';

function showWebPdfPreview(html: string, dialogTitle: string): void {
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

  const closeButton = makeButton('Close');
  closeButton.setAttribute('aria-label', 'Close PDF preview');
  closeButton.addEventListener('click', () => {
    overlay.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
  });

  const title = document.createElement('div');
  title.textContent = dialogTitle;
  title.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center';

  const printButton = makeButton('Print / Save PDF');
  printButton.disabled = true;

  const preview = document.createElement('iframe');
  preview.title = dialogTitle;
  preview.style.cssText = 'display:block;width:100%;min-height:0;flex:1 1 auto;border:0;background:#f3f4f6';
  preview.addEventListener('load', () => {
    printButton.disabled = false;
  }, { once: true });
  printButton.addEventListener('click', () => {
    preview.contentWindow?.focus();
    preview.contentWindow?.print();
  });

  toolbar.append(closeButton, title, printButton);
  overlay.append(toolbar, preview);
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
