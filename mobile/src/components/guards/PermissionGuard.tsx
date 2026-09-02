import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { usePermissionStore } from '@/store/permissionStore';
import { useTheme } from '@/providers/ThemeProvider';
import { Button } from '@/components/ui';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { AppPermission } from '@/types/auth';

interface PermissionGuardProps {
  permission: AppPermission;
  children: React.ReactNode;
  title?: string;
  description?: string;
}

/**
 * PermissionGuard — Only renders children when the required permission is granted.
 * Shows a permission request UI otherwise.
 */
export function PermissionGuard({
  permission,
  children,
  title,
  description,
}: PermissionGuardProps) {
  const { permissions, request, openSettings } = usePermissionStore();
  const { colors } = useTheme();
  const status = permissions[permission] ?? 'undetermined';

  if (status === 'granted') {
    return <>{children}</>;
  }

  const permissionTitle = title ?? `${permission.charAt(0).toUpperCase() + permission.slice(1)} Required`;
  const permissionDesc = description ?? `Please grant ${permission} access to continue.`;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.onBackground, fontFamily: FONT_FAMILY.semiBold }]}>
        {permissionTitle}
      </Text>
      <Text style={[styles.desc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {permissionDesc}
      </Text>
      {status === 'undetermined' ? (
        <Button label="Grant Permission" onPress={() => request(permission)} style={styles.btn} />
      ) : (
        <Button label="Open Settings" variant="outlined" onPress={openSettings} style={styles.btn} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  title: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    textAlign: 'center',
    marginBottom: 12,
  },
  desc: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    textAlign: 'center',
    marginBottom: 24,
  },
  btn: {
    width: 220,
  },
});
