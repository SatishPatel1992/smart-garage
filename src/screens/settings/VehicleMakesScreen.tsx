import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { vehicleMakes as api } from '../../api/client';
import type { VehicleMakeDto } from '../../api/client';

type ModalState =
  | { type: 'addMake' }
  | { type: 'editMake'; make: VehicleMakeDto }
  | { type: 'deleteMake'; make: VehicleMakeDto }
  | { type: 'addModel'; make: VehicleMakeDto }
  | { type: 'editModel'; make: VehicleMakeDto; modelId: string; modelName: string }
  | { type: 'deleteModel'; make: VehicleMakeDto; modelId: string; modelName: string }
  | null;

export default function VehicleMakesScreen() {
  const [makes, setMakes] = useState<VehicleMakeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedMake, setExpandedMake] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [inputVal, setInputVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api.list()
      .then((res) => setMakes(res.makes))
      .catch(() => setError('Failed to load vehicle makes.'))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openModal = (next: ModalState, prefill = '') => {
    setModal(next);
    setInputVal(prefill);
    setModalError('');
  };

  const closeModal = () => { setModal(null); setInputVal(''); setModalError(''); };

  const handleSave = async () => {
    const name = inputVal.trim();
    if (!name) { setModalError('Name is required.'); return; }
    setSaving(true);
    setModalError('');
    try {
      if (modal?.type === 'addMake') {
        const created = await api.create({ name });
        setMakes((prev) => [...prev, created]);
      } else if (modal?.type === 'editMake') {
        const updated = await api.update(modal.make.id, { name });
        setMakes((prev) => prev.map((m) => (m.id === updated.id ? { ...m, name: updated.name } : m)));
      } else if (modal?.type === 'addModel') {
        const newModel = await api.createModel(modal.make.id, { name });
        setMakes((prev) => prev.map((m) => (m.id === modal.make.id ? { ...m, models: [...m.models, newModel] } : m)));
        setExpandedMake(modal.make.id);
      } else if (modal?.type === 'editModel') {
        const updated = await api.updateModel(modal.make.id, modal.modelId, { name });
        setMakes((prev) => prev.map((m) => (
          m.id === modal.make.id
            ? { ...m, models: m.models.map((mo) => (mo.id === updated.id ? updated : mo)) }
            : m
        )));
      }
      closeModal();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setModalError('');
    try {
      if (modal?.type === 'deleteMake') {
        await api.delete(modal.make.id);
        setMakes((prev) => prev.filter((m) => m.id !== modal.make.id));
        if (expandedMake === modal.make.id) setExpandedMake(null);
      } else if (modal?.type === 'deleteModel') {
        await api.deleteModel(modal.make.id, modal.modelId);
        setMakes((prev) => prev.map((m) => (
          m.id === modal.make.id
            ? { ...m, models: m.models.filter((mo) => mo.id !== modal.modelId) }
            : m
        )));
      }
      closeModal();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to delete.');
    } finally {
      setSaving(false);
    }
  };

  const isNameModal = modal?.type === 'addMake' || modal?.type === 'editMake' || modal?.type === 'addModel' || modal?.type === 'editModel';
  const isDeleteModal = modal?.type === 'deleteMake' || modal?.type === 'deleteModel';

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Master list of brands and models available when adding vehicles</Text>
      <TouchableOpacity style={styles.primaryBtn} onPress={() => openModal({ type: 'addMake' })}>
        <Text style={styles.primaryBtnText}>Add make</Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color="#3b82f6" /> : (
        <ScrollView>
          {makes.length === 0 ? <Text style={styles.empty}>No vehicle makes yet</Text> : makes.map((make) => (
            <View key={make.id} style={styles.card}>
              <TouchableOpacity style={styles.makeRow} onPress={() => setExpandedMake((id) => (id === make.id ? null : make.id))}>
                <Text style={styles.makeName}>{make.name}</Text>
                <Text style={styles.meta}>{make.models.length} model{make.models.length === 1 ? '' : 's'}</Text>
              </TouchableOpacity>
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => openModal({ type: 'addModel', make })}><Text style={styles.link}>Add model</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => openModal({ type: 'editMake', make }, make.name)}><Text style={styles.link}>Edit</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => openModal({ type: 'deleteMake', make })}><Text style={styles.danger}>Delete</Text></TouchableOpacity>
              </View>
              {expandedMake === make.id ? make.models.map((model) => (
                <View key={model.id} style={styles.modelRow}>
                  <Text style={styles.modelName}>{model.name}</Text>
                  <TouchableOpacity onPress={() => openModal({ type: 'editModel', make, modelId: model.id, modelName: model.name }, model.name)}>
                    <Text style={styles.link}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => openModal({ type: 'deleteModel', make, modelId: model.id, modelName: model.name })}>
                    <Text style={styles.danger}>Delete</Text>
                  </TouchableOpacity>
                </View>
              )) : null}
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={!!modal} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>
              {modal?.type === 'addMake' ? 'Add Vehicle Make'
                : modal?.type === 'editMake' ? `Edit Make — ${modal.make.name}`
                : modal?.type === 'deleteMake' ? 'Delete Make'
                : modal?.type === 'addModel' ? `Add Model to ${modal.make.name}`
                : modal?.type === 'editModel' ? `Edit Model — ${modal.modelName}`
                : modal?.type === 'deleteModel' ? 'Delete Model' : ''}
            </Text>
            {modalError ? <Text style={styles.error}>{modalError}</Text> : null}
            {isNameModal ? (
              <TextInput style={styles.input} value={inputVal} onChangeText={setInputVal} placeholder="Name" placeholderTextColor="#94a3b8" />
            ) : null}
            {isDeleteModal ? (
              <Text style={styles.subtitle}>
                {modal?.type === 'deleteMake'
                  ? `Delete "${modal.make.name}" and all its ${modal.make.models?.length ?? 0} model(s)? This cannot be undone.`
                  : modal?.type === 'deleteModel'
                    ? `Delete model "${modal.modelName}"? This cannot be undone.`
                    : ''}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={closeModal} disabled={saving}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={isDeleteModal ? styles.dangerBtn : styles.primaryBtn}
                onPress={() => void (isDeleteModal ? handleDelete() : handleSave())}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? 'Saving…' : isDeleteModal ? 'Delete' : 'Save'}</Text>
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
  primaryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12, flex: 1 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  error: { color: '#dc2626', marginBottom: 8 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10 },
  makeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  makeName: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 10, alignItems: 'center' },
  link: { color: '#3b82f6', fontWeight: '600' },
  danger: { color: '#dc2626', fontWeight: '600' },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  modelName: { flex: 1, color: '#334155' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)', justifyContent: 'center', padding: 24 },
  modal: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1e293b', marginBottom: 10 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: '#1e293b', marginBottom: 12 },
  secondaryBtn: { flex: 1, backgroundColor: '#e2e8f0', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { color: '#334155', fontWeight: '700' },
  dangerBtn: { flex: 1, backgroundColor: '#dc2626', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
});
