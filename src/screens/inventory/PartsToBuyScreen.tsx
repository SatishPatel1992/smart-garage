import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { parts as partsApi } from '../../api/client';
import type { JobPartNeedsDto } from '../../api/client';

export default function PartsToBuyScreen() {
  const [needs, setNeeds] = useState<JobPartNeedsDto | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      partsApi.jobNeeds()
        .then(setNeeds)
        .catch(() => setNeeds(null))
        .finally(() => setLoading(false));
    }, []),
  );

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color="#3b82f6" /></View>;
  }

  if (!needs?.inventoryTrackingEnabled) {
    return (
      <View style={styles.centered}>
        <Text style={styles.empty}>Turn on shelf stock in Settings to see parts that approved jobs still need.</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={needs.buyList}
      keyExtractor={(item) => item.name}
      ListHeaderComponent={<Text style={styles.hint}>Shelf stock is used first. One vendor can supply parts for several cars together.</Text>}
      ListEmptyComponent={<Text style={styles.empty}>No approved job is waiting for parts.</Text>}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={styles.title}>{item.name}</Text>
          <Text style={styles.meta}>Buy {item.toBuy}</Text>
          <Text style={styles.meta}>{item.jobs.map((job) => `${job.jobNumber} (${job.quantity})`).join(', ')}</Text>
          {item.vendorName ? <Text style={styles.meta}>Usual vendor: {item.vendorName}</Text> : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f1f5f9' },
  hint: { fontSize: 14, color: '#475569', marginBottom: 12 },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 24 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#475569', marginTop: 4 },
});
