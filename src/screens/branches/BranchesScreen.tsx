import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { branches as branchesApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';

export default function BranchesScreen() {
  const { user } = useAuth();
  const { branches, maxBranches, canCreate, refreshBranches, setSelectedBranchId, error: loadError, loading } = useBranch();
  const isAdmin = user?.role === 'admin';
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) {
      setError('Branch name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await branchesApi.create({
        name: name.trim(),
        address: address.trim() || undefined,
        phone: phone.trim() || undefined,
        gstin: gstin.trim() || undefined,
      });
      setName('');
      setAddress('');
      setPhone('');
      setGstin('');
      setShowCreate(false);
      await refreshBranches();
      setSelectedBranchId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create branch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.subtitle}>
        {branches.length} of {maxBranches} workshop{maxBranches === 1 ? '' : 's'} on this plan. Customers stay shared. Jobs, stock, and purchase orders stay with the selected branch.
      </Text>
      {isAdmin ? (
        <TouchableOpacity
          style={[styles.primaryBtn, !canCreate && !showCreate && styles.btnDisabled]}
          onPress={() => setShowCreate((open) => !open)}
          disabled={!canCreate && !showCreate}
        >
          <Text style={styles.primaryBtnText}>{showCreate ? 'Cancel' : 'Create branch'}</Text>
        </TouchableOpacity>
      ) : null}

      {showCreate && isAdmin ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create Branch</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.label}>Branch name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Workshop name" placeholderTextColor="#94a3b8" />
          <Text style={styles.label}>Phone</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Phone number" placeholderTextColor="#94a3b8" keyboardType="phone-pad" />
          <Text style={styles.label}>Address</Text>
          <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Workshop address" placeholderTextColor="#94a3b8" />
          <Text style={styles.label}>GSTIN</Text>
          <TextInput style={styles.input} value={gstin} onChangeText={setGstin} placeholder="Optional" placeholderTextColor="#94a3b8" autoCapitalize="characters" />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleCreate()} disabled={saving}>
            <Text style={styles.primaryBtnText}>{saving ? 'Saving…' : 'Create Branch'}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loadError ? (
        <View style={styles.card}>
          <Text style={styles.error}>{loadError}</Text>
          <TouchableOpacity onPress={() => void refreshBranches()}><Text style={styles.link}>Retry</Text></TouchableOpacity>
        </View>
      ) : null}

      {!loadError && !canCreate && isAdmin && !showCreate ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>This plan allows up to {maxBranches} branch{maxBranches === 1 ? '' : 'es'}. Upgrade to add another workshop.</Text>
        </View>
      ) : null}

      {loading && branches.length === 0 ? <ActivityIndicator color="#3b82f6" /> : null}

      {branches.map((branch) => (
        <TouchableOpacity
          key={branch.id}
          style={styles.card}
          onPress={() => {
            setSelectedBranchId(branch.id);
            Alert.alert('Branch selected', `${branch.name} is now the active workshop.`);
          }}
        >
          <View style={styles.row}>
            <Text style={styles.branchName}>{branch.name}</Text>
            <Text style={styles.badge}>{branch.isDefault ? 'Default' : 'Active'}</Text>
          </View>
          <Text style={styles.meta}>{branch.code}</Text>
          <Text style={styles.meta}>{branch.phone || '—'}</Text>
          <Text style={styles.meta}>{branch.address || '—'}</Text>
          {branch.gstin ? <Text style={styles.meta}>GSTIN {branch.gstin}</Text> : null}
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 12, lineHeight: 20 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1e293b', marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: '#1e293b' },
  primaryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.5 },
  error: { color: '#dc2626', marginBottom: 8 },
  link: { color: '#3b82f6', fontWeight: '600' },
  warning: { backgroundColor: '#fffbeb', borderRadius: 10, padding: 12, marginBottom: 12 },
  warningText: { color: '#92400e', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  branchName: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  badge: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
});
