import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { creditNotes as cnApi, invoices as invoicesApi } from '../../api/client';
import type { CreditNoteDto, InvoiceListItemDto } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

function fmtINR(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CreditNotesScreen() {
  const { selectedBranchId } = useBranch();
  const [creditNotesList, setCreditNotesList] = useState<CreditNoteDto[]>([]);
  const [invoices, setInvoices] = useState<InvoiceListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [selInvoiceId, setSelInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [issuing, setIssuing] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cnRes, invRes] = await Promise.all([cnApi.list(), invoicesApi.list()]);
      setCreditNotesList(cnRes.creditNotes);
      setInvoices(invRes.invoices);
    } catch {
      setError('Failed to load credit notes');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useFocusEffect(useCallback(() => { void fetchAll(); }, [fetchAll]));

  const handleIssue = async () => {
    if (!selInvoiceId) { Alert.alert('Invoice', 'Please select an invoice.'); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { Alert.alert('Amount', 'Enter a valid amount greater than 0.'); return; }
    if (!reason.trim()) { Alert.alert('Reason', 'Please enter a reason for the credit note.'); return; }
    const inv = invoices.find((i) => i.id === selInvoiceId);
    if (inv && amt > inv.totalAmount) {
      Alert.alert('Amount', `Amount cannot exceed the invoice total of ${fmtINR(inv.totalAmount)}.`);
      return;
    }
    setIssuing(true);
    try {
      const created = await cnApi.create({ invoiceId: selInvoiceId, amount: amt, reason: reason.trim() });
      setCreditNotesList((prev) => [created, ...prev]);
      setShowIssueModal(false);
      setSelInvoiceId('');
      setAmount('');
      setReason('');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to create credit note.');
    } finally {
      setIssuing(false);
    }
  };

  const totalCreditIssued = creditNotesList.reduce((s, cn) => s + cn.amount, 0);

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Issue and track credit notes against invoices</Text>
      <View style={styles.stats}>
        <View style={styles.stat}><Text style={styles.statValue}>{creditNotesList.length}</Text><Text style={styles.statLabel}>Credit notes</Text></View>
        <View style={styles.stat}><Text style={styles.statValue}>{fmtINR(totalCreditIssued)}</Text><Text style={styles.statLabel}>Credit issued</Text></View>
      </View>
      <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowIssueModal(true)}>
        <Text style={styles.primaryBtnText}>Issue credit note</Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color="#3b82f6" /> : (
        <FlatList
          data={creditNotesList}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No credit notes</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.number}>{item.creditNoteNumber}</Text>
              <Text style={styles.meta}>{item.invoiceNumber ?? item.invoiceId}</Text>
              <Text style={styles.amount}>{fmtINR(item.amount)}</Text>
              <Text style={styles.meta}>{item.reason}</Text>
            </View>
          )}
        />
      )}
      <Modal visible={showIssueModal} transparent animationType="fade" onRequestClose={() => setShowIssueModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Issue credit note</Text>
            <Text style={styles.label}>Invoice</Text>
            <FlatList
              data={invoices}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 160 }}
              renderItem={({ item }) => (
                <TouchableOpacity style={[styles.invoiceRow, selInvoiceId === item.id && styles.invoiceRowOn]} onPress={() => setSelInvoiceId(item.id)}>
                  <Text>{item.invoiceNumber} · {fmtINR(item.totalAmount)}</Text>
                </TouchableOpacity>
              )}
            />
            <Text style={styles.label}>Amount (₹)</Text>
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#94a3b8" />
            <Text style={styles.label}>Reason</Text>
            <TextInput style={styles.input} value={reason} onChangeText={setReason} placeholder="Reason" placeholderTextColor="#94a3b8" />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowIssueModal(false)}><Text style={styles.secondaryBtnText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleIssue()} disabled={issuing}>
                <Text style={styles.primaryBtnText}>{issuing ? 'Saving…' : 'Issue'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9', padding: 16 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12 },
  statValue: { fontSize: 18, fontWeight: '700', color: '#6d28d9' },
  statLabel: { fontSize: 12, color: '#64748b', marginTop: 4 },
  primaryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12, flex: 1 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  error: { color: '#dc2626', marginBottom: 8 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8 },
  number: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', color: '#0d9488', marginTop: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)', justifyContent: 'center', padding: 20 },
  modal: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 10, color: '#1e293b' },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 8, marginBottom: 6 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#1e293b' },
  invoiceRow: { paddingVertical: 8, paddingHorizontal: 8, borderRadius: 8 },
  invoiceRowOn: { backgroundColor: '#eff6ff' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondaryBtn: { flex: 1, backgroundColor: '#e2e8f0', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { color: '#334155', fontWeight: '700' },
});
