import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { invoices, type PublicInvoiceDto } from '../api/client';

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

  if (!data) return null;

  const due = Math.max(0, Math.round((data.totalAmount - (data.paidAmount ?? 0)) * 100) / 100);
  const invoiceDate = new Date(data.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const isInsurance = data.billToType === 'insurance';
  const billToName = isInsurance
    ? data.job.insuranceCompany?.name ?? 'Insurance Company'
    : data.job.customer.name;

  return (
    <main style={{ minHeight: '100vh', width: '100%', background: '#f6f8fb', padding: '24px 14px' }}>
      <div style={{
        width: '100%',
        maxWidth: 900,
        margin: '0 auto',
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        padding: 20,
      }}>
        <h1 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>Invoice {data.invoiceNumber}</h1>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '10px 16px',
          marginTop: 16,
        }} className="public-invoice-meta">
          <div><strong>Garage:</strong> {data.organization.name}</div>
          <div><strong>Date:</strong> {invoiceDate}</div>
          <div><strong>{isInsurance ? 'Insurance' : 'Customer'}:</strong> {billToName}</div>
          <div><strong>Vehicle:</strong> {data.job.vehicle.registrationNo} · {data.job.vehicle.make} {data.job.vehicle.model}</div>
          <div><strong>Job:</strong> {data.job.jobNumber}</div>
          <div><strong>Status:</strong> {due > 0 ? 'Outstanding' : 'Paid'}</div>
        </div>

        <div style={{ marginTop: 16, border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
          <div className="public-invoice-row public-invoice-header">
            <div style={{ padding: 10, fontWeight: 700 }}>Description</div>
            <div style={{ padding: 10, fontWeight: 700, textAlign: 'right' }}>Qty</div>
            <div style={{ padding: 10, fontWeight: 700, textAlign: 'right' }}>Amount</div>
          </div>
          {data.lines.map((line, index) => (
            <div key={`${line.description}-${index}`} className="public-invoice-row">
              <div style={{ padding: 10, minWidth: 0 }}>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>{line.type.toUpperCase()}</div>
                <div style={{ fontWeight: 600 }}>{line.description}</div>
              </div>
              <div style={{ padding: 10, textAlign: 'right' }}>{line.quantity}</div>
              <div style={{ padding: 10, textAlign: 'right', fontWeight: 700 }}>
                ₹{line.amount.toLocaleString('en-IN')}
              </div>
            </div>
          ))}
        </div>

        <div style={{ width: '320px', maxWidth: '100%', margin: '16px 0 0 auto' }} className="public-invoice-totals">
          {data.partsAmount > 0 && (
            <TotalRow label="Parts" value={`₹${data.partsAmount.toLocaleString('en-IN')}`} />
          )}
          {data.labourAmount > 0 && (
            <TotalRow label="Labour" value={`₹${data.labourAmount.toLocaleString('en-IN')}`} />
          )}
          {data.discountAmount > 0 && (
            <TotalRow label="Discount" value={`- ₹${data.discountAmount.toLocaleString('en-IN')}`} valueColor="#b45309" />
          )}
          {data.taxAmount > 0 && (
            <TotalRow label="Tax" value={`₹${data.taxAmount.toLocaleString('en-IN')}`} />
          )}
          <TotalRow label="Grand Total" value={`₹${data.totalAmount.toLocaleString('en-IN')}`} bold />
          <TotalRow label="Paid" value={`₹${(data.paidAmount ?? 0).toLocaleString('en-IN')}`} valueColor="#166534" />
          <TotalRow label="Balance" value={`₹${due.toLocaleString('en-IN')}`} bold valueColor="#b91c1c" />
        </div>
      </div>

      <style>{`
        html, body, #root {
          width: 100%;
          min-width: 0;
          max-width: none;
        }
        body {
          margin: 0;
        }
        .public-invoice-row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 70px 110px;
          border-bottom: 1px solid #eef2f7;
        }
        .public-invoice-row:last-child {
          border-bottom: 0;
        }
        .public-invoice-header {
          background: #f9fafb;
        }
        .public-invoice-totals > div:last-child {
          border-bottom: 0;
        }
        @media (max-width: 600px) {
          main {
            padding: 10px 8px 24px !important;
          }
          main > div {
            border-radius: 8px;
            padding: 14px 10px !important;
          }
          .public-invoice-meta {
            grid-template-columns: 1fr !important;
          }
          .public-invoice-row {
            grid-template-columns: minmax(0, 1fr) 44px 92px;
          }
          .public-invoice-row > div {
            padding: 8px 6px !important;
            font-size: 12px;
          }
          .public-invoice-totals {
            width: 100% !important;
          }
        }
      `}</style>
    </main>
  );
}

function TotalRow({
  label,
  value,
  bold = false,
  valueColor,
}: {
  label: string;
  value: string;
  bold?: boolean;
  valueColor?: string;
}) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      gap: 16,
      padding: '6px 0',
      borderBottom: '1px solid #eef2f7',
      fontWeight: bold ? 800 : 400,
    }}>
      <span>{label}</span>
      <span style={{ color: valueColor }}>{value}</span>
    </div>
  );
}
