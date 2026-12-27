import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';

export default function BranchSwitcher() {
  const { user } = useAuth();
  const { branches, selectedBranchId, selectedBranch, setSelectedBranchId, loading } = useBranch();
  const [open, setOpen] = useState(false);
  const branchLocked = user?.role !== 'admin' && !!user?.branchId;
  const label = selectedBranchId === 'all'
    ? 'All branches'
    : selectedBranch?.name ?? (loading ? 'Loading branch…' : 'Select branch');

  if (branches.length === 0 && !loading) return null;

  return (
    <>
      <TouchableOpacity
        style={[styles.trigger, branchLocked && styles.triggerLocked]}
        onPress={() => { if (!branchLocked) setOpen(true); }}
        activeOpacity={0.8}
        disabled={branchLocked}
      >
        <Ionicons name="business-outline" size={16} color="#1e293b" />
        <Text style={styles.triggerText} numberOfLines={1}>{label}</Text>
        {!branchLocked ? <Ionicons name="chevron-down" size={16} color="#64748b" /> : null}
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Workshop</Text>
            {user?.role === 'admin' && branches.length > 1 ? (
              <TouchableOpacity
                style={[styles.option, selectedBranchId === 'all' && styles.optionOn]}
                onPress={() => { setSelectedBranchId('all'); setOpen(false); }}
              >
                <Text style={[styles.optionText, selectedBranchId === 'all' && styles.optionTextOn]}>All branches</Text>
              </TouchableOpacity>
            ) : null}
            {branches.map((branch) => (
              <TouchableOpacity
                key={branch.id}
                style={[styles.option, selectedBranchId === branch.id && styles.optionOn]}
                onPress={() => { setSelectedBranchId(branch.id); setOpen(false); }}
              >
                <Text style={[styles.optionText, selectedBranchId === branch.id && styles.optionTextOn]}>{branch.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 220,
  },
  triggerLocked: { opacity: 0.8 },
  triggerText: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: '#1e293b' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 28 },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: '#1e293b', marginBottom: 10 },
  option: { paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10 },
  optionOn: { backgroundColor: '#eff6ff' },
  optionText: { fontSize: 15, color: '#334155' },
  optionTextOn: { color: '#1d4ed8', fontWeight: '700' },
});
