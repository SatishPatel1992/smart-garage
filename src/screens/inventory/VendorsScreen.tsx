import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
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

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={vendors}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.empty}>No suppliers yet. Add them from the web app or create a purchase from stock.</Text>}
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
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#f1f5f9' },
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
});
