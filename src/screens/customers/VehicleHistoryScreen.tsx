import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useRoute, RouteProp } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { customers as customersApi, jobs as jobsApi } from '../../api/client';
import type { JobCardDto } from '../../api/client';

type Route = RouteProp<MoreStackParamList, 'VehicleHistory'>;

export default function VehicleHistoryScreen() {
  const route = useRoute<Route>();
  const { vehicleId } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<{ registrationNo: string; make: string; model: string; year?: number; fuel?: string; type?: string; customerName: string } | null>(null);
  const [jobs, setJobs] = useState<JobCardDto[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([customersApi.list('', true), jobsApi.list()])
      .then(([customers, jobRes]) => {
        if (cancelled) return;
        let found: typeof vehicle = null;
        for (const customer of customers.customers) {
          const match = customer.vehicles.find((v) => v.id === vehicleId);
          if (match) {
            found = { ...match, customerName: customer.name };
            break;
          }
        }
        if (!found) {
          setError('Vehicle not found');
          return;
        }
        setVehicle(found);
        setJobs(jobRes.jobs.filter((j) => j.vehicle.id === vehicleId));
      })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load vehicle'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [vehicleId]);

  if (loading) return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;
  if (error || !vehicle) return <View style={styles.centered}><Text style={styles.errorText}>{error || 'Vehicle not found'}</Text></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.vehicleCard}>
        <Ionicons name="car-sport" size={32} color="#3b82f6" />
        <View style={styles.vehicleInfo}>
          <Text style={styles.regNo}>{vehicle.registrationNo}</Text>
          <Text style={styles.makeModel}>{vehicle.make} {vehicle.model}</Text>
          <Text style={styles.meta}>{[vehicle.year, vehicle.fuel, vehicle.type].filter(Boolean).join(' · ')}</Text>
          <Text style={styles.customer}>Customer: {vehicle.customerName}</Text>
        </View>
      </View>
      <Text style={styles.sectionTitle}>Service history</Text>
      {jobs.length === 0 ? <Text style={styles.empty}>No jobs recorded for this vehicle.</Text> : jobs.map((item) => (
        <View key={item.id} style={styles.jobCard}>
          <View style={styles.jobHeader}>
            <Text style={styles.jobNumber}>{item.jobNumber}</Text>
            <View style={[styles.stageBadge, { backgroundColor: item.stage === 'delivered' ? '#dcfce7' : item.stage === 'work_in_progress' ? '#fef3c7' : '#f1f5f9' }]}>
              <Text style={styles.stageText}>{item.stage.replace(/_/g, ' ')}</Text>
            </View>
          </View>
          <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString()}</Text>
          <Text style={styles.odometer}>Mileage: {item.odometerReading.toLocaleString()} km</Text>
          {item.complaints ? <Text style={styles.complaints}>{item.complaints}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { paddingBottom: 24 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { fontSize: 16, color: '#64748b' },
  vehicleCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', margin: 16, padding: 16, borderRadius: 12 },
  vehicleInfo: { marginLeft: 12, flex: 1 },
  regNo: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
  makeModel: { fontSize: 15, color: '#334155', marginTop: 2 },
  meta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  customer: { fontSize: 13, color: '#475569', marginTop: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginHorizontal: 16, marginBottom: 8 },
  empty: { marginHorizontal: 16, color: '#64748b' },
  jobCard: { backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 10, padding: 14, borderRadius: 12 },
  jobHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobNumber: { fontSize: 16, fontWeight: '600', color: '#1e293b' },
  stageBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  stageText: { fontSize: 12, color: '#334155', textTransform: 'capitalize' },
  date: { fontSize: 13, color: '#64748b', marginTop: 6 },
  odometer: { fontSize: 13, color: '#475569', marginTop: 2 },
  complaints: { fontSize: 14, color: '#334155', marginTop: 6 },
});
