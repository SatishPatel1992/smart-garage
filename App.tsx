import React from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { SettingsProvider } from './src/context/SettingsContext';
import { BranchProvider, useBranch } from './src/context/BranchContext';
import LoginScreen from './src/screens/LoginScreen';
import MainTabs from './src/navigation/MainTabs';
import SubscriptionScreen from './src/screens/settings/SubscriptionScreen';
import type { RootStackParamList } from './src/navigation/types';
import PublicInvoiceScreen from './src/screens/PublicInvoiceScreen';
import PublicEstimateScreen from './src/screens/PublicEstimateScreen';

export type { RootStackParamList };

const Stack = createNativeStackNavigator<RootStackParamList>();

function portalCanUse(subscription: { canUse?: boolean; active?: boolean } | null): boolean {
  if (!subscription) return false;
  if (typeof subscription.canUse === 'boolean') return subscription.canUse;
  return subscription.active === true;
}

function RootNavigator() {
  const { isAuthenticated, isLoading, subscription, subscriptionLoading } = useAuth();
  const { ready } = useBranch();
  const publicInvoiceMatch = Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.pathname.match(/^\/public\/invoice\/([^/]+)\/?$/)
    : null;
  const publicEstimateMatch = Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.pathname.match(/^\/public\/estimate\/([^/]+)\/?$/)
    : null;
  if (publicInvoiceMatch) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="PublicInvoice"
          component={PublicInvoiceScreen}
          initialParams={{ invoiceId: decodeURIComponent(publicInvoiceMatch[1]) }}
        />
      </Stack.Navigator>
    );
  }
  if (publicEstimateMatch) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="PublicEstimate"
          component={PublicEstimateScreen}
          initialParams={{ estimateId: decodeURIComponent(publicEstimateMatch[1]) }}
        />
      </Stack.Navigator>
    );
  }
  if (isLoading || (isAuthenticated && (subscriptionLoading || !ready))) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a' }}>
        <ActivityIndicator color="#ffffff" />
      </View>
    );
  }
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {isAuthenticated ? (
        portalCanUse(subscription) ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <Stack.Screen
            name="Subscription"
            component={SubscriptionScreen}
            options={{ headerShown: true, title: 'Subscription' }}
          />
        )
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SettingsProvider>
        <BranchProvider>
        <NavigationContainer
          linking={{
            prefixes: [typeof window !== 'undefined' ? window.location.origin : 'https://autocare.sptechsolution.com'],
            config: {
              screens: {
                PublicInvoice: 'public/invoice/:invoiceId',
                PublicEstimate: 'public/estimate/:estimateId',
                Login: 'login',
                Main: 'app',
                Subscription: 'subscription',
              },
            },
          }}
          documentTitle={{
            enabled: true,
            formatter: () => 'Autocare',
          }}
        >
          <StatusBar style="dark" />
          <RootNavigator />
        </NavigationContainer>
        </BranchProvider>
        </SettingsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
