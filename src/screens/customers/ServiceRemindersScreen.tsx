import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { customers as customersApi, reminders as remindersApi } from '../../api/client';
import type { CustomerWithVehiclesDto, ReminderDto } from '../../api/client';

const SERVICES = [
  { id: 'oil_change', label: 'Engine oil', days: 90 },
  { id: 'full_service', label: 'Full service', days: 365 },
  { id: 'brake_service', label: 'Brakes', days: 365 },
  { id: 'ac_service', label: 'AC service', days: 365 },
  { id: 'battery_check', label: 'Battery', days: 180 },
  { id: 'tyre_rotation', label: 'Tyres', days: 180 },
];

type Filter = 'due' | 'all';

function daysUntil(iso: string) {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
}

function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function phoneForWhatsApp(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function ServiceRemindersScreen() {
  const [items, setItems] = useState<ReminderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerWithVehiclesDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('due');
  const [adding, setAdding] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [serviceId, setServiceId] = useState(SERVICES[0].id);
  const [dueDate, setDueDate] = useState(addDays(90));
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([remindersApi.list(), customersApi.list('', true)])
      .then(([r, c]) => {
        setItems(r.reminders);
        setCustomers(c.customers);
      })
      .catch(() => Alert.alert('Error', 'Could not load service reminders.'))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const visible = useMemo(() => {
    const rows = items.map((item) => ({ item, days: daysUntil(item.dueDate) }));
    const filtered = filter === 'due' ? rows.filter((row) => row.days <= 14) : rows;
    return filtered.sort((a, b) => a.days - b.days);
  }, [items, filter]);

  const overdueCount = items.filter((item) => daysUntil(item.dueDate) < 0).length;
  const soonCount = items.filter((item) => {
    const days = daysUntil(item.dueDate);
    return days >= 0 && days <= 14;
  }).length;

  const pickService = (id: string) => {
    setServiceId(id);
    const svc = SERVICES.find((s) => s.id === id);
    if (svc) setDueDate(addDays(svc.days));
  };

  const save = async () => {
    if (!customerId || !vehicleId) {
      Alert.alert('Vehicle', 'Choose a customer and a vehicle.');
      return;
    }
    const svc = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];
    const when = new Date(dueDate);
    if (Number.isNaN(when.getTime())) {
      Alert.alert('Date', 'Use a date like 2026-12-20.');
      return;
    }
    setSaving(true);
    try {
      await remindersApi.create({
        customerId,
        vehicleId,
        type: 'service_due',
        dueDate,
        title: svc.label,
        description: JSON.stringify({
          kind: 'service_interval',
          serviceTypeId: svc.id,
          lastServiceDate: new Date().toISOString(),
          lastServiceOdometer: 0,
        }),
      });
      setAdding(false);
      setCustomerId('');
      setVehicleId('');
      load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save the reminder.');
    } finally {
      setSaving(false);
    }
  };

  const remove = (item: ReminderDto) => {
    Alert.alert('Remove reminder', `Remove ${item.title} for ${item.vehicleRegistrationNo ?? 'this vehicle'}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => remindersApi.remove(item.id).then(load).catch(() => Alert.alert('Error', 'Could not remove the reminder.')),
      },
    ]);
  };

  const sendWhatsApp = (item: ReminderDto) => {
    const days = daysUntil(item.dueDate);
    const when = days < 0 ? `${Math.abs(days)} days overdue` : days === 0 ? 'due today' : `due in ${days} days`;
    const msg = `Hi ${item.customerName}, your ${item.title} for ${item.vehicleRegistrationNo ?? 'your vehicle'} is ${when} (${new Date(item.dueDate).toLocaleDateString()}). Reply to book a slot.`;
    Linking.openURL(`whatsapp://send?phone=${phoneForWhatsApp(item.customerPhone)}&text=${encodeURIComponent(msg)}`).catch(() =>
      Alert.alert('WhatsApp', 'Could not open WhatsApp.')
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.stats}>
        <View style={styles.stat}><Text style={styles.statValue}>{overdueCount}</Text><Text style={styles.statLabel}>Overdue</Text></View>
        <View style={styles.stat}><Text style={styles.statValue}>{soonCount}</Text><Text style={styles.statLabel}>Due in 14 days</Text></View>
        <View style={styles.stat}><Text style={styles.statValue}>{items.length}</Text><Text style={styles.statLabel}>Tracked</Text></View>
      </View>

      <View style={styles.filters}>
        {(['due', 'all'] as const).map((key) => (
          <TouchableOpacity key={key} style={[styles.filter, filter === key && styles.filterOn]} onPress={() => setFilter(key)}>
            <Text style={[styles.filterText, filter === key && styles.filterTextOn]}>{key === 'due' ? 'Needs attention' : 'All'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.addBtn} onPress={() => setAdding((v) => !v)}>
        <Ionicons name={adding ? 'close' : 'add'} size={18} color="#fff" />
        <Text style={styles.addText}>{adding ? 'Close' : 'Add reminder'}</Text>
      </TouchableOpacity>

      {adding && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New service reminder</Text>
          <Text style={styles.label}>Customer</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {customers.map((c) => (
              <TouchableOpacity key={c.id} style={[styles.chip, customerId === c.id && styles.chipOn]} onPress={() => { setCustomerId(c.id); setVehicleId(c.vehicles[0]?.id ?? ''); }}>
                <Text style={[styles.chipText, customerId === c.id && styles.chipTextOn]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {selectedCustomer && (
            <>
              <Text style={styles.label}>Vehicle</Text>
              <View style={styles.wrap}>
                {selectedCustomer.vehicles.map((v) => (
                  <TouchableOpacity key={v.id} style={[styles.chip, vehicleId === v.id && styles.chipOn]} onPress={() => setVehicleId(v.id)}>
                    <Text style={[styles.chipText, vehicleId === v.id && styles.chipTextOn]}>{v.registrationNo}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          <Text style={styles.label}>Service</Text>
          <View style={styles.wrap}>
            {SERVICES.map((s) => (
              <TouchableOpacity key={s.id} style={[styles.chip, serviceId === s.id && styles.chipOn]} onPress={() => pickService(s.id)}>
                <Text style={[styles.chipText, serviceId === s.id && styles.chipTextOn]}>{s.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Due date</Text>
          <TextInput style={styles.input} value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" placeholderTextColor="#94a3b8" />
          <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save reminder</Text>}
          </TouchableOpacity>
        </View>
      )}

      {loading ? <ActivityIndicator style={{ marginTop: 24 }} color="#0f766e" /> : null}
      {!loading && visible.length === 0 ? (
        <Text style={styles.empty}>{filter === 'due' ? 'Nothing is due in the next 14 days.' : 'No service reminders yet.'}</Text>
      ) : visible.map(({ item, days }) => {
        const overdue = days < 0;
        const soon = days <= 14;
        return (
          <View key={item.id} style={[styles.row, overdue && styles.rowOverdue, !overdue && soon && styles.rowSoon]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.meta}>{item.vehicleRegistrationNo ?? 'Vehicle'} · {item.vehicleLabel ?? ''} </Text>
              <Text style={styles.meta}>{item.customerName} · {item.customerPhone}</Text>
              <Text style={styles.due}>
                {new Date(item.dueDate).toLocaleDateString()} · {overdue ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `in ${days}d`}
              </Text>
            </View>
            <TouchableOpacity style={styles.iconBtn} onPress={() => sendWhatsApp(item)}>
              <Ionicons name="logo-whatsapp" size={20} color="#16a34a" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => remove(item)}>
              <Ionicons name="trash-outline" size={20} color="#b91c1c" />
            </TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 32 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  statValue: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  statLabel: { fontSize: 12, color: '#64748b', marginTop: 2 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  filter: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#e2e8f0' },
  filterOn: { backgroundColor: '#0f172a' },
  filterText: { fontWeight: '600', color: '#334155' },
  filterTextOn: { color: '#fff' },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0f766e', borderRadius: 12, paddingVertical: 12, marginBottom: 12 },
  addText: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', color: '#64748b', marginTop: 8, marginBottom: 6 },
  chips: { marginBottom: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#f1f5f9', marginRight: 8 },
  chipOn: { backgroundColor: '#0f766e' },
  chipText: { color: '#334155', fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, color: '#0f172a' },
  saveBtn: { marginTop: 12, backgroundColor: '#0f172a', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  saveText: { color: '#fff', fontWeight: '700' },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 28 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  rowOverdue: { borderColor: '#fecaca', backgroundColor: '#fff5f5' },
  rowSoon: { borderColor: '#fde68a', backgroundColor: '#fffbeb' },
  title: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  due: { fontSize: 13, fontWeight: '600', color: '#0f172a', marginTop: 6 },
  iconBtn: { padding: 8 },
});
