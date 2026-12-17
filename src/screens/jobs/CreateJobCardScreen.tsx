import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { JobsStackParamList } from '../../navigation/JobsStack';
import type { CustomerWithVehicles, Vehicle } from '../../types/models';
import { customers as customersApi, jobs as jobsApi, users as usersApi } from '../../api/client';
import type { UserDto } from '../../api/client';
import AddCustomerModal from '../../components/AddCustomerModal';

type CreateJobNav = NativeStackNavigationProp<JobsStackParamList, 'CreateJobCard'>;
type Props = { navigation: CreateJobNav };
type IntakeMode = 'walk_in' | 'booking';

const COMPLAINTS = [
  'General service',
  'AC not cooling',
  'Brake issue',
  'Engine noise',
  'Battery problem',
  'Starting trouble',
  'Oil leakage',
];

const STEPS = ['Arrival', 'Customer', 'Details'];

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

function tomorrowAtTen() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d;
}

function toDateInput(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toTimeInput(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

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
  const initialSlot = useMemo(() => tomorrowAtTen(), []);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<IntakeMode | null>(null);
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
  const [bookingDate, setBookingDate] = useState(toDateInput(initialSlot));
  const [bookingTime, setBookingTime] = useState(toTimeInput(initialSlot));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: mode === 'booking' ? 'Book a visit' : mode === 'walk_in' ? 'New job card' : 'New job' });
  }, [mode, navigation]);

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

  const goNext = () => {
    if (step === 0 && !mode) {
      Alert.alert('Choose a path', 'Select a walk-in job card or a booking.');
      return;
    }
    if (step === 1) {
      if (!selectedCustomer) {
        Alert.alert('Customer', 'Search for a customer or add a new one.');
        return;
      }
      if (!selectedVehicle) {
        Alert.alert('Vehicle', 'Select the vehicle for this visit.');
        return;
      }
    }
    setStep((s) => Math.min(s + 1, 2));
  };

  const handleSubmit = async () => {
    if (!mode || !selectedCustomer || !selectedVehicle) return;
    if (!complaints.trim()) {
      Alert.alert('Complaint', 'Add what the customer wants done.');
      return;
    }
    const odo = odometer.trim() === '' && mode === 'booking' ? 0 : parseInt(odometer, 10);
    if (Number.isNaN(odo) || odo < 0) {
      Alert.alert('Odometer', mode === 'booking' ? 'Enter the last known km, or leave it blank.' : 'Enter the odometer reading.');
      return;
    }
    let scheduledAt: string | null = null;
    if (mode === 'booking') {
      const when = new Date(`${bookingDate}T${bookingTime}:00`);
      if (Number.isNaN(when.getTime())) {
        Alert.alert('Schedule', 'Use a date like 2026-12-12 and a time like 10:30.');
        return;
      }
      scheduledAt = when.toISOString();
    }

    setSubmitting(true);
    try {
      const created = await jobsApi.create({
        customerId: selectedCustomer.id,
        vehicleId: selectedVehicle.id,
        complaints: complaints.trim(),
        odometerReading: odo,
        assignedMechanicId: assignedMechanicId ?? undefined,
        intakeMode: mode,
        scheduledAt,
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
      <View style={styles.steps}>
        {STEPS.map((label, index) => (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepDot, index <= step && styles.stepDotOn]}>
              <Text style={[styles.stepNum, index <= step && styles.stepNumOn]}>{index + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, index === step && styles.stepLabelOn]}>{label}</Text>
          </View>
        ))}
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <View>
            <Text style={styles.lead}>How is this vehicle coming in?</Text>
            <TouchableOpacity style={[styles.choice, mode === 'walk_in' && styles.choiceOn]} onPress={() => setMode('walk_in')} activeOpacity={0.85}>
              <View style={[styles.choiceIcon, { backgroundColor: '#ecfdf5' }]}>
                <Ionicons name="car-sport" size={26} color="#0f766e" />
              </View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>Walk-in job card</Text>
                <Text style={styles.choiceText}>The vehicle is at the workshop. Open a job card now.</Text>
              </View>
              {mode === 'walk_in' ? <Ionicons name="checkmark-circle" size={22} color="#0f766e" /> : null}
            </TouchableOpacity>
            <TouchableOpacity style={[styles.choice, mode === 'booking' && styles.choiceOn]} onPress={() => setMode('booking')} activeOpacity={0.85}>
              <View style={[styles.choiceIcon, { backgroundColor: '#eff6ff' }]}>
                <Ionicons name="calendar" size={26} color="#1d4ed8" />
              </View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>Book a visit</Text>
                <Text style={styles.choiceText}>Reserve a date and time. A pending job card is created for that slot.</Text>
              </View>
              {mode === 'booking' ? <Ionicons name="checkmark-circle" size={22} color="#1d4ed8" /> : null}
            </TouchableOpacity>
          </View>
        )}

        {step === 1 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Customer and vehicle</Text>
            <View style={styles.searchRow}>
              <Ionicons name="search" size={18} color="#94a3b8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Name, phone, or registration"
                placeholderTextColor="#94a3b8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchLoading ? <ActivityIndicator size="small" color="#0f766e" /> : null}
            </View>
            {!selectedCustomer && searchResults.slice(0, 6).map((item) => (
              <TouchableOpacity key={item.id} style={styles.result} onPress={() => onSelectCustomer(item)}>
                <Text style={styles.resultName}>{item.name}</Text>
                <Text style={styles.resultMeta}>{item.phone}{item.vehicles[0] ? ` · ${item.vehicles.map((v) => v.registrationNo).join(', ')}` : ''}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.addLink} onPress={() => setShowAddCustomerModal(true)}>
              <Ionicons name="person-add-outline" size={18} color="#0f766e" />
              <Text style={styles.addLinkText}>Add a new customer</Text>
            </TouchableOpacity>

            {selectedCustomer && (
              <View style={styles.selected}>
                <View style={styles.selectedHead}>
                  <Text style={styles.selectedName}>{selectedCustomer.name}</Text>
                  <TouchableOpacity onPress={() => { setSelectedCustomer(null); setSelectedVehicle(null); }}>
                    <Text style={styles.change}>Change</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.resultMeta}>{selectedCustomer.phone}</Text>
                <Text style={styles.fieldLabel}>Vehicle</Text>
                {selectedCustomer.vehicles.length === 0 ? (
                  <Text style={styles.resultMeta}>This customer has no vehicle yet. Add them again with a vehicle.</Text>
                ) : selectedCustomer.vehicles.map((v) => (
                  <TouchableOpacity key={v.id} style={[styles.vehicle, selectedVehicle?.id === v.id && styles.vehicleOn]} onPress={() => setSelectedVehicle(v)}>
                    <Text style={[styles.vehicleReg, selectedVehicle?.id === v.id && styles.vehicleRegOn]}>{v.registrationNo}</Text>
                    <Text style={[styles.vehicleModel, selectedVehicle?.id === v.id && styles.vehicleRegOn]}>{v.make} {v.model}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {step === 2 && selectedCustomer && selectedVehicle && (
          <View>
            <View style={styles.summary}>
              <Text style={styles.summaryKicker}>{mode === 'booking' ? 'Booking' : 'Walk-in'}</Text>
              <Text style={styles.summaryTitle}>{selectedVehicle.registrationNo}</Text>
              <Text style={styles.summaryMeta}>{selectedCustomer.name} · {selectedVehicle.make} {selectedVehicle.model}</Text>
            </View>

            {mode === 'booking' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>When should the car arrive?</Text>
                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={styles.fieldLabel}>Date</Text>
                    <TextInput style={styles.input} value={bookingDate} onChangeText={setBookingDate} placeholder="YYYY-MM-DD" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.fieldLabel}>Time</Text>
                    <TextInput style={styles.input} value={bookingTime} onChangeText={setBookingTime} placeholder="HH:MM" placeholderTextColor="#94a3b8" />
                  </View>
                </View>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{mode === 'booking' ? 'What is the visit for?' : 'What needs attention?'}</Text>
              <View style={styles.chips}>
                {COMPLAINTS.map((item) => (
                  <TouchableOpacity key={item} style={styles.chip} onPress={() => addComplaint(item)}>
                    <Text style={styles.chipText}>+ {item}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={styles.chip}
                onPress={() => {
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
                    Alert.alert('Voice input', 'On this phone, tap the microphone on the keyboard and speak the complaint.');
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
                }}
              >
                <Text style={styles.chipText}>{listening ? 'Stop listening' : 'Speak complaint'}</Text>
              </TouchableOpacity>
              <TextInput
                style={[styles.input, styles.area]}
                value={complaints}
                onChangeText={setComplaints}
                placeholder="Customer complaint or service request"
                placeholderTextColor="#94a3b8"
                multiline
              />
              <Text style={styles.fieldLabel}>{mode === 'booking' ? 'Last known km (optional)' : 'Odometer (km)'}</Text>
              <TextInput
                style={styles.input}
                value={odometer}
                onChangeText={setOdometer}
                keyboardType="number-pad"
                placeholder={mode === 'booking' ? 'Leave blank if unknown' : 'e.g. 45000'}
                placeholderTextColor="#94a3b8"
              />
              <Text style={styles.fieldLabel}>Mechanic</Text>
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
              {mechanics.length === 0 ? <Text style={styles.resultMeta}>No mechanic users yet. You can assign one later from the job.</Text> : null}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step > 0 ? (
          <TouchableOpacity style={styles.backBtn} onPress={() => setStep((s) => s - 1)}>
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
        ) : <View style={styles.backBtn} />}
        {step < 2 ? (
          <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
            <Text style={styles.nextText}>Continue</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.nextBtn, submitting && styles.nextDisabled]} onPress={handleSubmit} disabled={submitting}>
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.nextText}>{mode === 'booking' ? 'Confirm booking' : 'Create job card'}</Text>}
          </TouchableOpacity>
        )}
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
  container: { flex: 1, backgroundColor: '#f8fafc' },
  steps: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff' },
  stepItem: { alignItems: 'center', flex: 1 },
  stepDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: '#0f766e' },
  stepNum: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  stepNumOn: { color: '#fff' },
  stepLabel: { marginTop: 4, fontSize: 12, color: '#94a3b8' },
  stepLabelOn: { color: '#0f172a', fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  lead: { fontSize: 22, fontWeight: '700', color: '#0f172a', marginBottom: 16, letterSpacing: -0.3 },
  choice: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1.5, borderColor: '#e2e8f0' },
  choiceOn: { borderColor: '#0f766e', backgroundColor: '#f0fdfa' },
  choiceIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  choiceBody: { flex: 1 },
  choiceTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  choiceText: { fontSize: 13, color: '#64748b', marginTop: 3, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: '#0f172a' },
  result: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  resultName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  resultMeta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  addLinkText: { color: '#0f766e', fontWeight: '700', fontSize: 15 },
  selected: { marginTop: 8, backgroundColor: '#f8fafc', borderRadius: 12, padding: 12 },
  selectedHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  change: { color: '#0f766e', fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', marginTop: 12, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  vehicle: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: '#fff' },
  vehicleOn: { borderColor: '#0f766e', backgroundColor: '#0f766e' },
  vehicleReg: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  vehicleRegOn: { color: '#fff' },
  vehicleModel: { fontSize: 13, color: '#64748b', marginTop: 2 },
  summary: { backgroundColor: '#0f172a', borderRadius: 16, padding: 16, marginBottom: 12 },
  summaryKicker: { color: '#99f6e4', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  summaryTitle: { color: '#fff', fontSize: 22, fontWeight: '700', marginTop: 4 },
  summaryMeta: { color: '#cbd5e1', marginTop: 4 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#0f172a' },
  area: { minHeight: 88, textAlignVertical: 'top', marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipOn: { backgroundColor: '#0f766e' },
  chipText: { fontSize: 13, color: '#334155', fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  footer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  backBtn: { flex: 0.7, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#f1f5f9' },
  backText: { fontWeight: '700', color: '#334155' },
  nextBtn: { flex: 1.3, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#0f766e' },
  nextDisabled: { opacity: 0.7 },
  nextText: { fontWeight: '700', color: '#fff', fontSize: 16 },
});
