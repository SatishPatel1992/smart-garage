import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { parts as partsApi, suppliers as suppliersApi, jobs as jobsApi, stockMovements as stockApi } from '../../api/client';
import type { PartDto, SupplierDto, JobCardDto, StockMovementDto } from '../../api/client';

type TabType = 'list' | 'purchase' | 'issue' | 'return';

export default function StockInOutScreen() {
  const [tab, setTab] = useState<TabType>('list');
  const [parts, setParts] = useState<PartDto[]>([]);
  const [vendors, setVendors] = useState<SupplierDto[]>([]);
  const [jobs, setJobs] = useState<JobCardDto[]>([]);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [partId, setPartId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [unitCost, setUnitCost] = useState('');

  const load = useCallback(() => {
    Promise.all([partsApi.list(), suppliersApi.list(), jobsApi.list(), stockApi.list()])
      .then(([p, s, j, m]) => {
        setParts(p.parts);
        setVendors(s.suppliers);
        setJobs(j.jobs);
        setMovements(m.movements);
      })
      .catch(() => {});
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const submit = async () => {
    const qty = parseFloat(quantity) || 0;
    if (!partId || qty <= 0) {
      Alert.alert('Error', 'Select a part and enter quantity.');
      return;
    }
    const type = tab === 'purchase' ? 'purchase' : tab === 'issue' ? 'issue_to_job' : 'return';
    const vendor = vendors.find((v) => v.id === referenceId);
    const job = jobs.find((j) => j.id === referenceId);
    try {
      await stockApi.create({
        partId,
        type,
        quantity: qty,
        referenceId: referenceId || undefined,
        referenceLabel: type === 'purchase' ? vendor?.name : type === 'issue_to_job' ? job?.jobNumber : undefined,
        unitCost: type === 'purchase' && unitCost ? parseFloat(unitCost) : undefined,
      });
      setQuantity('');
      setUnitCost('');
      setTab('list');
      load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not record stock movement.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        {(['list', 'purchase', 'issue', 'return'] as const).map((t) => (
          <TouchableOpacity key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'list' ? 'History' : t === 'purchase' ? 'Purchase' : t === 'issue' ? 'Issue' : 'Return'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === 'list' ? (
        <ScrollView style={styles.body} contentContainerStyle={styles.listContent}>
          {movements.length === 0 ? <Text style={styles.empty}>No stock movements yet.</Text> : null}
          {movements.map((m) => (
            <View key={m.id} style={styles.movementRow}>
              <Text style={styles.movementPart}>{m.partName ?? m.partId}</Text>
              <Text style={styles.movementMeta}>
                {m.type.replace(/_/g, ' ')} · {m.quantity > 0 ? '+' : ''}{m.quantity} · {new Date(m.createdAt).toLocaleDateString()}
              </Text>
              {m.referenceLabel ? <Text style={styles.movementRef}>{m.referenceLabel}</Text> : null}
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={styles.formContent}>
          <Text style={styles.label}>Part</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.partChips}>
            {parts.map((p) => (
              <TouchableOpacity key={p.id} style={[styles.chip, partId === p.id && styles.chipActive]} onPress={() => setPartId(p.id)}>
                <Text style={[styles.chipText, partId === p.id && styles.chipTextActive]} numberOfLines={1}>{p.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Text style={styles.label}>Quantity</Text>
          <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="numeric" placeholder="0" placeholderTextColor="#94a3b8" />
          {tab === 'purchase' && (
            <>
              <Text style={styles.label}>Vendor</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.partChips}>
                {vendors.map((v) => (
                  <TouchableOpacity key={v.id} style={[styles.chip, referenceId === v.id && styles.chipActive]} onPress={() => setReferenceId(v.id)}>
                    <Text style={[styles.chipText, referenceId === v.id && styles.chipTextActive]} numberOfLines={1}>{v.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={styles.label}>Unit cost (₹) optional</Text>
              <TextInput style={styles.input} value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#94a3b8" />
            </>
          )}
          {tab === 'issue' && (
            <>
              <Text style={styles.label}>Job</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.partChips}>
                {jobs.map((j) => (
                  <TouchableOpacity key={j.id} style={[styles.chip, referenceId === j.id && styles.chipActive]} onPress={() => setReferenceId(j.id)}>
                    <Text style={[styles.chipText, referenceId === j.id && styles.chipTextActive]}>{j.jobNumber}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}
          <TouchableOpacity style={styles.submitBtn} onPress={submit}>
            <Text style={styles.submitBtnText}>
              {tab === 'purchase' ? 'Record purchase' : tab === 'issue' ? 'Issue to job' : 'Record return'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  tabs: { flexDirection: 'row', padding: 12, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  tabActive: { backgroundColor: '#3b82f6' },
  tabText: { fontSize: 14, color: '#64748b', fontWeight: '500' },
  tabTextActive: { color: '#fff' },
  body: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 24 },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 24 },
  movementRow: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8 },
  movementPart: { fontSize: 15, fontWeight: '600', color: '#1e293b' },
  movementMeta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  movementRef: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  formContent: { padding: 16, paddingBottom: 24 },
  label: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#1e293b', marginBottom: 16 },
  partChips: { marginBottom: 16, maxHeight: 44 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e2e8f0', marginRight: 8 },
  chipActive: { backgroundColor: '#3b82f6' },
  chipText: { fontSize: 14, color: '#64748b', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  submitBtn: { backgroundColor: '#3b82f6', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  submitBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
});
