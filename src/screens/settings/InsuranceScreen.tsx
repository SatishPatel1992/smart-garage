import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { insurance as insuranceApi } from '../../api/client';
import type { InsuranceCompanyDto } from '../../api/client';

export default function InsuranceScreen() {
  const [companies, setCompanies] = useState<InsuranceCompanyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    insuranceApi.list()
      .then((res) => setCompanies(res.companies))
      .catch(() => setError('Failed to load insurance companies.'))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const resetForm = () => {
    setName('');
    setEditingId(null);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Insurance company name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        const updated = await insuranceApi.update(editingId, { name: trimmed });
        setCompanies((prev) => prev.map((row) => (row.id === updated.id ? updated : row)).sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        const created = await insuranceApi.create({ name: trimmed });
        setCompanies((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save insurance company.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (company: InsuranceCompanyDto) => {
    Alert.alert('Delete insurance company', `Delete ${company.name}? Jobs already using it will keep the previous selection empty.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await insuranceApi.delete(company.id);
            setCompanies((prev) => prev.filter((row) => row.id !== company.id));
            if (editingId === company.id) resetForm();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not delete insurance company.');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Master list for this garage. These names appear when you mark a job as an insurance job.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editingId ? 'Edit insurance company' : 'Add insurance company'}</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. ICICI Lombard" placeholderTextColor="#94a3b8" />
        <View style={styles.actions}>
          {editingId ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={resetForm} disabled={saving}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleSave()} disabled={saving}>
            <Text style={styles.primaryBtnText}>{saving ? 'Saving…' : editingId ? 'Save' : 'Add'}</Text>
          </TouchableOpacity>
        </View>
      </View>
      {loading ? <ActivityIndicator color="#3b82f6" /> : (
        <FlatList
          data={companies}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No insurance companies</Text>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>
              <TouchableOpacity onPress={() => { setEditingId(item.id); setName(item.name); }}>
                <Text style={styles.link}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDelete(item)}>
                <Text style={styles.danger}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9', padding: 16 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  error: { color: '#dc2626', marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1e293b', marginBottom: 10 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: '#1e293b' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  primaryBtn: { flex: 1, backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  secondaryBtn: { flex: 1, backgroundColor: '#e2e8f0', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { color: '#334155', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8, gap: 12 },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: '#1e293b' },
  link: { color: '#3b82f6', fontWeight: '600' },
  danger: { color: '#dc2626', fontWeight: '600' },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
});
