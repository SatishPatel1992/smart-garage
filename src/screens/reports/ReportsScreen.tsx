import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { jobs as jobsApi, invoices as invoicesApi, estimates as estimatesApi, reports as reportsApi } from '../../api/client';
import type { GstReportDto } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

function ymd(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthRange(offset: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = offset === 0 ? now : new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { from: ymd(start), to: ymd(end) };
}

function financialYearRange() {
  const now = new Date();
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: ymd(new Date(year, 3, 1)), to: ymd(now) };
}

const money = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ReportsScreen() {
  const { selectedBranchId } = useBranch();
  const [loading, setLoading] = useState(true);
  const [rangeKey, setRangeKey] = useState<'thisMonth' | 'lastMonth' | 'financialYear'>('thisMonth');
  const [gstReport, setGstReport] = useState<GstReportDto | null>(null);
  const [gstError, setGstError] = useState<string | null>(null);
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

  const range = rangeKey === 'lastMonth' ? monthRange(-1) : rangeKey === 'financialYear' ? financialYearRange() : monthRange(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      setGstError(null);
      Promise.all([jobsApi.list(), invoicesApi.list(), estimatesApi.list(), reportsApi.gst(range.from, range.to)])
        .then(([jobs, invoices, estimates, report]) => {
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
          setGstReport(report);
        })
        .catch((err) => {
          if (!cancelled) {
            setGstReport(null);
            setGstError(err instanceof Error ? err.message : 'Could not load the GST report.');
          }
        })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    }, [selectedBranchId, range.from, range.to])
  );

  if (loading) return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;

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

      <Text style={styles.sectionTitle}>GST report</Text>
      <View style={styles.chips}>
        {([
          ['thisMonth', 'This month'],
          ['lastMonth', 'Last month'],
          ['financialYear', 'This financial year'],
        ] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.chip, rangeKey === key && styles.chipOn]}
            onPress={() => setRangeKey(key)}
          >
            <Text style={[styles.chipText, rangeKey === key && styles.chipTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.rangeText}>{range.from} to {range.to}</Text>
      {gstError ? <Text style={styles.error}>{gstError}</Text> : null}
      {gstReport ? (
        <>
          {[
            ['GSTIN', gstReport.gstin || '—'],
            ['Invoices', String(gstReport.summary.invoiceCount)],
            ['Discount', money(gstReport.summary.discountAmount)],
            ['Taxable value', money(gstReport.summary.taxableValue)],
            ['CGST', money(gstReport.summary.cgst)],
            ['SGST', money(gstReport.summary.sgst)],
            ['Total GST', money(gstReport.summary.taxAmount)],
            ['Invoice total', money(gstReport.summary.invoiceTotal)],
            ['Net taxable after credit notes', money(gstReport.summary.netTaxable)],
            ['Net GST after credit notes', money(gstReport.summary.netTax)],
            ['B2B taxable', money(gstReport.summary.b2bTaxable)],
            ['B2B GST', money(gstReport.summary.b2bTax)],
            ['B2C taxable', money(gstReport.summary.b2cTaxable)],
            ['B2C GST', money(gstReport.summary.b2cTax)],
          ].map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.value}>{value}</Text>
            </View>
          ))}

          <Text style={styles.sectionTitle}>HSN / SAC</Text>
          {gstReport.hsn.length === 0 ? (
            <Text style={styles.empty}>No HSN or SAC lines in this period.</Text>
          ) : gstReport.hsn.map((row) => (
            <View key={`${row.hsnSac}-${row.taxPct}`} style={styles.card}>
              <Text style={styles.cardTitle}>{row.hsnSac} · {row.description}</Text>
              <Text style={styles.meta}>Qty {row.quantity} · {row.taxPct}%</Text>
              <Text style={styles.meta}>Taxable {money(row.taxableValue)} · CGST {money(row.cgst)} · SGST {money(row.sgst)}</Text>
            </View>
          ))}

          <Text style={styles.sectionTitle}>Invoice register</Text>
          {gstReport.invoices.length === 0 ? (
            <Text style={styles.empty}>No invoices in this period.</Text>
          ) : gstReport.invoices.map((inv) => (
            <View key={inv.id} style={styles.card}>
              <Text style={styles.cardTitle}>{inv.invoiceNumber}</Text>
              <Text style={styles.meta}>{inv.billToName} · {inv.supplyType}{inv.gstin ? ` · ${inv.gstin}` : ''}</Text>
              <Text style={styles.meta}>Taxable {money(inv.taxableValue)} · CGST {money(inv.cgst)} · SGST {money(inv.sgst)}</Text>
              <Text style={styles.meta}>Total {money(inv.totalAmount)}</Text>
            </View>
          ))}

          {gstReport.creditNotes.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Credit notes</Text>
              {gstReport.creditNotes.map((note) => (
                <View key={note.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{note.creditNoteNumber}</Text>
                  <Text style={styles.meta}>{note.invoiceNumber} · {money(note.amount)}</Text>
                  <Text style={styles.meta}>Taxable {money(note.taxableValue)} · GST {money(note.taxAmount)}</Text>
                </View>
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 15, color: '#334155', flex: 1 },
  value: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b', marginTop: 16, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  chipOn: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  chipText: { color: '#334155', fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  rangeText: { fontSize: 13, color: '#64748b', marginBottom: 10 },
  error: { color: '#dc2626', marginBottom: 10 },
  empty: { color: '#64748b', marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b', marginBottom: 4 },
  meta: { fontSize: 13, color: '#475569', marginTop: 2 },
});
