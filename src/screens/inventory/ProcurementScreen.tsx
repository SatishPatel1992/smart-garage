import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { parts as partsApi, purchaseOrders as poApi, suppliers as suppliersApi } from '../../api/client';
import type { PartDto, PurchaseOrderDto, SupplierDto } from '../../api/client';
import { useBranch } from '../../context/BranchContext';

type Tab = 'parts-to-buy' | 'reorder' | 'purchase-orders' | 'suppliers';

type PoLine = {
  partId: string;
  quantityOrdered: number;
  unitCost: number;
  taxRatePercent: number;
};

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
  const [expectedDate, setExpectedDate] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<PoLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [importingParts, setImportingParts] = useState(false);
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
    } catch {
      Alert.alert('Error', 'Failed to load procurement.');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const poTotal = useMemo(
    () => poLines.reduce((sum, line) => {
      const quantity = Number(line.quantityOrdered) || 0;
      const cost = Number(line.unitCost) || 0;
      const tax = Number(line.taxRatePercent) || 0;
      return sum + quantity * cost * (1 + tax / 100);
    }, 0),
    [poLines],
  );

  const openCreatePo = () => {
    setVendorId(suppliers[0]?.id ?? '');
    setExpectedDate('');
    setPoNotes('');
    setPoLines([{
      partId: parts[0]?.id ?? '',
      quantityOrdered: 1,
      unitCost: parts[0]?.costPrice ?? parts[0]?.price ?? 0,
      taxRatePercent: 18,
    }]);
    setShowCreate(true);
  };

  const addPoLine = () => {
    setPoLines((lines) => [
      ...lines,
      {
        partId: parts[0]?.id ?? '',
        quantityOrdered: 1,
        unitCost: parts[0]?.costPrice ?? parts[0]?.price ?? 0,
        taxRatePercent: 18,
      },
    ]);
  };

  const updatePoLine = (index: number, patch: Partial<PoLine>) => {
    setPoLines((lines) => lines.map((line, i) => i === index ? { ...line, ...patch } : line));
  };

  const removePoLine = (index: number) => {
    setPoLines((lines) => lines.filter((_, i) => i !== index));
  };

  const importInventoryParts = async () => {
    setImportingParts(true);
    try {
      await partsApi.importFromServiceItems();
      await load();
      Alert.alert('Inventory', 'Inventory parts imported successfully.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to import inventory parts.');
    } finally {
      setImportingParts(false);
    }
  };

  const createPo = async () => {
    if (!vendorId) { Alert.alert('Supplier', 'Please select a supplier.'); return; }
    if (poLines.length === 0) { Alert.alert('Line items', 'Add at least one line item.'); return; }
    if (poLines.some((line) => !line.partId)) { Alert.alert('Part', 'Select a part for every line item.'); return; }
    if (poLines.some((line) => !Number.isFinite(line.quantityOrdered) || line.quantityOrdered <= 0)) {
      Alert.alert('Quantity', 'Enter a valid quantity for every line item.');
      return;
    }
    setSaving(true);
    try {
      await poApi.create({
        vendorId,
        expectedDate: expectedDate || undefined,
        notes: poNotes.trim() || undefined,
        lines: poLines,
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
        <TouchableOpacity style={styles.primaryBtn} onPress={openCreatePo}>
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
        <ScrollView contentContainerStyle={styles.poModalPage}>
          <View style={styles.poModalHeader}>
            <View>
              <Text style={styles.modalTitle}>Create Purchase Order</Text>
              <Text style={styles.modalSubtitle}>Raise a new PO to a supplier</Text>
            </View>
            <TouchableOpacity style={styles.closeIconBtn} onPress={() => setShowCreate(false)}>
              <Text style={styles.closeIconText}>×</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.importRow}>
            <Text style={styles.importCount}>
              {parts.length} inventory part{parts.length !== 1 ? 's' : ''} available for PO.
            </Text>
            <TouchableOpacity
              style={styles.importBtn}
              onPress={() => void importInventoryParts()}
              disabled={importingParts}
            >
              <Text style={styles.importBtnText}>{importingParts ? 'Importing…' : 'Import parts from Inventory'}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Supplier *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.supplierChoiceRow}>
            {suppliers.map((supplier) => (
              <TouchableOpacity
                key={supplier.id}
                style={[styles.choice, vendorId === supplier.id && styles.choiceOn]}
                onPress={() => setVendorId(supplier.id)}
              >
                <Text style={vendorId === supplier.id ? styles.choiceTextOn : styles.choiceText}>{supplier.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Expected Delivery</Text>
          <TextInput
            style={styles.input}
            value={expectedDate}
            onChangeText={setExpectedDate}
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Notes</Text>
          <TextInput
            style={[styles.input, styles.poNotesInput]}
            value={poNotes}
            onChangeText={setPoNotes}
            placeholder="Internal notes…"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />

          <View style={styles.lineItemsHeader}>
            <Text style={styles.lineItemsTitle}>Line Items</Text>
          </View>

          {poLines.map((line, index) => {
            const part = parts.find((item) => item.id === line.partId);
            const lineTotal = (Number(line.quantityOrdered) || 0)
              * (Number(line.unitCost) || 0)
              * (1 + (Number(line.taxRatePercent) || 0) / 100);

            return (
              <View key={index} style={styles.poLineCard}>
                <View style={styles.poLineCardHeader}>
                  <Text style={styles.poLineLabel}>Part</Text>
                  <TouchableOpacity
                    style={styles.removeLineBtn}
                    onPress={() => removePoLine(index)}
                    disabled={poLines.length === 1}
                  >
                    <Text style={poLines.length === 1 ? styles.removeLineTextDisabled : styles.removeLineText}>Remove</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.partChoiceRow}>
                  {parts.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.partChoice, line.partId === item.id && styles.partChoiceOn]}
                      onPress={() => updatePoLine(index, {
                        partId: item.id,
                        unitCost: item.costPrice ?? item.price ?? 0,
                      })}
                    >
                      <Text style={line.partId === item.id ? styles.choiceTextOn : styles.choiceText}>
                        {item.code} – {item.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                {part ? <Text style={styles.selectedPartMeta}>Selected: {part.code} – {part.name}</Text> : null}

                <View style={styles.poLineFields}>
                  <View style={styles.poLineField}>
                    <Text style={styles.lineFieldLabel}>Qty</Text>
                    <TextInput
                      style={styles.input}
                      value={String(line.quantityOrdered)}
                      onChangeText={(value) => updatePoLine(index, { quantityOrdered: Number(value) || 0 })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.poLineField}>
                    <Text style={styles.lineFieldLabel}>Unit Cost (₹)</Text>
                    <TextInput
                      style={styles.input}
                      value={String(line.unitCost)}
                      onChangeText={(value) => updatePoLine(index, { unitCost: Number(value) || 0 })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.poLineField}>
                    <Text style={styles.lineFieldLabel}>GST %</Text>
                    <View style={styles.gstChoiceRow}>
                      {[0, 5, 12, 18, 28].map((rate) => (
                        <TouchableOpacity
                          key={rate}
                          style={[styles.gstChoice, line.taxRatePercent === rate && styles.gstChoiceOn]}
                          onPress={() => updatePoLine(index, { taxRatePercent: rate })}
                        >
                          <Text style={line.taxRatePercent === rate ? styles.gstChoiceTextOn : styles.gstChoiceText}>{rate}%</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                <View style={styles.lineTotalRow}>
                  <Text style={styles.lineTotalLabel}>Line Total</Text>
                  <Text style={styles.lineTotalValue}>{fmtCurrency(lineTotal)}</Text>
                </View>
              </View>
            );
          })}

          <TouchableOpacity style={styles.addLineBtn} onPress={addPoLine}>
            <Text style={styles.addLineText}>+ Add Line</Text>
          </TouchableOpacity>

          <View style={styles.poTotalCard}>
            <Text style={styles.poTotalLabel}>PO Total (incl. GST)</Text>
            <Text style={styles.poTotalValue}>{fmtCurrency(poTotal)}</Text>
          </View>

          <View style={styles.poModalActions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowCreate(false)} disabled={saving}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtnInline} onPress={() => void createPo()} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Creating…' : 'Create Purchase Order'}</Text>
            </TouchableOpacity>
          </View>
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
  poModalPage: { flexGrow: 1, padding: 20, paddingTop: 36, paddingBottom: 30, backgroundColor: '#fff' },
  supplierModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  poModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  importRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8, flexWrap: 'wrap' },
  importCount: { fontSize: 12, color: '#64748b' },
  importBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#fff' },
  importBtnText: { color: '#475569', fontSize: 12, fontWeight: '700' },
  supplierChoiceRow: { gap: 8, paddingBottom: 4 },
  choiceText: { color: '#475569', fontWeight: '600' },
  choiceTextOn: { color: '#1d4ed8', fontWeight: '700' },
  poNotesInput: { minHeight: 82 },
  lineItemsHeader: { marginTop: 18, marginBottom: 8 },
  lineItemsTitle: { fontSize: 16, fontWeight: '700', color: '#334155' },
  poLineCard: { borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 12, padding: 12, marginBottom: 10, backgroundColor: '#fff' },
  poLineCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  poLineLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  removeLineBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  removeLineText: { color: '#dc2626', fontWeight: '700', fontSize: 12 },
  removeLineTextDisabled: { color: '#94a3b8', fontWeight: '700', fontSize: 12 },
  partChoiceRow: { gap: 8, paddingBottom: 6 },
  partChoice: { borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 8, backgroundColor: '#f8fafc', paddingHorizontal: 10, paddingVertical: 9 },
  partChoiceOn: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  selectedPartMeta: { fontSize: 11, color: '#64748b', marginBottom: 4 },
  poLineFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' },
  poLineField: { flex: 1, minWidth: 90 },
  lineFieldLabel: { fontSize: 12, color: '#64748b', fontWeight: '600', marginBottom: 6 },
  gstChoiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  gstChoice: { borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 8, backgroundColor: '#f8fafc' },
  gstChoiceOn: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  gstChoiceText: { color: '#64748b', fontSize: 12 },
  gstChoiceTextOn: { color: '#1d4ed8', fontSize: 12, fontWeight: '700' },
  lineTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  lineTotalLabel: { color: '#64748b', fontWeight: '600' },
  lineTotalValue: { color: '#1e293b', fontSize: 16, fontWeight: '800' },
  addLineBtn: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 4, marginBottom: 10 },
  addLineText: { color: '#2563eb', fontWeight: '700' },
  poTotalCard: { alignSelf: 'flex-end', width: 220, maxWidth: '70%', borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 10, padding: 12, alignItems: 'flex-end', backgroundColor: '#fff' },
  poTotalLabel: { color: '#64748b', fontSize: 12 },
  poTotalValue: { color: '#2563eb', fontSize: 22, fontWeight: '800', marginTop: 4 },
  poModalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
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
