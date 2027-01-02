import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { invoices, type PublicInvoiceDto } from '../api/client';
import { buildInvoiceHtml } from '../components/InvoicePDF';

export default function PublicInvoice() {
  const { invoiceId = '' } = useParams();
  const [data, setData] = useState<PublicInvoiceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!invoiceId) {
      setError('Invalid invoice link.');
      setLoading(false);
      return;
    }
    setLoading(true);
    invoices.getPublic(invoiceId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load invoice.'))
      .finally(() => setLoading(false));
  }, [invoiceId]);

  if (loading) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Loading invoice…</div>;
  }

  if (error) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#b91c1c' }}>⚠ {error}</div>;
  }

  if (!data?.estimate) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Invoice estimate details are unavailable.</div>;
  }

  const html = buildInvoiceHtml({
    inv: data,
    estimate: data.estimate,
    job: data.job,
    org: data.organization,
    mode: data.billToType ?? 'customer',
  }, false).replace(
    'body { font-family: \'Segoe UI\', Arial, sans-serif; font-size: 12px; color: #111; background: #fff; }',
    'body { font-family: \'Segoe UI\', Arial, sans-serif; font-size: 12px; color: #111; background: #fff; }',
  ).replace(
    '.page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 8mm 10mm 10mm; }',
    '.page { width: 100%; max-width: none; min-height: 100vh; margin: 0; padding: 24px 32px; background: #fff; }',
  ).replace(
    '@media print {',
    '@media print {',
  );

  return (
    <div style={{ minHeight: '100vh', background: '#fff' }}>
      <iframe
        title={`Invoice ${data.invoiceNumber}`}
        srcDoc={html}
        style={{ width: '100%', height: '100vh', border: 0, display: 'block', background: '#fff' }}
      />
    </div>
  );
}
