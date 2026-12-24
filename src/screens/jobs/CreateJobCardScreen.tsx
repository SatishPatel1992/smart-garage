import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { JobsStackParamList } from '../../navigation/JobsStack';
import type { CustomerWithVehicles, Vehicle } from '../../types/models';
import { customers as customersApi, jobs as jobsApi, users as usersApi } from '../../api/client';
import type { UserDto } from '../../api/client';
import AddCustomerModal from '../../components/AddCustomerModal';

type CreateJobNav = NativeStackNavigationProp<JobsStackParamList, 'CreateJobCard'>;
type Props = { navigation: CreateJobNav };

const COMPLAINTS = [
  'General service',
  'AC not cooling',
  'Brake issue',
  'Engine noise',
  'Battery problem',
  'Starting trouble',
  'Oil leakage',
];

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function mapDtoToCustomer(d: import('../../api/client').CustomerWithVehiclesDto): CustomerWithVehicles {
  return {
    id: d.id,
    name: d.name,
    phone: d.phone,
    email: d.email,
    address: d.address,
    gstin: d.gstin,
    vehicles: d.vehicles.map((v) => ({
      id: v.id,
      registrationNo: v.registrationNo,
      make: v.make,
      model: v.model,
      year: v.year,
      vin: v.vin,
      type: v.type,
      fuel: v.fuel,
    })),
  };
}

export default function CreateJobCardScreen({ navigation }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CustomerWithVehicles[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerWithVehicles | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [odometer, setOdometer] = useState('');
  const [assignedMechanicId, setAssignedMechanicId] = useState<string | null>(null);
  const [mechanics, setMechanics] = useState<UserDto[]>([]);
  const [complaints, setComplaints] = useState('');
  const [listening, setListening] = useState(false);
  const dictateStop = React.useRef<(() => void) | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: 'New job card' });
  }, [navigation]);

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(() => {
      setSearchLoading(true);
      customersApi.list(searchQuery.trim() || undefined)
        .then((res) => { if (!cancelled) setSearchResults(res.customers.map(mapDtoToCustomer)); })
        .catch(() => { if (!cancelled) setSearchResults([]); })
        .finally(() => { if (!cancelled) setSearchLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [searchQuery]);

  useEffect(() => {
    usersApi.list()
      .then((res) => setMechanics(res.users.filter((u) => u.role === 'mechanic' && u.isActive)))
      .catch(() => setMechanics([]));
  }, []);

  const saveCustomerViaApi = useCallback(async (body: import('../../api/client').CreateCustomerBody) => {
    const created = await customersApi.create(body);
    return mapDtoToCustomer(created);
  }, []);

  const onSelectCustomer = (customer: CustomerWithVehicles) => {
    setSelectedCustomer(customer);
    setSelectedVehicle(customer.vehicles[0] ?? null);
    setSearchQuery('');
  };

  const addComplaint = (text: string) => {
    setComplaints((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return text;
      if (trimmed.toLowerCase().includes(text.toLowerCase())) return prev;
      return `${trimmed}, ${text}`;
    });
  };

  const speakComplaint = () => {
    if (listening) {
      dictateStop.current?.();
      dictateStop.current = null;
      setListening(false);
      return;
    }
    const host = globalThis as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = host.SpeechRecognition || host.webkitSpeechRecognition;
    if (!Ctor) {
      Alert.alert('Voice input', 'Tap the microphone on the keyboard and speak the complaint.');
      return;
    }
    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const said = Array.from(event.results).map((row) => row[0]?.transcript ?? '').join(' ').trim();
      if (!said) return;
      setComplaints((prev) => {
        const trimmed = prev.trim();
        if (!trimmed) return said;
        if (trimmed.toLowerCase().includes(said.toLowerCase())) return prev;
        return `${trimmed}, ${said}`;
      });
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    dictateStop.current = () => rec.stop();
    setListening(true);
    rec.start();
  };

  const handleSubmit = async () => {
    if (!selectedCustomer) {
      Alert.alert('Customer', 'Select a customer.');
      return;
    }
    if (!selectedVehicle) {
      Alert.alert('Vehicle', 'Select a vehicle.');
      return;
    }
    if (!complaints.trim()) {
      Alert.alert('Complaint', 'Enter the complaint.');
      return;
    }
    const odo = parseInt(odometer, 10);
    if (Number.isNaN(odo) || odo < 0) {
      Alert.alert('Odometer', 'Enter the odometer reading.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await jobsApi.create({
        customerId: selectedCustomer.id,
        vehicleId: selectedVehicle.id,
        complaints: complaints.trim(),
        odometerReading: odo,
        assignedMechanicId: assignedMechanicId ?? undefined,
        intakeMode: 'walk_in',
        scheduledAt: null,
      });
      navigation.replace('JobDetail', { jobId: created.id });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create the job card.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Customer</Text>
          <Text style={styles.fieldLabel}>Search by name, phone, or vehicle number</Text>
          {!selectedCustomer ? (
            <>
              <View style={styles.searchRow}>
                <Ionicons name="search" size={18} color="#64748b" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Type to search"
                  placeholderTextColor="#94a3b8"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchLoading ? <ActivityIndicator size="small" color="#0f766e" /> : null}
              </View>
              {searchResults.slice(0, 6).map((item) => (
                <TouchableOpacity key={item.id} style={styles.result} onPressIn={() => onSelectCustomer(item)}>
                  <Text style={styles.resultName}>{item.name}</Text>
                  <Text style={styles.resultMeta}>{item.phone}{item.vehicles[0] ? ` · ${item.vehicles.map((v) => v.registrationNo).join(', ')}` : ''}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.addLink} onPress={() => setShowAddCustomerModal(true)}>
                <Ionicons name="person-add-outline" size={18} color="#0f766e" />
                <Text style={styles.addLinkText}>Add a new customer</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.selected}>
              <View style={styles.selectedHead}>
                <Text style={styles.selectedName}>{selectedCustomer.name}</Text>
                <TouchableOpacity onPress={() => { setSelectedCustomer(null); setSelectedVehicle(null); }}>
                  <Text style={styles.change}>Change</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.resultMeta}>{selectedCustomer.phone}</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Vehicle</Text>
          {!selectedCustomer ? (
            <Text style={styles.resultMeta}>Select a customer to see their vehicles.</Text>
          ) : selectedCustomer.vehicles.length === 0 ? (
            <Text style={styles.resultMeta}>This customer has no vehicle. Add the customer again with a vehicle.</Text>
          ) : selectedCustomer.vehicles.map((v) => (
            <TouchableOpacity key={v.id} style={[styles.vehicle, selectedVehicle?.id === v.id && styles.vehicleOn]} onPress={() => setSelectedVehicle(v)}>
              <Text style={[styles.vehicleReg, selectedVehicle?.id === v.id && styles.vehicleRegOn]}>{v.registrationNo}</Text>
              <Text style={[styles.vehicleModel, selectedVehicle?.id === v.id && styles.vehicleRegOn]}>{v.make} {v.model}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Complaint</Text>
          <View style={styles.chips}>
            {COMPLAINTS.map((item) => (
              <TouchableOpacity key={item} style={styles.chip} onPress={() => addComplaint(item)}>
                <Text style={styles.chipText}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.speakBtn} onPress={speakComplaint}>
            <Ionicons name={listening ? 'stop-circle-outline' : 'mic-outline'} size={18} color="#0f766e" />
            <Text style={styles.speakText}>{listening ? 'Stop listening' : 'Speak complaint'}</Text>
          </TouchableOpacity>
          <TextInput
            style={[styles.input, styles.area]}
            value={complaints}
            onChangeText={setComplaints}
            placeholder="What does the customer want done?"
            placeholderTextColor="#94a3b8"
            multiline
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Odometer</Text>
          <Text style={styles.fieldLabel}>Current reading in km</Text>
          <TextInput
            style={styles.input}
            value={odometer}
            onChangeText={setOdometer}
            keyboardType="number-pad"
            placeholder="e.g. 45000"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mechanic</Text>
          <Text style={styles.fieldLabel}>Optional. You can assign one later.</Text>
          <View style={styles.chips}>
            <TouchableOpacity style={[styles.chip, !assignedMechanicId && styles.chipOn]} onPress={() => setAssignedMechanicId(null)}>
              <Text style={[styles.chipText, !assignedMechanicId && styles.chipTextOn]}>Assign later</Text>
            </TouchableOpacity>
            {mechanics.map((m) => (
              <TouchableOpacity key={m.id} style={[styles.chip, assignedMechanicId === m.id && styles.chipOn]} onPress={() => setAssignedMechanicId(m.id)}>
                <Text style={[styles.chipText, assignedMechanicId === m.id && styles.chipTextOn]}>{m.name ?? m.email}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={[styles.nextBtn, submitting && styles.nextDisabled]} onPress={handleSubmit} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.nextText}>Create job card</Text>}
        </TouchableOpacity>
      </View>

      <AddCustomerModal
        visible={showAddCustomerModal}
        onClose={() => setShowAddCustomerModal(false)}
        onSaved={(customer) => { onSelectCustomer(customer); setShowAddCustomerModal(false); }}
        saveCustomer={saveCustomerViaApi}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: '#0f172a' },
  result: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  resultName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  resultMeta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  addLinkText: { color: '#0f766e', fontWeight: '700', fontSize: 15 },
  selected: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 12 },
  selectedHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  change: { color: '#0f766e', fontWeight: '700' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 8 },
  vehicle: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: '#fff' },
  vehicleOn: { borderColor: '#0f766e', backgroundColor: '#0f766e' },
  vehicleReg: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  vehicleRegOn: { color: '#fff' },
  vehicleModel: { fontSize: 13, color: '#64748b', marginTop: 2 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#0f172a' },
  area: { minHeight: 96, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipOn: { backgroundColor: '#0f766e' },
  chipText: { fontSize: 13, color: '#334155', fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  speakBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  speakText: { color: '#0f766e', fontWeight: '700', fontSize: 14 },
  footer: { padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  nextBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#0f766e' },
  nextDisabled: { opacity: 0.7 },
  nextText: { fontWeight: '700', color: '#fff', fontSize: 16 },
});
