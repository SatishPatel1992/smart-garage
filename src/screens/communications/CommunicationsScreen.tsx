import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Modal, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { estimates as estimatesApi, jobs as jobsApi, publicEstimateUrl } from '../../api/client';
import type { EstimateDto, JobCardDto } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

type TemplateId = 'job_received' | 'work_started' | 'estimate_ready' | 'job_delivered' | 'payment_reminder';
type JobWithEstimate = JobCardDto & { estimate?: EstimateDto | null };

function fmtINR(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function fmtDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function normalizeIndianPhone(raw: string) {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) return digits;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

const TEMPLATES: Record<TemplateId, { label: string; build: (c: {
  customerName: string; jobNumber: string; vehicleLabel: string; estimateAmount?: number; estimateNumber?: string; estimateLink?: string; estimateValidUntil?: string;
}) => string }> = {
  job_received: {
    label: 'Job received',
    build: (c) => `Hi ${c.customerName},\n\nWe've received your ${c.vehicleLabel} at AutoCare.\n\nJob No: ${c.jobNumber}\n\nOur team will inspect your vehicle and share an estimate shortly.`,
  },
  work_started: {
    label: 'Work started',
    build: (c) => `Hi ${c.customerName},\n\nWork has started on your ${c.vehicleLabel}.\n\nJob No: ${c.jobNumber}\nStatus: In Progress`,
  },
  estimate_ready: {
    label: 'Estimate ready',
    build: (c) => `Hi ${c.customerName},\n\nYour service estimate is ready for ${c.vehicleLabel}.\n\nEstimate No: ${c.estimateNumber ?? '—'}\nTotal Amount: ${c.estimateAmount != null ? fmtINR(c.estimateAmount) : '—'}\nValid Until: ${c.estimateValidUntil ?? '—'}\n\nView & Approve: ${c.estimateLink ?? '—'}`,
  },
  job_delivered: {
    label: 'Ready for delivery',
    build: (c) => `Hi ${c.customerName},\n\nYour ${c.vehicleLabel} is ready for pickup.\n\nJob No: ${c.jobNumber}`,
  },
  payment_reminder: {
    label: 'Payment reminder',
    build: (c) => `Hi ${c.customerName},\n\nThis is a reminder regarding the pending payment for your ${c.vehicleLabel} service.\n\nJob No: ${c.jobNumber}`,
  },
};

export default function CommunicationsScreen() {
  const { selectedBranchId } = useBranch();
  const [jobs, setJobs] = useState<JobWithEstimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeJob, setActiveJob] = useState<JobWithEstimate | null>(null);
  const [selected, setSelected] = useState<TemplateId>('job_received');
  const [customMsg, setCustomMsg] = useState('');
  const [useCustom, setUseCustom] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { jobs: allJobs } = await jobsApi.list();
      const withEstimates: JobWithEstimate[] = await Promise.all(
        allJobs.map(async (j) => {
          try {
            const est = await estimatesApi.getByJobId(j.id);
            return { ...j, estimate: est };
          } catch {
            return { ...j, estimate: null };
          }
        }),
      );
      setJobs(withEstimates);
    } catch {
      setError('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useFocusEffect(useCallback(() => { void fetchData(); }, [fetchData]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((j) =>
      j.customer.name.toLowerCase().includes(q) ||
      j.jobNumber.toLowerCase().includes(q) ||
      j.vehicle.registrationNo.toLowerCase().includes(q),
    );
  }, [jobs, search]);

  const openJob = (job: JobWithEstimate) => {
    setActiveJob(job);
    setUseCustom(false);
    if (job.stage === 'delivered') setSelected('job_delivered');
    else if (job.stage === 'work_in_progress') setSelected('work_started');
    else setSelected('job_received');
  };

  const message = (() => {
    if (!activeJob) return '';
    if (useCustom) return customMsg;
    return TEMPLATES[selected].build({
      customerName: activeJob.customer.name,
      jobNumber: activeJob.jobNumber,
      vehicleLabel: `${activeJob.vehicle.make} ${activeJob.vehicle.model} (${activeJob.vehicle.registrationNo})`,
      estimateAmount: activeJob.estimate?.totalAmount,
      estimateNumber: activeJob.estimate?.estimateNumber,
      estimateLink: activeJob.estimate ? publicEstimateUrl(activeJob.estimate.id) : undefined,
      estimateValidUntil: activeJob.estimate?.validUntil ? fmtDate(activeJob.estimate.validUntil) : undefined,
    });
  })();

  const sendWhatsApp = () => {
    if (!activeJob) return;
    const phone = normalizeIndianPhone(activeJob.customer.phone);
    Linking.openURL(`whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`).catch(() =>
      Alert.alert('Error', 'Could not open WhatsApp.'),
    );
  };

  return (
    <View style={styles.container}>
      <TextInput style={styles.search} value={search} onChangeText={setSearch} placeholder="Search customer, job, or vehicle" placeholderTextColor="#94a3b8" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color="#3b82f6" /> : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No jobs</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => openJob(item)}>
              <Text style={styles.jobNumber}>{item.jobNumber}</Text>
              <Text style={styles.meta}>{item.customer.name} · {item.customer.phone}</Text>
              <Text style={styles.meta}>{item.vehicle.registrationNo} · {item.stage.replace('_', ' ')}</Text>
            </TouchableOpacity>
          )}
        />
      )}
      <Modal visible={!!activeJob} animationType="slide" onRequestClose={() => setActiveJob(null)}>
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>Send message</Text>
          {activeJob ? <Text style={styles.meta}>{activeJob.customer.name} · {activeJob.customer.phone}</Text> : null}
          <View style={styles.templates}>
            {(Object.entries(TEMPLATES) as [TemplateId, typeof TEMPLATES[TemplateId]][]).map(([id, tpl]) => (
              <TouchableOpacity key={id} style={[styles.chip, selected === id && !useCustom && styles.chipOn]} onPress={() => { setSelected(id); setUseCustom(false); }}>
                <Text style={[styles.chipText, selected === id && !useCustom && styles.chipTextOn]}>{tpl.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity onPress={() => { if (!useCustom) setCustomMsg(message); setUseCustom((v) => !v); }}>
            <Text style={styles.link}>{useCustom ? 'Use template' : 'Edit message'}</Text>
          </TouchableOpacity>
          {useCustom ? (
            <TextInput style={styles.editor} value={customMsg} onChangeText={setCustomMsg} multiline />
          ) : (
            <Text style={styles.preview}>{message}</Text>
          )}
          <TouchableOpacity style={styles.primaryBtn} onPress={sendWhatsApp}><Text style={styles.primaryBtnText}>WhatsApp</Text></TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => Share.share({ message })}><Text style={styles.secondaryBtnText}>Share / copy</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setActiveJob(null)}><Text style={styles.link}>Close</Text></TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9', padding: 16 },
  search: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, color: '#1e293b' },
  error: { color: '#dc2626', marginBottom: 8 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8 },
  jobNumber: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  modal: { flex: 1, backgroundColor: '#fff', padding: 16, paddingTop: 48 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b', marginBottom: 6 },
  templates: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  chip: { backgroundColor: '#f1f5f9', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  chipOn: { backgroundColor: '#ccfbf1' },
  chipText: { color: '#334155', fontSize: 13 },
  chipTextOn: { color: '#0f766e', fontWeight: '700' },
  link: { color: '#0d9488', fontWeight: '600', marginVertical: 8 },
  preview: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 12, color: '#1e293b', minHeight: 140 },
  editor: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 12, color: '#1e293b', minHeight: 140, textAlignVertical: 'top' },
  primaryBtn: { backgroundColor: '#16a34a', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  secondaryBtn: { backgroundColor: '#e2e8f0', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  secondaryBtnText: { color: '#334155', fontWeight: '700' },
});
