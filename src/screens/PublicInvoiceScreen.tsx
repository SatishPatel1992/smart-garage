import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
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

  const due = Math.round((data.totalAmount - (data.paidAmount ?? 0)) * 100) / 100;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.brand}>{data.organization.name}</Text>
          <View>
            <Text style={styles.invoiceLabel}>TAX INVOICE</Text>
            <Text style={styles.invoiceNumber}>{data.invoiceNumber}</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoCell}>
            <Text style={styles.sectionLabel}>Customer</Text>
            <Text style={styles.name}>{data.job.customer.name}</Text>
            <Text style={styles.detail}>Contact: {data.job.customer.phone}</Text>
          </View>
          <View style={styles.infoCell}>
            <Text style={styles.sectionLabel}>Vehicle</Text>
            <Text style={styles.name}>{data.job.vehicle.registrationNo}</Text>
            <Text style={styles.detail}>{data.job.vehicle.make} {data.job.vehicle.model}</Text>
          </View>
        </View>

        {data.lines.map((line, index) => (
          <View key={`${line.description}-${index}`} style={styles.line}>
            <Text style={styles.lineName}>{line.description}</Text>
            <Text style={styles.lineAmount}>₹{line.amount.toLocaleString('en-IN')}</Text>
          </View>
        ))}

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Tax</Text>
            <Text>₹{data.taxAmount.toLocaleString('en-IN')}</Text>
          </View>
          {data.discountAmount > 0 && (
            <View style={styles.totalRow}>
              <Text>Discount</Text>
              <Text>₹{data.discountAmount.toLocaleString('en-IN')}</Text>
            </View>
          )}
          <View style={[styles.totalRow, styles.grandTotal]}>
            <Text style={styles.grandLabel}>Total</Text>
            <Text style={styles.grandValue}>₹{data.totalAmount.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>Due</Text>
            <Text style={styles.due}>₹{Math.max(0, due).toLocaleString('en-IN')}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff' },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', padding: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: '#b91c1c', fontSize: 16 },
  card: { width: '100%', borderWidth: 1, borderColor: '#94a3b8', backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1a3557', padding: 20 },
  brand: { color: '#fff', fontSize: 20, fontWeight: '800' },
  invoiceLabel: { color: '#cbd5e1', fontSize: 11, fontWeight: '700', textAlign: 'right' },
  invoiceNumber: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 4 },
  infoRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#94a3b8' },
  infoCell: { flex: 1, padding: 16, borderRightWidth: 1, borderColor: '#94a3b8' },
  sectionLabel: { color: '#64748b', fontSize: 11, fontWeight: '700', marginBottom: 6 },
  name: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  detail: { marginTop: 4, color: '#334155' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#e2e8f0' },
  lineName: { flex: 1, color: '#0f172a' },
  lineAmount: { fontWeight: '700', color: '#0f172a' },
  totals: { marginLeft: 'auto', width: 320, maxWidth: '100%', padding: 16 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  grandTotal: { borderTopWidth: 2, borderColor: '#0f172a', marginTop: 6 },
  grandLabel: { fontWeight: '800' },
  grandValue: { fontSize: 18, fontWeight: '900' },
  due: { color: '#b91c1c', fontWeight: '800' },
});
