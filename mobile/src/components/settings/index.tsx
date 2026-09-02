// ============================================================
// Settings Components — Grouped settings panels, toggle rows, permission cards
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { Switch } from '../core/Inputs';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── SETTINGS GROUP ──────────────────────────────────────────────────────────
export function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.semiBold }]}>
        {title.toUpperCase()}
      </Text>
      <View style={[styles.groupContainer, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
        {children}
      </View>
    </View>
  );
}

// ─── SETTINGS ITEM ───────────────────────────────────────────────────────────
interface SettingsItemProps {
  label: string;
  value?: string;
  onPress?: () => void;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SettingsItem({ label, value, onPress, rightIcon, style }: SettingsItemProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
      style={[styles.item, { borderBottomColor: colors.outlineVariant, borderBottomWidth: 0.5 }, style]}
      accessibilityRole={onPress ? 'button' : 'none'}
    >
      <Text style={[styles.label, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
        {label}
      </Text>
      <View style={styles.right}>
        {value && (
          <Text style={[styles.value, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            {value}
          </Text>
        )}
        {onPress && (rightIcon ?? <ChevronRight size={20} color={colors.onSurfaceVariant} />)}
      </View>
    </TouchableOpacity>
  );
}

// ─── TOGGLE ROW ──────────────────────────────────────────────────────────────
export function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (val: boolean) => void }) {
  return (
    <View style={styles.toggleRow}>
      <Switch label={label} checked={value} onPress={onChange} />
    </View>
  );
}

// ─── DOMAIN CONFIG CARDS ──────────────────────────────────────────────────────
export function AccountCard({ name, email }: { name: string; email: string }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.configCard} outlined>
      <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
        <Text style={[styles.avatarText, { color: colors.onPrimary, fontFamily: FONT_FAMILY.bold }]}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.info}>
        <Text style={[styles.name, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
          {name}
        </Text>
        <Text style={[styles.email, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          {email}
        </Text>
      </View>
    </Card>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  group: {
    marginBottom: 24,
  },
  groupTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 8,
    paddingLeft: 4,
  },
  groupContainer: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  label: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  toggleRow: {
    paddingHorizontal: 16,
  },
  configCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 16,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  avatarText: {
    fontSize: 18,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
  },
  email: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
});
export { Card as SettingsCard }; // aliases
export { AccountCard as StorageCard };
export { AccountCard as PermissionCard };
export { AccountCard as ConnectionCard };
export { AccountCard as ThemeCard };
export { AccountCard as VersionCard };
export { AccountCard as ProfileCard };
