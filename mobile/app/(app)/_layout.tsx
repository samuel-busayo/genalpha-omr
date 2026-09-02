import React, { useEffect } from 'react';
import { Tabs } from 'expo-router';
import { Home, Camera, RefreshCw, Settings } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { AuthGuard, SessionGuard } from '@/components/guards';
import { useConnectivityStore } from '@/store/connectivityStore';

export default function AppLayout() {
  const { colors } = useTheme();
  const { startListening, stopListening } = useConnectivityStore();

  // Start connectivity monitoring when authenticated app is active
  useEffect(() => {
    startListening();
    return () => stopListening();
  }, [startListening, stopListening]);

  return (
    <AuthGuard>
      <SessionGuard>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.onSurfaceVariant,
            tabBarStyle: {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              height: 60,
              paddingBottom: 8,
              paddingTop: 8,
            },
          }}
        >
          <Tabs.Screen
            name="dashboard"
            options={{
              title: 'Dashboard',
              tabBarLabel: 'Home',
              tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="scanner"
            options={{
              title: 'OMR Scanner',
              tabBarLabel: 'Scan',
              tabBarIcon: ({ color, size }) => <Camera color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="sync"
            options={{
              title: 'Sync Center',
              tabBarLabel: 'Sync',
              tabBarIcon: ({ color, size }) => <RefreshCw color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: 'Settings',
              tabBarLabel: 'Settings',
              tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
            }}
          />
        </Tabs>
      </SessionGuard>
    </AuthGuard>
  );
}
