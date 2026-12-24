import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { parts as partsApi, stockMovements as stockApi } from '../../api/client';

export default function InventoryReportsScreen() {
  const [loading, setLoading] = useState(true);
  const [totalValue, setTotalValue] = useState(0);
  const [summary, setSummary] = useState({ in: 0, out: 0, returns: 0 });
  const [fastMoving, setFastMoving] = useState<Array<{ partId: string; partName: string; code: string; quantityMoved: number }>>([]);
  const [slowMoving, setSlowMoving] = useState<Array<{ partId: string; partName: string; code: string }>>([]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      Promise.all([partsApi.list(), stockApi.list()])
        .then(([p, m]) => {
          if (cancelled) return;
          const value = p.parts.reduce((sum, part) => sum + part.quantity * (part.costPrice ?? part.price), 0);
          const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
          const issued = new Map<string, number>();
          let purchased = 0;
          let issuedQty = 0;
          let returns = 0;
          for (const move of m.movements) {
            if (move.type === 'purchase') purchased += move.quantity;
            if (move.type === 'return') returns += move.quantity;
            if (move.type === 'issue_to_job') {
              issuedQty += Math.abs(move.quantity);
              if (new Date(move.createdAt).getTime() >= since) {
                issued.set(move.partId, (issued.get(move.partId) ?? 0) + Math.abs(move.quantity));
              }
            }
          }
          const fast = p.parts
            .map((part) => ({ partId: part.id, partName: part.name, code: part.code, quantityMoved: issued.get(part.id) ?? 0 }))
            .filter((row) => row.quantityMoved > 0)
            .sort((a, b) => b.quantityMoved - a.quantityMoved)
            .slice(0, 5);
          const slow = p.parts
            .filter((part) => !issued.has(part.id))
            .slice(0, 5)
            .map((part) => ({ partId: part.id, partName: part.name, code: part.code }));
          setTotalValue(value);
          setSummary({ in: purchased, out: issuedQty, returns });
          setFastMoving(fast);
          setSlowMoving(slow);
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    }, [])
  );

  if (loading) return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <Ionicons name="wallet" size={28} color="#3b82f6" />
          <View style={styles.cardBody}>
            <Text style={styles.cardLabel}>Total stock value (at cost)</Text>
            <Text style={styles.cardValue}>₹{Math.round(totalValue).toLocaleString('en-IN')}</Text>
          </View>
        </View>
      </View>
      <Text style={styles.sectionTitle}>Movement summary</Text>
      <View style={styles.summaryRow}>
        <View style={styles.summaryBox}><Text style={styles.summaryValue}>{summary.in}</Text><Text style={styles.summaryLabel}>Purchased (in)</Text></View>
        <View style={styles.summaryBox}><Text style={styles.summaryValue}>{summary.out}</Text><Text style={styles.summaryLabel}>Issued (out)</Text></View>
        <View style={styles.summaryBox}><Text style={styles.summaryValue}>{summary.returns}</Text><Text style={styles.summaryLabel}>Returns</Text></View>
      </View>
      <Text style={styles.sectionTitle}>Fast-moving (last 30 days)</Text>
      <View style={styles.listCard}>
        {fastMoving.map((f) => (
          <View key={f.partId} style={styles.reportRow}>
            <Text style={styles.reportName}>{f.partName}</Text>
            <Text style={styles.reportMeta}>{f.code} · Qty moved: {f.quantityMoved}</Text>
          </View>
        ))}
        {fastMoving.length === 0 && <Text style={styles.muted}>No issues in last 30 days</Text>}
      </View>
      <Text style={styles.sectionTitle}>Slow-moving (no issue in 30 days)</Text>
      <View style={styles.listCard}>
        {slowMoving.map((f) => (
          <View key={f.partId} style={styles.reportRow}>
            <Text style={styles.reportName}>{f.partName}</Text>
            <Text style={styles.reportMeta}>{f.code}</Text>
          </View>
        ))}
        {slowMoving.length === 0 && <Text style={styles.muted}>All parts had some movement</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 20 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { marginLeft: 14 },
  cardLabel: { fontSize: 14, color: '#64748b' },
  cardValue: { fontSize: 22, fontWeight: '700', color: '#1e293b', marginTop: 2 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  summaryBox: { flex: 1, backgroundColor: '#fff', borderRadius: 10, padding: 12, alignItems: 'center' },
  summaryValue: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
  summaryLabel: { fontSize: 11, color: '#64748b', marginTop: 4, textAlign: 'center' },
  listCard: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 16 },
  reportRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  reportName: { fontSize: 15, fontWeight: '600', color: '#1e293b' },
  reportMeta: { fontSize: 13, color: '#64748b' },
  muted: { color: '#64748b', padding: 8 },
});
