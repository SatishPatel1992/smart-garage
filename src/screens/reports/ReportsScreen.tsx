import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { jobs as jobsApi, invoices as invoicesApi, estimates as estimatesApi } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

export default function ReportsScreen() {
  const { selectedBranchId } = useBranch();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    jobs: 0,
    inProgress: 0,
    delivered: 0,
    estimates: 0,
    awaiting: 0,
    invoiced: 0,
    collected: 0,
    parts: 0,
    labour: 0,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      Promise.all([jobsApi.list(), invoicesApi.list(), estimatesApi.list()])
        .then(([jobs, invoices, estimates]) => {
          if (cancelled) return;
          const list = invoices.invoices;
          setStats({
            jobs: jobs.jobs.length,
            inProgress: jobs.jobs.filter((j) => j.stage === 'work_in_progress').length,
            delivered: jobs.jobs.filter((j) => j.stage === 'delivered').length,
            estimates: estimates.estimates.length,
            awaiting: estimates.estimates.filter((e) => e.status === 'sent').length,
            invoiced: list.reduce((sum, inv) => sum + inv.totalAmount, 0),
            collected: list.reduce((sum, inv) => sum + inv.paidAmount, 0),
            parts: list.reduce((sum, inv) => sum + inv.partsAmount, 0),
            labour: list.reduce((sum, inv) => sum + inv.labourAmount, 0),
          });
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    }, [selectedBranchId])
  );

  if (loading) return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;

  const money = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  const cards = [
    ['Jobs', String(stats.jobs)],
    ['In progress', String(stats.inProgress)],
    ['Delivered', String(stats.delivered)],
    ['Estimates', String(stats.estimates)],
    ['Awaiting approval', String(stats.awaiting)],
    ['Invoiced', money(stats.invoiced)],
    ['Collected', money(stats.collected)],
    ['Parts revenue', money(stats.parts)],
    ['Labour revenue', money(stats.labour)],
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.subtitle}>Figures come from the same jobs, estimates, and invoices as the website.</Text>
      {cards.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 15, color: '#334155' },
  value: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
});
