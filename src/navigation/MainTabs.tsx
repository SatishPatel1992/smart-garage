import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import DashboardScreen from '../screens/DashboardScreen';
import JobsStack from './JobsStack';
import BillingScreen from '../screens/billing/BillingScreen';
import MoreStack from './MoreStack';
import { useAuth } from '../context/AuthContext';
import { canAccess } from '../utils/roleAccess';

export type MainTabParamList = {
  Dashboard: undefined;
  Jobs: undefined | { screen: 'JobDetail'; params: { jobId: string } };
  Billing: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export default function MainTabs() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const webBottomInset = Math.max(insets.bottom, 34);
  const showJobs = canAccess(user?.role, 'jobs');
  const showBilling = canAccess(user?.role, 'billing');
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#3b82f6',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopColor: '#e2e8f0',
          ...(Platform.OS === 'web'
            ? {
                height: 56 + webBottomInset,
                paddingBottom: webBottomInset,
              }
            : {}),
        },
        tabBarLabelStyle: { fontSize: 12 },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size} color={color} />
          ),
        }}
      />
      {showJobs ? (
      <Tab.Screen
        name="Jobs"
        component={JobsStack}
        options={{
          tabBarLabel: 'Jobs',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list-outline" size={size} color={color} />
          ),
        }}
      />
      ) : null}
      {showBilling ? (
      <Tab.Screen
        name="Billing"
        component={BillingScreen}
        options={{
          tabBarLabel: 'Billing',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="receipt-outline" size={size} color={color} />
          ),
        }}
      />
      ) : null}
      <Tab.Screen
        name="More"
        component={MoreStack}
        options={{
          tabBarLabel: 'More',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="ellipsis-horizontal-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
