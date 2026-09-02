import React from 'react';
import { Stack } from 'expo-router';
import { GuestGuard } from '@/components/guards';

export default function AuthLayout() {
  return (
    <GuestGuard>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="forgot-password" options={{ title: 'Forgot Password' }} />
        <Stack.Screen name="reset-password" options={{ title: 'Reset Password' }} />
      </Stack>
    </GuestGuard>
  );
}
