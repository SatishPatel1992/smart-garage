import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { subscriptions as subscriptionsApi } from '../../api/client';
import type { SubscriptionAccessDto, SubscriptionPlanDto } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://autocare.sptechsolution.com').trim().replace(/\/$/, '');

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function SubscriptionScreen() {
  const { user, refreshSubscription } = useAuth();
  const [access, setAccess] = useState<SubscriptionAccessDto | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = user?.role === 'admin';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [current, catalogue] = await Promise.all([subscriptionsApi.current(), subscriptionsApi.plans()]);
      setAccess(current);
      setPlans(catalogue.plans);
      await refreshSubscription();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load subscription');
    } finally {
      setLoading(false);
    }
  }, [refreshSubscription]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const current = access?.subscription;
  const usage = access?.usage;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {loading ? <ActivityIndicator color="#2563eb" /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.kicker}>
          {access?.accessMode === 'read_only' ? 'Read-only' : current?.status === 'trialing' ? 'Trial active' : current ? 'Current plan' : 'No plan'}
        </Text>
        <Text style={styles.planName}>{current?.plan.name ?? 'Professional trial'}</Text>
        {current ? (
          <Text style={styles.meta}>
            {formatInr(current.billingCycle === 'annual' ? current.plan.annualPriceInr : current.plan.monthlyPriceInr)} / {current.billingCycle === 'annual' ? 'year' : 'month'}
            {' · '}until {formatDate(current.endsAt)}
          </Text>
        ) : (
          <Text style={styles.meta}>A 14-day Professional trial starts after garage onboarding.</Text>
        )}
        {access?.reason ? <Text style={styles.reason}>{access.reason}</Text> : null}
      </View>

      {usage ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Plan usage</Text>
          <Text style={styles.usageRow}>Users  {usage.users} / {usage.maxUsers ?? 'Unlimited'}</Text>
          <Text style={styles.usageRow}>Branches  {usage.branches} / {usage.maxBranches}</Text>
          <Text style={styles.usageRow}>Customers  Unlimited</Text>
          <Text style={styles.usageRow}>Vehicles  Unlimited</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Plans · INR, excluding GST</Text>
        {plans.map((plan) => (
          <View key={plan.code} style={[styles.planRow, current?.plan.code === plan.code && styles.planRowOn]}>
            <Text style={styles.planRowName}>{plan.name}{plan.recommended ? ' · Recommended' : ''}</Text>
            <Text style={styles.planRowPrice}>{formatInr(plan.monthlyPriceInr)}/month · {formatInr(plan.annualPriceInr)}/year</Text>
            <Text style={styles.planRowMeta}>{plan.maxUsers} users · {plan.maxBranches} branch{plan.maxBranches === 1 ? '' : 'es'}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Subscribe on the web</Text>
        <Text style={styles.meta}>
          In-app purchases are not enabled on the Android and iOS apps. Existing subscribers can sign in here. Garage owners should complete payment on the AutoCare website.
        </Text>
        {isAdmin ? (
          <TouchableOpacity style={styles.button} onPress={() => Linking.openURL(`${WEB_URL}/app/subscription`)}>
            <Text style={styles.buttonText}>Open subscription page</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.meta}>Ask a garage admin to manage the subscription.</Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  kicker: { fontSize: 12, fontWeight: '700', color: '#0f766e', textTransform: 'uppercase' },
  planName: { fontSize: 24, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  meta: { fontSize: 14, color: '#475569', marginTop: 6, lineHeight: 20 },
  reason: { marginTop: 8, color: '#9a3412', fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  usageRow: { fontSize: 15, color: '#1e293b', marginBottom: 6 },
  planRow: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, marginBottom: 8 },
  planRowOn: { borderColor: '#0f766e', backgroundColor: '#f0fdfa' },
  planRowName: { fontWeight: '700', color: '#0f172a' },
  planRowPrice: { color: '#0f766e', fontWeight: '700', marginTop: 4 },
  planRowMeta: { color: '#64748b', marginTop: 2 },
  button: { marginTop: 12, backgroundColor: '#2563eb', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: '#b91c1c', marginBottom: 12 },
});
