import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { A4_PDF } from './invoicePdf';

/** Build a PDF from HTML and open it so the invoice can be viewed or sent. */
export async function openHtmlAsPdf(html: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      throw new Error('Allow pop-ups to open the PDF print window.');
    }
    printWindow.opener = null;
    const returnUrl = `${window.location.origin}/`.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const toolbarStyles = `
      <style>
        .autocare-pdf-toolbar {
          position: sticky;
          top: 0;
          z-index: 9999;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          background: #fff;
          border-bottom: 1px solid #dbe3ec;
          font: 600 14px Arial, sans-serif;
        }
        .autocare-pdf-toolbar a,
        .autocare-pdf-toolbar button {
          border: 0;
          border-radius: 8px;
          padding: 10px 12px;
          background: #eff6ff;
          color: #1d4ed8;
          font: inherit;
          text-decoration: none;
        }
        @media print {
          .autocare-pdf-toolbar { display: none !important; }
        }
      </style>
    `;
    const toolbar = `
      <div class="autocare-pdf-toolbar">
        <a href="${returnUrl}">Back to AutoCare</a>
        <button type="button" onclick="window.print()">Print / Save PDF</button>
      </div>
    `;
    if (!/<\/head>/i.test(html) || !/<body(?:\s[^>]*)?>/i.test(html)) {
      printWindow.close();
      throw new Error('Could not prepare the PDF preview page.');
    }
    const printableHtml = html
      .replace(/<\/head>/i, `${toolbarStyles}</head>`)
      .replace(/<body(?:\s[^>]*)?>/i, (bodyTag) => `${bodyTag}${toolbar}`);
    printWindow.document.open();
    printWindow.document.write(printableHtml);
    printWindow.document.close();
    printWindow.document.title = dialogTitle;
    printWindow.setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 250);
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
