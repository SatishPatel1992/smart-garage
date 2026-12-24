import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '../navigation/MoreStack';
import { useAuth } from '../context/AuthContext';

type MoreNav = NativeStackNavigationProp<MoreStackParamList, 'MoreMenu'>;

type Props = { navigation: MoreNav };

type MenuKey = 'Profile' | 'Settings' | 'Subscription' | 'Customers' | 'ServiceReminders' | 'Estimates' | 'Inventory' | 'Payments' | 'Reports' | 'Users';

const MENU_ITEMS: { key: MenuKey; label: string; icon: string; fr: string; adminOnly?: boolean }[] = [
  { key: 'Profile', label: 'Profile', icon: 'person-outline', fr: 'Account and log out' },
  { key: 'Subscription', label: 'Subscription', icon: 'card-outline', fr: 'Plan, trial, usage, and billing' },
  { key: 'Settings', label: 'Settings', icon: 'settings-outline', fr: 'Organization, tax, estimates, inventory' },
  { key: 'Customers', label: 'Customers & CRM', icon: 'people-outline', fr: 'Customer list and vehicle history' },
  { key: 'ServiceReminders', label: 'Service reminders', icon: 'notifications-outline', fr: 'Oil, service and other due dates' },
  { key: 'Estimates', label: 'Estimates & Approval', icon: 'document-text-outline', fr: 'FR-040–043' },
  { key: 'Inventory', label: 'Inventory', icon: 'cube-outline', fr: 'FR-050–053' },
  { key: 'Payments', label: 'Payments', icon: 'card-outline', fr: 'FR-070–072' },
  { key: 'Reports', label: 'Reports & Analytics', icon: 'bar-chart-outline', fr: 'FR-080–082' },
  { key: 'Users', label: 'Users & roles', icon: 'person-add-outline', fr: 'Create user, admin / advisor / mechanic / accounts', adminOnly: true },
];

export default function MoreScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [confirmLogout, setConfirmLogout] = useState(false);
  const topPadding = Math.max(insets.top, 16) + 8;
  const bottomPadding = Math.max(insets.bottom, 12) + 72;
  const visibleItems = MENU_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingTop: topPadding, paddingBottom: bottomPadding }]}>
      <Text style={styles.subtitle}>Job cards, estimates, billing, payments & reports</Text>
      {visibleItems.map((item) => (
        <TouchableOpacity
          key={item.key}
          style={styles.menuCard}
          onPress={() => navigation.navigate(item.key)}
          activeOpacity={0.7}
        >
          <View style={styles.menuIcon}>
            <Ionicons name={item.icon as any} size={24} color="#3b82f6" />
          </View>
          <View style={styles.menuText}>
            <Text style={styles.menuLabel}>{item.label}</Text>
            <Text style={styles.menuFr}>{item.fr}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
        </TouchableOpacity>
      ))}
      {confirmLogout ? (
        <View style={styles.logoutConfirm}>
          <Text style={styles.logoutConfirmText}>Log out of AutoCare?</Text>
          <View style={styles.logoutConfirmActions}>
            <TouchableOpacity style={styles.logoutCancel} onPress={() => setConfirmLogout(false)} activeOpacity={0.7}>
              <Text style={styles.logoutCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutConfirmBtn} onPress={logout} activeOpacity={0.7}>
              <Text style={styles.logoutConfirmBtnText}>Log out</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.logoutRow} onPress={() => setConfirmLogout(true)} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={24} color="#dc2626" />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 16,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  menuIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuText: { flex: 1 },
  menuLabel: { fontSize: 16, fontWeight: '600', color: '#1e293b' },
  menuFr: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  logoutText: { fontSize: 16, fontWeight: '600', color: '#dc2626' },
  logoutConfirm: {
    marginTop: 24,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
  },
  logoutConfirmText: { fontSize: 16, fontWeight: '600', color: '#1e293b', textAlign: 'center', marginBottom: 12 },
  logoutConfirmActions: { flexDirection: 'row', gap: 10 },
  logoutCancel: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10, backgroundColor: '#f1f5f9' },
  logoutCancelText: { fontSize: 15, fontWeight: '600', color: '#334155' },
  logoutConfirmBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10, backgroundColor: '#dc2626' },
  logoutConfirmBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
