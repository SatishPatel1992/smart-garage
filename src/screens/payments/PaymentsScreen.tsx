import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, TextInput, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { invoices as invoicesApi } from '../../api/client';
import type { InvoiceListItemDto } from '../../api/client';

export default function PaymentsScreen() {
  const [invoices, setInvoices] = useState<InvoiceListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [amountById, setAmountById] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoading(true);
    invoicesApi.list()
      .then((res) => setInvoices(res.invoices))
      .catch(() => setInvoices([]))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const record = async (inv: InvoiceListItemDto) => {
    const nextPaid = parseFloat(amountById[inv.id] ?? '');
    if (Number.isNaN(nextPaid) || nextPaid < 0) {
      Alert.alert('Invalid', 'Enter the total amount received so far.');
      return;
    }
    try {
      await invoicesApi.updatePaidAmount(inv.id, nextPaid);
      load();
      Alert.alert('Saved', `Payment recorded on ${inv.invoiceNumber}.`);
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
      ListEmptyComponent={<Text style={styles.empty}>No invoices yet. Payments are recorded against invoices.</Text>}
      renderItem={({ item }) => {
        const due = Math.max(0, item.totalAmount - item.paidAmount);
        return (
          <View style={styles.card}>
            <Text style={styles.title}>{item.invoiceNumber}</Text>
            <Text style={styles.meta}>{item.jobNumber ?? 'Job'} · Total ₹{item.totalAmount.toLocaleString('en-IN')}</Text>
            <Text style={styles.meta}>Paid ₹{item.paidAmount.toLocaleString('en-IN')} · Due ₹{due.toLocaleString('en-IN')}</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              placeholder="Total paid amount"
              placeholderTextColor="#94a3b8"
              value={amountById[item.id] ?? String(item.paidAmount)}
              onChangeText={(text) => setAmountById((prev) => ({ ...prev, [item.id]: text }))}
            />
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
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
  input: { backgroundColor: '#f8fafc', borderRadius: 8, padding: 10, marginTop: 10, color: '#1e293b' },
  button: { marginTop: 10, backgroundColor: '#3b82f6', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600' },
});
