import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { parts as partsApi, suppliers as suppliersApi } from '../../api/client';
import type { SupplierDto } from '../../api/client';

type Route = RouteProp<MoreStackParamList, 'PartForm'>;

export default function PartFormScreen() {
  const route = useRoute<Route>();
  const navigation = useNavigation();
  const partId = route.params?.partId;

  const [loading, setLoading] = useState(!!partId);
  const [vendors, setVendors] = useState<SupplierDto[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [minQuantity, setMinQuantity] = useState('0');
  const [unit, setUnit] = useState('piece');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    suppliersApi.list().then((res) => { if (!cancelled) setVendors(res.suppliers); }).catch(() => {});
    if (!partId) return () => { cancelled = true; };
    partsApi.list()
      .then((res) => {
        const existing = res.parts.find((p) => p.id === partId);
        if (cancelled) return;
        if (!existing) {
          Alert.alert('Not found', 'This part is no longer in inventory.');
          navigation.goBack();
          return;
        }
        setCode(existing.code);
        setName(existing.name);
        setQuantity(String(existing.quantity));
        setMinQuantity(String(existing.minQuantity));
        setUnit(existing.unit);
        setPrice(String(existing.price));
        setCostPrice(existing.costPrice != null ? String(existing.costPrice) : '');
        setVendorId(existing.vendorId ?? '');
      })
      .catch((e) => Alert.alert('Error', e instanceof Error ? e.message : 'Failed to load part'))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [partId, navigation]);

  const save = useCallback(async () => {
    const qty = parseFloat(quantity) || 0;
    const minQ = parseFloat(minQuantity) || 0;
    const sellP = parseFloat(price) || 0;
    const costP = costPrice ? parseFloat(costPrice) : undefined;
    if (!code.trim() || !name.trim()) {
      Alert.alert('Error', 'SKU and name are required.');
      return;
    }
    setSaving(true);
    try {
      if (partId) {
        await partsApi.update(partId, {
          name: name.trim(),
          quantity: qty,
          minQuantity: minQ,
          unit: unit.trim() || 'piece',
          price: sellP,
          costPrice: costP ?? null,
          vendorId: vendorId || null,
        });
      } else {
        await partsApi.create({
          code: code.trim(),
          name: name.trim(),
          quantity: qty,
          minQuantity: minQ,
          unit: unit.trim() || 'piece',
          price: sellP,
          costPrice: costP,
          vendorId: vendorId || undefined,
        });
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save part.');
    } finally {
      setSaving(false);
    }
  }, [partId, code, name, quantity, minQuantity, unit, price, costPrice, vendorId, navigation]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>SKU / Code</Text>
      <TextInput
        style={styles.input}
        value={code}
        onChangeText={setCode}
        placeholder="e.g. BRK-PAD-001"
        placeholderTextColor="#94a3b8"
        editable={!partId}
      />
      <Text style={styles.label}>Name</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Part name" placeholderTextColor="#94a3b8" />
      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="numeric" placeholder="0" placeholderTextColor="#94a3b8" />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Reorder level (min)</Text>
          <TextInput style={styles.input} value={minQuantity} onChangeText={setMinQuantity} keyboardType="numeric" placeholder="0" placeholderTextColor="#94a3b8" />
        </View>
      </View>
      <Text style={styles.label}>Unit</Text>
      <TextInput style={styles.input} value={unit} onChangeText={setUnit} placeholder="piece, set, bottle, etc." placeholderTextColor="#94a3b8" />
      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Selling price (₹)</Text>
          <TextInput style={styles.input} value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#94a3b8" />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Cost price (₹)</Text>
          <TextInput style={styles.input} value={costPrice} onChangeText={setCostPrice} keyboardType="decimal-pad" placeholder="Optional" placeholderTextColor="#94a3b8" />
        </View>
      </View>
      <Text style={styles.label}>Preferred vendor</Text>
      <View style={styles.vendorRow}>
        <TouchableOpacity style={[styles.vendorChip, !vendorId && styles.vendorChipActive]} onPress={() => setVendorId('')}>
          <Text style={[styles.vendorChipText, !vendorId && styles.vendorChipTextActive]}>None</Text>
        </TouchableOpacity>
        {vendors.map((v) => (
          <TouchableOpacity key={v.id} style={[styles.vendorChip, vendorId === v.id && styles.vendorChipActive]} onPress={() => setVendorId(v.id)}>
            <Text style={[styles.vendorChipText, vendorId === v.id && styles.vendorChipTextActive]} numberOfLines={1}>{v.name}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
        <Text style={styles.saveBtnText}>{saving ? 'Saving…' : partId ? 'Update part' : 'Add part'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1e293b',
    marginBottom: 16,
  },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  vendorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  vendorChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e2e8f0' },
  vendorChipActive: { backgroundColor: '#3b82f6' },
  vendorChipText: { fontSize: 14, color: '#64748b', fontWeight: '500' },
  vendorChipTextActive: { color: '#fff' },
  saveBtn: { backgroundColor: '#3b82f6', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  saveBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
});
