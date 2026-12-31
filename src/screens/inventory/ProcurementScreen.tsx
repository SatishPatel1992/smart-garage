import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { parts as partsApi, purchaseOrders as poApi, suppliers as suppliersApi } from '../../api/client';
import type { PartDto, PurchaseOrderDto, SupplierDto } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

type Tab = 'parts-to-buy' | 'reorder' | 'purchase-orders' | 'suppliers';

function fmtCurrency(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export default function ProcurementScreen() {
  const { selectedBranchId } = useBranch();
  const [tab, setTab] = useState<Tab>('purchase-orders');
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [parts, setParts] = useState<PartDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [suggestions, setSuggestions] = useState<Array<{ partId: string; code: string; name: string; currentQty: number; minQty: number; recommendedOrderQty: number; vendorName?: string | null }>>([]);
  const [buyList, setBuyList] = useState<Array<{ name: string; toBuy: number; vendorName: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [activePo, setActivePo] = useState<PurchaseOrderDto | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [partId, setPartId] = useState('');
  const [qty, setQty] = useState('1');
  const [unitCost, setUnitCost] = useState('0');
  const [saving, setSaving] = useState(false);
  const [showSupplier, setShowSupplier] = useState(false);
  const [supplierSaving, setSupplierSaving] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierContact, setSupplierContact] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [supplierAddress, setSupplierAddress] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, partRes, supplierRes, reorderRes, needsRes] = await Promise.all([
        poApi.list(),
        partsApi.list(),
        suppliersApi.list(),
        poApi.reorderSuggestions().catch(() => ({ suggestions: [] })),
        partsApi.jobNeeds().catch(() => null),
      ]);
      setOrders(poRes.purchaseOrders);
      setParts(partRes.parts);
      setSuppliers(supplierRes.suppliers);
      setSuggestions(reorderRes.suggestions);
      setBuyList((needsRes?.buyList ?? []).map((row) => ({ name: row.name, toBuy: row.toBuy, vendorName: row.vendorName })));
      if (!vendorId && supplierRes.suppliers[0]) setVendorId(supplierRes.suppliers[0].id);
      if (!partId && partRes.parts[0]) {
        setPartId(partRes.parts[0].id);
        setUnitCost(String(partRes.parts[0].costPrice ?? partRes.parts[0].price ?? 0));
      }
    } catch {
      Alert.alert('Error', 'Failed to load procurement.');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const selectedPart = useMemo(() => parts.find((p) => p.id === partId), [parts, partId]);

  const createPo = async () => {
    if (!vendorId) { Alert.alert('Supplier', 'Please select a supplier.'); return; }
    if (!partId) { Alert.alert('Part', 'Please select a part.'); return; }
    const quantityOrdered = parseFloat(qty);
    const cost = parseFloat(unitCost);
    if (isNaN(quantityOrdered) || quantityOrdered <= 0) { Alert.alert('Quantity', 'Enter a valid quantity.'); return; }
    setSaving(true);
    try {
      await poApi.create({
        vendorId,
        lines: [{ partId, quantityOrdered, unitCost: isNaN(cost) ? 0 : cost, taxRatePercent: 18 }],
      });
      setShowCreate(false);
      await load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (po: PurchaseOrderDto, status: PurchaseOrderDto['status']) => {
    try {
      await poApi.updateStatus(po.id, status);
      setActivePo(null);
      await load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to update purchase order.');
    }
  };

  const receivePo = async (po: PurchaseOrderDto) => {
    try {
      await poApi.receive(po.id, po.lines.map((line) => ({
        lineId: line.id,
        quantityReceivedNow: Math.max(0, line.quantityOrdered - line.quantityReceived),
      })));
      setActivePo(null);
      await load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to receive stock.');
    }
  };

  const resetSupplierForm = () => {
    setSupplierName('');
    setSupplierContact('');
    setSupplierPhone('');
    setSupplierEmail('');
    setSupplierGstin('');
    setSupplierAddress('');
  };

  const createSupplier = async () => {
    if (!supplierName.trim()) {
      Alert.alert('Supplier', 'Supplier name is required.');
      return;
    }
    setSupplierSaving(true);
    try {
      await suppliersApi.create({
        name: supplierName.trim(),
        contactPerson: supplierContact.trim() || undefined,
        phone: supplierPhone.trim() || undefined,
        email: supplierEmail.trim() || undefined,
        gstin: supplierGstin.trim() || undefined,
        address: supplierAddress.trim() || undefined,
      });
      setShowSupplier(false);
      resetSupplierForm();
      await load();
      Alert.alert('Success', 'Supplier added.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to add supplier.');
    } finally {
      setSupplierSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        {([
          ['parts-to-buy', 'Parts to buy'],
          ['reorder', 'Reorder'],
          ['purchase-orders', 'Purchase orders'],
          ['suppliers', 'Suppliers'],
        ] as [Tab, string][]).map(([key, label]) => (
          <TouchableOpacity key={key} style={[styles.tab, tab === key && styles.tabOn]} onPress={() => setTab(key)}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === 'purchase-orders' ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowCreate(true)}>
          <Text style={styles.primaryBtnText}>Create purchase order</Text>
        </TouchableOpacity>
      ) : null}
      {tab === 'suppliers' ? (
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            resetSupplierForm();
            setShowSupplier(true);
          }}
        >
          <Text style={styles.primaryBtnText}>+ Add supplier</Text>
        </TouchableOpacity>
      ) : null}
      {loading ? <ActivityIndicator color="#3b82f6" /> : null}
      {tab === 'purchase-orders' && !loading ? (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No purchase orders</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => setActivePo(item)}>
              <Text style={styles.title}>{item.poNumber}</Text>
              <Text style={styles.meta}>{item.vendorName} · {item.status.replace('_', ' ')}</Text>
              <Text style={styles.amount}>{fmtCurrency(item.totalAmount)}</Text>
            </TouchableOpacity>
          )}
        />
      ) : null}
      {tab === 'reorder' && !loading ? (
        <FlatList
          data={suggestions}
          keyExtractor={(item) => item.partId}
          ListEmptyComponent={<Text style={styles.empty}>No reorder suggestions</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>{item.name}</Text>
              <Text style={styles.meta}>{item.code} · on hand {item.currentQty} · min {item.minQty}</Text>
              <Text style={styles.meta}>Order {item.recommendedOrderQty}{item.vendorName ? ` from ${item.vendorName}` : ''}</Text>
            </View>
          )}
        />
      ) : null}
      {tab === 'parts-to-buy' && !loading ? (
        <FlatList
          data={buyList}
          keyExtractor={(item, index) => `${item.name}-${index}`}
          ListEmptyComponent={<Text style={styles.empty}>No parts to buy</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>{item.name}</Text>
              <Text style={styles.meta}>Buy {item.toBuy}{item.vendorName ? ` · ${item.vendorName}` : ''}</Text>
            </View>
          )}
        />
      ) : null}
      {tab === 'suppliers' && !loading ? (
        <FlatList
          data={suppliers}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>No suppliers</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>{item.name}</Text>
              <Text style={styles.meta}>{item.phone || item.contactPerson || '—'}</Text>
            </View>
          )}
        />
      ) : null}

      <Modal
        visible={showSupplier}
        animationType="slide"
        onRequestClose={() => setShowSupplier(false)}
      >
        <ScrollView contentContainerStyle={styles.supplierModalPage}>
          <View style={styles.supplierModalHeader}>
            <View>
              <Text style={styles.modalTitle}>Add Supplier</Text>
              <Text style={styles.modalSubtitle}>Vendor / parts supplier details</Text>
            </View>
            <TouchableOpacity
              style={styles.closeIconBtn}
              onPress={() => setShowSupplier(false)}
              accessibilityLabel="Close add supplier"
            >
              <Text style={styles.closeIconText}>×</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Supplier Name *</Text>
          <TextInput
            style={styles.input}
            value={supplierName}
            onChangeText={setSupplierName}
            placeholder="e.g. Bosch Auto Parts"
            autoCapitalize="words"
          />

          <View style={styles.formRow}>
            <View style={styles.formField}>
              <Text style={styles.label}>Contact Person</Text>
              <TextInput
                style={styles.input}
                value={supplierContact}
                onChangeText={setSupplierContact}
                placeholder="e.g. Ramesh Kumar"
              />
            </View>
            <View style={styles.formField}>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={supplierPhone}
                onChangeText={setSupplierPhone}
                placeholder="e.g. 9876543210"
                keyboardType="phone-pad"
              />
            </View>
          </View>

          <View style={styles.formRow}>
            <View style={styles.formField}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={supplierEmail}
                onChangeText={setSupplierEmail}
                placeholder="supplier@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
            <View style={styles.formField}>
              <Text style={styles.label}>GSTIN</Text>
              <TextInput
                style={styles.input}
                value={supplierGstin}
                onChangeText={setSupplierGstin}
                placeholder="27XXXXX..."
                autoCapitalize="characters"
              />
            </View>
          </View>

          <Text style={styles.label}>Address</Text>
          <TextInput
            style={[styles.input, styles.addressInput]}
            value={supplierAddress}
            onChangeText={setSupplierAddress}
            placeholder="Full address"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />

          <View style={styles.supplierModalActions}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => setShowSupplier(false)}
              disabled={supplierSaving}
            >
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.primaryBtnInline}
              onPress={() => void createSupplier()}
              disabled={supplierSaving}
            >
              <Text style={styles.primaryBtnText}>{supplierSaving ? 'Saving…' : 'Add Supplier'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>

      <Modal visible={!!activePo} transparent animationType="fade" onRequestClose={() => setActivePo(null)}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            {activePo ? (
              <>
                <Text style={styles.modalTitle}>{activePo.poNumber}</Text>
                <Text style={styles.meta}>{activePo.vendorName} · {activePo.status}</Text>
                {activePo.lines.map((line) => (
                  <Text key={line.id} style={styles.meta}>{line.partName}: {line.quantityReceived}/{line.quantityOrdered}</Text>
                ))}
                {activePo.status === 'draft' ? (
                  <TouchableOpacity style={styles.primaryBtn} onPress={() => void changeStatus(activePo, 'sent')}><Text style={styles.primaryBtnText}>Mark as sent</Text></TouchableOpacity>
                ) : null}
                {(activePo.status === 'sent' || activePo.status === 'partially_received') ? (
                  <TouchableOpacity style={styles.primaryBtn} onPress={() => void receivePo(activePo)}><Text style={styles.primaryBtnText}>Receive stock</Text></TouchableOpacity>
                ) : null}
                {activePo.status !== 'received' && activePo.status !== 'cancelled' ? (
                  <TouchableOpacity style={styles.dangerBtn} onPress={() => void changeStatus(activePo, 'cancelled')}><Text style={styles.primaryBtnText}>Cancel PO</Text></TouchableOpacity>
                ) : null}
                <TouchableOpacity onPress={() => setActivePo(null)}><Text style={styles.link}>Close</Text></TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal visible={showCreate} animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <ScrollView contentContainerStyle={styles.modalPage}>
          <Text style={styles.modalTitle}>Create purchase order</Text>
          <Text style={styles.label}>Supplier</Text>
          {suppliers.map((s) => (
            <TouchableOpacity key={s.id} style={[styles.choice, vendorId === s.id && styles.choiceOn]} onPress={() => setVendorId(s.id)}>
              <Text>{s.name}</Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.label}>Part</Text>
          {parts.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={[styles.choice, partId === p.id && styles.choiceOn]}
              onPress={() => { setPartId(p.id); setUnitCost(String(p.costPrice ?? p.price ?? 0)); }}
            >
              <Text>{p.name}</Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.label}>Quantity</Text>
          <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
          <Text style={styles.label}>Unit cost {selectedPart ? `(${selectedPart.name})` : ''}</Text>
          <TextInput style={styles.input} value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void createPo()} disabled={saving}>
            <Text style={styles.primaryBtnText}>{saving ? 'Saving…' : 'Create'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowCreate(false)}><Text style={styles.link}>Cancel</Text></TouchableOpacity>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9', padding: 16 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  tab: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  tabOn: { backgroundColor: '#dbeafe' },
  tabText: { fontSize: 12, color: '#475569' },
  tabTextOn: { color: '#1d4ed8', fontWeight: '700' },
  primaryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  dangerBtn: { backgroundColor: '#dc2626', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8 },
  title: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', color: '#0d9488', marginTop: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)', justifyContent: 'center', padding: 20 },
  modal: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  modalPage: { padding: 16, paddingTop: 48, backgroundColor: '#fff' },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1e293b', marginBottom: 8 },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginTop: 2 },
  supplierModalPage: { flexGrow: 1, padding: 20, paddingTop: 36, backgroundColor: '#fff' },
  supplierModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  closeIconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  closeIconText: { fontSize: 24, lineHeight: 26, color: '#64748b' },
  formRow: { flexDirection: 'row', gap: 10 },
  formField: { flex: 1, minWidth: 0 },
  addressInput: { minHeight: 82 },
  supplierModalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20, paddingBottom: 12 },
  secondaryBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { color: '#475569', fontWeight: '700' },
  primaryBtnInline: { backgroundColor: '#2563eb', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  link: { color: '#3b82f6', fontWeight: '600', textAlign: 'center', marginTop: 8 },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 10, marginBottom: 6 },
  choice: { padding: 10, borderRadius: 8, backgroundColor: '#f8fafc', marginBottom: 6 },
  choiceOn: { backgroundColor: '#dbeafe' },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#1e293b' },
});
