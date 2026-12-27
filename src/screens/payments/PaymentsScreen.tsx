import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, TextInput, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { invoices as invoicesApi, payments as paymentsApi } from '../../api/client';
import type { DayCloseDto, InvoiceListItemDto } from '../../api/client';
import type { PaymentMethod } from '../../types/models';
import { useBranch } from '../../context/BranchContext';

function todayIst() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

const METHODS: PaymentMethod[] = ['cash', 'upi', 'card', 'bank_transfer'];

export default function PaymentsScreen() {
  const { selectedBranchId } = useBranch();
  const [invoices, setInvoices] = useState<InvoiceListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [amountById, setAmountById] = useState<Record<string, string>>({});
  const [methodById, setMethodById] = useState<Record<string, PaymentMethod>>({});
  const [dayClose, setDayClose] = useState<DayCloseDto | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([invoicesApi.list(), paymentsApi.dayClose(todayIst())])
      .then(([invoiceRes, close]) => {
        setInvoices(invoiceRes.invoices);
        setDayClose(close);
      })
      .catch(() => {
        setInvoices([]);
        setDayClose(null);
      })
      .finally(() => setLoading(false));
  }, [selectedBranchId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const record = async (inv: InvoiceListItemDto) => {
    const amount = parseFloat(amountById[inv.id] ?? '');
    if (Number.isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Enter the amount received now.');
      return;
    }
    const nextPaid = Math.round((inv.paidAmount + amount) * 100) / 100;
    if (nextPaid > inv.totalAmount + 0.009) {
      Alert.alert('Overpayment', `Due amount is ₹${Math.max(0, inv.totalAmount - inv.paidAmount).toLocaleString('en-IN')}.`);
      return;
    }
    const method = methodById[inv.id] ?? 'cash';
    try {
      await invoicesApi.updatePaidAmount(inv.id, nextPaid, method, amount);
      setAmountById((prev) => ({ ...prev, [inv.id]: '' }));
      load();
      Alert.alert('Saved', `₹${amount.toLocaleString('en-IN')} recorded via ${method === 'bank_transfer' ? 'bank' : method}.`);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not record payment.');
    }
  };

  if (loading) return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={invoices}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={styles.closeCard}>
          <Text style={styles.closeTitle}>Day close · {dayClose?.date ?? todayIst()}</Text>
          <Text style={styles.closeLine}>Cash ₹{(dayClose?.cash ?? 0).toLocaleString('en-IN')}</Text>
          <Text style={styles.closeLine}>UPI ₹{(dayClose?.upi ?? 0).toLocaleString('en-IN')}</Text>
          <Text style={styles.closeLine}>Card ₹{(dayClose?.card ?? 0).toLocaleString('en-IN')}</Text>
          <Text style={styles.closeLine}>Bank ₹{(dayClose?.bankTransfer ?? 0).toLocaleString('en-IN')}</Text>
          <Text style={styles.closeTotal}>Collected ₹{(dayClose?.collected ?? 0).toLocaleString('en-IN')}</Text>
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>No invoices yet. Payments are recorded against invoices.</Text>}
      renderItem={({ item }) => {
        const due = Math.max(0, item.totalAmount - item.paidAmount);
        const method = methodById[item.id] ?? 'cash';
        return (
          <View style={styles.card}>
            <Text style={styles.title}>{item.invoiceNumber}</Text>
            <Text style={styles.meta}>{item.jobNumber ?? 'Job'} · Total ₹{item.totalAmount.toLocaleString('en-IN')}</Text>
            <Text style={styles.meta}>Paid ₹{item.paidAmount.toLocaleString('en-IN')} · Due ₹{due.toLocaleString('en-IN')}</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              placeholder="Amount received now"
              placeholderTextColor="#94a3b8"
              value={amountById[item.id] ?? ''}
              onChangeText={(text) => setAmountById((prev) => ({ ...prev, [item.id]: text }))}
            />
            <View style={styles.methodRow}>
              {METHODS.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.methodChip, method === m && styles.methodChipSelected]}
                  onPress={() => setMethodById((prev) => ({ ...prev, [item.id]: m }))}
                >
                  <Text style={[styles.methodText, method === m && styles.methodTextSelected]}>
                    {m === 'bank_transfer' ? 'Bank' : m.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.button} onPress={() => record(item)}>
              <Text style={styles.buttonText}>Record payment</Text>
            </TouchableOpacity>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 24 },
  closeCard: { backgroundColor: '#0f172a', borderRadius: 12, padding: 14, marginBottom: 12 },
  closeTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  closeLine: { color: '#e2e8f0', fontSize: 14, marginTop: 2 },
  closeTotal: { color: '#86efac', fontSize: 16, fontWeight: '700', marginTop: 8 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
  input: { backgroundColor: '#f8fafc', borderRadius: 8, padding: 10, marginTop: 10, color: '#1e293b' },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  methodChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#e2e8f0' },
  methodChipSelected: { backgroundColor: '#0f172a' },
  methodText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  methodTextSelected: { color: '#fff' },
  button: { marginTop: 10, backgroundColor: '#3b82f6', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600' },
});
