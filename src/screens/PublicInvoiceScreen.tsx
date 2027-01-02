import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { invoices, type PublicInvoiceDto } from '../api/client';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicInvoice'>;

export default function PublicInvoiceScreen({ route }: Props) {
  const { invoiceId } = route.params;
  const [data, setData] = useState<PublicInvoiceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    invoices.getPublic(invoiceId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load invoice'))
      .finally(() => setLoading(false));
  }, [invoiceId]);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#1a3557" /></View>;
  }
  if (error) {
    return <View style={styles.center}><Text style={styles.error}>⚠ {error}</Text></View>;
  }
  if (!data) return null;

  const due = Math.max(0, Math.round((data.totalAmount - (data.paidAmount ?? 0)) * 100) / 100);
  const invoiceDate = new Date(data.createdAt).toLocaleDateString('en-IN');
  const isInsurance = data.billToType === 'insurance';
  const billToName = isInsurance
    ? data.job.insuranceCompany?.name ?? 'Insurance Company'
    : data.job.customer.name;

  if (Platform.OS === 'web') {
    const webStyle = `
      * { box-sizing: border-box; }
      html, body, #root { width: 100%; min-width: 0; max-width: none; margin: 0; }
      body { background: #f6f8fb; font-family: Arial, sans-serif; color: #0f172a; }
      .public-invoice-page { width: 100%; min-height: 100vh; background: #f6f8fb; padding: 24px 14px; }
      .public-invoice-card { width: 100%; max-width: 900px; margin: 0 auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; overflow: hidden; }
      .public-invoice-title { margin: 0 0 16px; font-size: 20px; }
      .public-invoice-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; margin-bottom: 16px; }
      .public-invoice-meta div { min-width: 0; overflow-wrap: anywhere; }
      .public-invoice-table { width: 100%; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; }
      .public-invoice-row { display: grid; grid-template-columns: minmax(0, 1fr) 70px 110px; align-items: center; border-bottom: 1px solid #eef2f7; }
      .public-invoice-row:last-child { border-bottom: 0; }
      .public-invoice-row.header { background: #f9fafb; font-weight: 700; }
      .public-invoice-cell { min-width: 0; padding: 10px; overflow-wrap: anywhere; }
      .public-invoice-cell.qty, .public-invoice-cell.amount { text-align: right; }
      .public-invoice-totals { width: 320px; max-width: 100%; margin: 16px 0 0 auto; }
      .public-invoice-total-row { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid #eef2f7; }
      .public-invoice-grand { border-top: 2px solid #0f172a; border-bottom: 0; margin-top: 6px; padding-top: 10px; font-size: 18px; font-weight: 800; }
      .public-invoice-due { color: #b91c1c; font-weight: 800; }
      @media (max-width: 600px) {
        .public-invoice-page { padding: 10px 8px 24px; }
        .public-invoice-card { border-radius: 8px; padding: 14px 10px; }
        .public-invoice-meta { grid-template-columns: 1fr; }
        .public-invoice-row { grid-template-columns: minmax(0, 1fr) 44px 92px; }
        .public-invoice-cell { padding: 8px 6px; font-size: 12px; }
        .public-invoice-totals { width: 100%; }
      }
    `;

    const children: React.ReactNode[] = [
      React.createElement('style', { key: 'style' }, webStyle),
      React.createElement('h1', { key: 'title', className: 'public-invoice-title' }, `Invoice ${data.invoiceNumber}`),
      React.createElement('div', { key: 'meta', className: 'public-invoice-meta' },
        React.createElement('div', { key: 'org' }, React.createElement('strong', null, 'Garage: '), data.organization.name),
        React.createElement('div', { key: 'date' }, React.createElement('strong', null, 'Date: '), invoiceDate),
        React.createElement('div', { key: 'customer' },
          React.createElement('strong', null, isInsurance ? 'Insurance: ' : 'Customer: '),
          billToName,
        ),
        React.createElement('div', { key: 'vehicle' },
          React.createElement('strong', null, 'Vehicle: '),
          `${data.job.vehicle.registrationNo} · ${data.job.vehicle.make} ${data.job.vehicle.model}`,
        ),
        React.createElement('div', { key: 'job' }, React.createElement('strong', null, 'Job: '), data.job.jobNumber),
        React.createElement('div', { key: 'status' },
          React.createElement('strong', null, 'Status: '),
          due > 0 ? 'Outstanding' : 'Paid',
        ),
      ),
      React.createElement('div', { key: 'table', className: 'public-invoice-table' },
        React.createElement('div', { key: 'header', className: 'public-invoice-row header' },
          React.createElement('div', { className: 'public-invoice-cell' }, 'Description'),
          React.createElement('div', { className: 'public-invoice-cell qty' }, 'Qty'),
          React.createElement('div', { className: 'public-invoice-cell amount' }, 'Amount'),
        ),
        ...data.lines.map((line, index) =>
          React.createElement('div', { key: `${line.description}-${index}`, className: 'public-invoice-row' },
            React.createElement('div', { className: 'public-invoice-cell' }, `${line.type.toUpperCase()} - ${line.description}`),
            React.createElement('div', { className: 'public-invoice-cell qty' }, String(line.quantity)),
            React.createElement('div', { className: 'public-invoice-cell amount' }, `₹${line.amount.toLocaleString('en-IN')}`),
          ),
        ),
      ),
      React.createElement('div', { key: 'totals', className: 'public-invoice-totals' },
        data.partsAmount > 0
          ? React.createElement('div', { key: 'parts', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Parts'), React.createElement('span', null, `₹${data.partsAmount.toLocaleString('en-IN')}`))
          : null,
        data.labourAmount > 0
          ? React.createElement('div', { key: 'labour', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Labour'), React.createElement('span', null, `₹${data.labourAmount.toLocaleString('en-IN')}`))
          : null,
        data.discountAmount > 0
          ? React.createElement('div', { key: 'discount', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Discount'), React.createElement('span', null, `- ₹${data.discountAmount.toLocaleString('en-IN')}`))
          : null,
        data.taxAmount > 0
          ? React.createElement('div', { key: 'tax', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Tax'), React.createElement('span', null, `₹${data.taxAmount.toLocaleString('en-IN')}`))
          : null,
        React.createElement('div', { key: 'grand', className: 'public-invoice-total-row public-invoice-grand' }, React.createElement('span', null, 'Grand Total'), React.createElement('span', null, `₹${data.totalAmount.toLocaleString('en-IN')}`)),
        React.createElement('div', { key: 'paid', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Paid'), React.createElement('span', null, `₹${(data.paidAmount ?? 0).toLocaleString('en-IN')}`)),
        React.createElement('div', { key: 'due', className: 'public-invoice-total-row' }, React.createElement('span', null, 'Balance'), React.createElement('span', { className: 'public-invoice-due' }, `₹${due.toLocaleString('en-IN')}`)),
      ),
    ];

    return React.createElement(
      'main',
      { className: 'public-invoice-page' },
      React.createElement('div', { className: 'public-invoice-card' }, ...children),
    );
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, Platform.OS === 'web' && styles.webContent]}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.invoiceCard, Platform.OS === 'web' && styles.webCard]}>
        <View style={styles.header}>
          <View style={styles.brandBlock}>
            <Text style={styles.brand}>{data.organization.name}</Text>
            {data.organization.phone ? <Text style={styles.brandDetail}>Ph: {data.organization.phone}</Text> : null}
          </View>
          <View style={styles.headerInvoice}>
            <Text style={styles.taxLabel}>TAX INVOICE</Text>
            <Text style={styles.invoiceNumber}>{data.invoiceNumber}</Text>
          </View>
        </View>

        <View style={[styles.summaryRow, Platform.OS === 'web' && styles.webSummaryRow]}>
          <View style={styles.summaryItem}>
            <Text style={styles.sectionLabel}>Invoice Date</Text>
            <Text style={styles.summaryValue}>{invoiceDate}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.sectionLabel}>Job No.</Text>
            <Text style={styles.summaryValue}>{data.job.jobNumber}</Text>
          </View>
          {data.job.vehicle.registrationNo ? (
            <View style={styles.summaryItem}>
              <Text style={styles.sectionLabel}>Vehicle</Text>
              <Text style={styles.summaryValue}>{data.job.vehicle.registrationNo}</Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.partiesRow, Platform.OS === 'web' && styles.webPartiesRow]}>
          <View style={styles.partyCard}>
            <Text style={styles.sectionLabel}>{isInsurance ? 'Insurance Company' : 'Customer'}</Text>
            <Text style={styles.partyName}>{billToName}</Text>
            {!isInsurance && data.job.customer.phone ? (
              <Text style={styles.partyDetail}>Contact: {data.job.customer.phone}</Text>
            ) : null}
            {data.job.customer.address ? (
              <Text style={styles.partyDetail}>{data.job.customer.address}</Text>
            ) : null}
            {data.job.customer.gstin ? (
              <Text style={styles.partyDetail}>GSTIN: {data.job.customer.gstin}</Text>
            ) : null}
          </View>
          <View style={styles.partyCard}>
            <Text style={styles.sectionLabel}>Vehicle Details</Text>
            <Text style={styles.partyName}>{data.job.vehicle.registrationNo}</Text>
            <Text style={styles.partyDetail}>{data.job.vehicle.make} {data.job.vehicle.model}</Text>
            {data.job.vehicle.year ? <Text style={styles.partyDetail}>Year: {data.job.vehicle.year}</Text> : null}
            {data.job.vehicle.fuel ? <Text style={styles.partyDetail}>Fuel: {data.job.vehicle.fuel}</Text> : null}
          </View>
        </View>

        <View style={styles.linesHeader}>
          <Text style={[styles.linesText, styles.descriptionColumn]}>Description</Text>
          <Text style={[styles.linesText, styles.qtyColumn]}>Qty</Text>
          <Text style={[styles.linesText, styles.amountColumn]}>Amount</Text>
        </View>
        {data.lines.map((line, index) => (
          <View key={`${line.description}-${index}`} style={styles.lineRow}>
            <View style={styles.descriptionColumn}>
              <Text style={styles.lineType}>{line.type.toUpperCase()}</Text>
              <Text style={styles.lineDescription}>{line.description}</Text>
            </View>
            <Text style={[styles.lineValue, styles.qtyColumn]}>{line.quantity}</Text>
            <Text style={[styles.lineValue, styles.amountColumn]}>
              ₹{line.amount.toLocaleString('en-IN')}
            </Text>
          </View>
        ))}

        <View style={styles.totalsCard}>
          {data.partsAmount > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Parts</Text>
              <Text style={styles.totalValue}>₹{data.partsAmount.toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          {data.labourAmount > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Labour</Text>
              <Text style={styles.totalValue}>₹{data.labourAmount.toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          {data.discountAmount > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Discount</Text>
              <Text style={styles.discountValue}>- ₹{data.discountAmount.toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          {data.taxAmount > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Tax</Text>
              <Text style={styles.totalValue}>₹{data.taxAmount.toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          <View style={[styles.totalRow, styles.grandRow]}>
            <Text style={styles.grandLabel}>Grand Total</Text>
            <Text style={styles.grandValue}>₹{data.totalAmount.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Paid</Text>
            <Text style={styles.paidValue}>₹{(data.paidAmount ?? 0).toLocaleString('en-IN')}</Text>
          </View>
          <View style={[styles.totalRow, styles.balanceRow]}>
            <Text style={styles.balanceLabel}>Balance</Text>
            <Text style={styles.balanceValue}>₹{due.toLocaleString('en-IN')}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', backgroundColor: '#eef2f7' },
  content: { width: '100%', alignItems: 'center', padding: Platform.OS === 'web' ? 24 : 10, paddingBottom: 32 },
  webContent: { minWidth: 0 },
  webCard: { maxWidth: 980 },
  invoiceCard: { width: '100%', maxWidth: 980, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d8dee8', borderRadius: 8, overflow: 'hidden' },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1a3557',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  brandBlock: { flex: 1, paddingRight: 8 },
  brand: { color: '#fff', fontSize: Platform.OS === 'web' ? 20 : 17, fontWeight: '900' },
  brandDetail: { color: '#dbeafe', fontSize: 11, marginTop: 3 },
  headerInvoice: { alignItems: 'flex-end' },
  taxLabel: { color: '#dbeafe', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  invoiceNumber: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 3 },
  summaryRow: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', borderBottomWidth: 1, borderColor: '#d8dee8' },
  webSummaryRow: { flexWrap: 'nowrap' },
  summaryItem: { flexGrow: 1, flexBasis: 120, minWidth: 120, paddingHorizontal: 12, paddingVertical: 10, borderRightWidth: 1, borderColor: '#e8edf4' },
  sectionLabel: { color: '#64748b', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', marginBottom: 4 },
  summaryValue: { color: '#0f172a', fontSize: 12, fontWeight: '800' },
  partiesRow: { width: '100%', flexDirection: 'column', borderBottomWidth: 1, borderColor: '#d8dee8' },
  webPartiesRow: { flexDirection: 'row' },
  partyCard: { flex: 1, width: '100%', minWidth: 0, padding: 12, borderBottomWidth: 1, borderColor: '#e8edf4' },
  partyName: { color: '#0f172a', fontSize: 14, fontWeight: '900', marginBottom: 3 },
  partyDetail: { color: '#334155', fontSize: 12, lineHeight: 18 },
  linesHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e8edf4',
    borderBottomWidth: 1,
    borderColor: '#b8c2d1',
    paddingVertical: 8,
  },
  linesText: { color: '#334155', fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  lineRow: {
    width: '100%',
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#e8edf4',
  },
  descriptionColumn: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  qtyColumn: { width: 48, textAlign: 'center', paddingHorizontal: 4 },
  amountColumn: { width: 112, textAlign: 'right', paddingHorizontal: 8 },
  lineType: { color: '#64748b', fontSize: 9, fontWeight: '800', marginBottom: 2 },
  lineDescription: { color: '#0f172a', fontSize: 12, fontWeight: '700' },
  lineValue: { color: '#0f172a', fontSize: 12, fontWeight: '800' },
  totalsCard: { width: '100%', maxWidth: Platform.OS === 'web' ? 420 : '100%', alignSelf: 'flex-end', padding: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 34, borderBottomWidth: 1, borderColor: '#edf1f6' },
  totalLabel: { color: '#475569', fontSize: 12 },
  totalValue: { color: '#0f172a', fontSize: 13, fontWeight: '800' },
  discountValue: { color: '#b45309', fontSize: 13, fontWeight: '800' },
  grandRow: { borderTopWidth: 2, borderTopColor: '#0f172a', borderBottomWidth: 0, marginTop: 4, paddingTop: 6 },
  grandLabel: { color: '#0f172a', fontSize: 14, fontWeight: '900' },
  grandValue: { color: '#0f172a', fontSize: 17, fontWeight: '900' },
  paidValue: { color: '#166534', fontSize: 13, fontWeight: '800' },
  balanceRow: { borderBottomWidth: 0 },
  balanceLabel: { color: '#991b1b', fontSize: 13, fontWeight: '900' },
  balanceValue: { color: '#b91c1c', fontSize: 15, fontWeight: '900' },
  center: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: '#b91c1c', fontSize: 16 },
});
