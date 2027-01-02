import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { estimates, type PublicEstimateDto } from '../api/client';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicEstimate'>;

export default function PublicEstimateScreen({ route }: Props) {
  const { estimateId } = route.params;
  const [data, setData] = useState<PublicEstimateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    estimates.getPublic(estimateId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load estimate'))
      .finally(() => setLoading(false));
  }, [estimateId]);

  const approve = async () => {
    if (!data || data.status === 'approved') return;
    setApproving(true);
    try {
      const result = await estimates.approvePublic(estimateId);
      setData((current) => current ? { ...current, status: result.status, approvedAt: result.approvedAt } : current);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to approve estimate');
    } finally {
      setApproving(false);
    }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  if (error) return <View style={styles.center}><Text style={styles.error}>⚠ {error}</Text></View>;
  if (!data) return null;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Estimate Approval</Text>
        <View style={styles.info}>
          <Text><Text style={styles.label}>Estimate:</Text> {data.estimateNumber}</Text>
          <Text><Text style={styles.label}>Customer:</Text> {data.customer.name}</Text>
          <Text><Text style={styles.label}>Vehicle:</Text> {data.vehicle.registrationNo} · {data.vehicle.make} {data.vehicle.model}</Text>
          <Text><Text style={styles.label}>Total:</Text> ₹{data.totalAmount.toLocaleString('en-IN')}</Text>
        </View>
        {data.lines.map((line, index) => (
          <View key={`${line.description}-${index}`} style={styles.line}>
            <Text style={styles.lineName}>{line.description}</Text>
            <Text style={styles.lineAmount}>₹{line.amount.toLocaleString('en-IN')}</Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>₹{data.totalAmount.toLocaleString('en-IN')}</Text>
        </View>
        <TouchableOpacity
          style={[styles.approve, data.status === 'approved' && styles.approved]}
          onPress={() => void approve()}
          disabled={data.status === 'approved' || approving}
        >
          <Text style={styles.approveText}>{data.status === 'approved' ? 'Approved ✓' : approving ? 'Approving…' : 'Approve Estimate'}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f6f8fb' },
  content: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: '#b91c1c' },
  card: { width: '100%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 20 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  info: { gap: 8, marginTop: 16, marginBottom: 16 },
  label: { fontWeight: '700' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderColor: '#e2e8f0' },
  lineName: { flex: 1, color: '#0f172a' },
  lineAmount: { fontWeight: '700' },
  totalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16 },
  totalLabel: { fontWeight: '800' },
  totalValue: { fontSize: 18, fontWeight: '900' },
  approve: { alignSelf: 'flex-end', marginTop: 18, backgroundColor: '#2563eb', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  approved: { backgroundColor: '#16a34a' },
  approveText: { color: '#fff', fontWeight: '700' },
});
