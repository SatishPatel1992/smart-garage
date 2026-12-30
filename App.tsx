import React from 'react';
import { ActivityIndicator, View } from 'react-native';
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
