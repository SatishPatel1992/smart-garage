import React, { useCallback, useState } from 'react';
import { Alert, ActivityIndicator, FlatList, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { suppliers as suppliersApi, parts as partsApi } from '../../api/client';
import type { SupplierDto, PartDto } from '../../api/client';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'Vendors'>;
type Props = { navigation: Nav };

export default function VendorsScreen({ navigation }: Props) {
  const [vendors, setVendors] = useState<SupplierDto[]>([]);
  const [parts, setParts] = useState<PartDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p] = await Promise.all([suppliersApi.list(), partsApi.list()]);
      setVendors(s.suppliers);
      setParts(p.parts);
    } catch {
      setVendors([]);
      setParts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      Promise.all([suppliersApi.list(), partsApi.list()])
        .then(([s, p]) => {
          if (cancelled) return;
          setVendors(s.suppliers);
          setParts(p.parts);
        })
        .catch(() => { if (!cancelled) { setVendors([]); setParts([]); } })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    }, [])
  );

  const resetForm = () => {
    setName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setGstin('');
    setAddress('');
  };

  const createSupplier = async () => {
    if (!name.trim()) {
      Alert.alert('Supplier', 'Supplier name is required.');
      return;
    }
    setSaving(true);
    try {
      await suppliersApi.create({
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        gstin: gstin.trim() || undefined,
        address: address.trim() || undefined,
      });
      setShowAdd(false);
      resetForm();
      await load();
      Alert.alert('Success', 'Supplier added.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to add supplier.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerAction}>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            resetForm();
            setShowAdd(true);
          }}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Add supplier</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={vendors}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.empty}>No suppliers yet. Add your first supplier using the button above.</Text>}
        renderItem={({ item }) => {
          const count = parts.filter((p) => p.vendorId === item.id).length;
          return (
            <TouchableOpacity style={styles.row} onPress={() => navigation.navigate('VendorDetail', { vendorId: item.id })} activeOpacity={0.7}>
              <View style={styles.iconWrap}><Ionicons name="business" size={22} color="#3b82f6" /></View>
              <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>
                {item.contactPerson ? <Text style={styles.meta}>{item.contactPerson}</Text> : null}
                {item.phone ? <Text style={styles.meta}>{item.phone}</Text> : null}
                <Text style={styles.partsCount}>{count} parts linked</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </TouchableOpacity>
          );
        }}
      />
      <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <ScrollView contentContainerStyle={styles.modalPage}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Add Supplier</Text>
              <Text style={styles.modalSubtitle}>Vendor / parts supplier details</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setShowAdd(false)}>
              <Text style={styles.closeBtnText}>×</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Supplier Name *</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Bosch Auto Parts" />

          <View style={styles.formRow}>
            <View style={styles.formField}>
              <Text style={styles.label}>Contact Person</Text>
              <TextInput style={styles.input} value={contactPerson} onChangeText={setContactPerson} placeholder="e.g. Ramesh Kumar" />
            </View>
            <View style={styles.formField}>
              <Text style={styles.label}>Phone</Text>
              <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="9876543210" keyboardType="phone-pad" />
            </View>
          </View>

          <View style={styles.formRow}>
            <View style={styles.formField}>
              <Text style={styles.label}>Email</Text>
              <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="supplier@email.com" keyboardType="email-address" autoCapitalize="none" />
            </View>
            <View style={styles.formField}>
              <Text style={styles.label}>GSTIN</Text>
              <TextInput style={styles.input} value={gstin} onChangeText={setGstin} placeholder="27XXXXX..." autoCapitalize="characters" />
            </View>
          </View>

          <Text style={styles.label}>Address</Text>
          <TextInput
            style={[styles.input, styles.addressInput]}
            value={address}
            onChangeText={setAddress}
            placeholder="Full address"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />

          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)} disabled={saving}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={() => void createSupplier()} disabled={saving}>
              <Text style={styles.saveBtnText}>{saving ? 'Saving…' : 'Add Supplier'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  headerAction: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 12 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#2563eb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  listContent: { padding: 16, paddingBottom: 24 },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 24 },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10,
  },
  iconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: '#1e293b' },
  meta: { fontSize: 14, color: '#64748b', marginTop: 2 },
  partsCount: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
  modalPage: { flexGrow: 1, padding: 20, paddingTop: 36, backgroundColor: '#fff' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#1e293b' },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginTop: 2 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  closeBtnText: { fontSize: 24, lineHeight: 26, color: '#64748b' },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 10, marginBottom: 6 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#1e293b' },
  formRow: { flexDirection: 'row', gap: 10 },
  formField: { flex: 1, minWidth: 0 },
  addressInput: { minHeight: 82 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20, paddingBottom: 12 },
  cancelBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  cancelBtnText: { color: '#475569', fontWeight: '700' },
  saveBtn: { backgroundColor: '#2563eb', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700' },
});
