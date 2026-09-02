import React from 'react';
import { View, StyleSheet, Text, ScrollView, Switch } from 'react-native';

import { PageHeader, Card, Button, Divider } from '@/components/ui';
import { useTheme } from '@/providers/ThemeProvider';
import { useAuth } from '@/hooks/useAuth';
import { useSession } from '@/hooks/useSession';
import { useBiometric } from '@/hooks/useBiometric';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useDeviceStore } from '@/store/deviceStore';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

function InfoRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
      <Text style={[styles.infoValue, { color: valueColor ?? colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
        {value}
      </Text>
    </View>
  );
}

export default function SettingsScreen() {
  const { colors, schoolName } = useTheme();
  const { logout, isLoading } = useAuth();
  const { session, loginMode, sessionAgeHours, expiresInMinutes } = useSession();
  const { isAvailable: biometricAvailable, isEnrolled, isEnabled: biometricEnabled, setEnabled: setBiometricEnabled } = useBiometric();
  const { isOnline, networkType, latencyMs } = useConnectivity();
  const { device } = useDeviceStore();

  const truncatedUuid = device?.uuid
    ? `${device.uuid.slice(0, 8)}...${device.uuid.slice(-8)}`
    : 'Initialising...';

  const sessionAgeStr = sessionAgeHours !== null
    ? sessionAgeHours < 1
      ? 'Less than 1 hour ago'
      : `${Math.floor(sessionAgeHours)} hour${sessionAgeHours >= 2 ? 's' : ''} ago`
    : 'Unknown';

  const expiryStr = expiresInMinutes !== null
    ? expiresInMinutes < 1
      ? 'Expiring soon (will auto-refresh)'
      : `${Math.round(expiresInMinutes)} minutes`
    : 'Unknown';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.content}>
        <PageHeader title="Settings" subtitle="Manage your examiner session and preferences" />

        {/* ── Examiner Profile ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Examiner Profile
          </Text>
          <Divider style={{ marginBottom: 12 }} />
          <InfoRow label="NAME" value={session?.fullName ?? 'Unknown'} />
          <InfoRow label="EMAIL" value={session?.email ?? 'Unknown'} />
          <InfoRow
            label="ROLE"
            value={session?.role?.toUpperCase() ?? 'UNKNOWN'}
            valueColor={colors.primary}
          />
          <InfoRow
            label="LOGIN MODE"
            value={loginMode === 'shared_marker' ? 'Shared Marker' : 'Teacher Login'}
          />
        </Card>

        {/* ── Institution ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Institution
          </Text>
          <Divider style={{ marginBottom: 12 }} />
          <InfoRow label="SCHOOL" value={schoolName ?? 'Not linked'} />
          <InfoRow label="TENANT ID" value={session?.tenantId ? `${session.tenantId.slice(0, 12)}...` : 'N/A'} />
        </Card>

        {/* ── Session ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Session
          </Text>
          <Divider style={{ marginBottom: 12 }} />
          <InfoRow label="LOGGED IN" value={sessionAgeStr} />
          <InfoRow label="TOKEN EXPIRES" value={expiryStr} />
        </Card>

        {/* ── Device ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Device
          </Text>
          <Divider style={{ marginBottom: 12 }} />
          <InfoRow label="DEVICE ID" value={truncatedUuid} />
          <InfoRow label="MODEL" value={device?.model ?? 'Unknown'} />
          <InfoRow label="OS" value={device ? `${device.os} ${device.os_version}` : 'Unknown'} />
          <InfoRow label="APP VERSION" value={device?.app_version ?? 'Unknown'} />
        </Card>

        {/* ── Connectivity ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Connectivity
          </Text>
          <Divider style={{ marginBottom: 12 }} />
          <InfoRow
            label="STATUS"
            value={isOnline ? 'Online' : 'Offline'}
            valueColor={isOnline ? colors.primary : colors.error}
          />
          <InfoRow label="NETWORK TYPE" value={networkType.toUpperCase()} />
          {latencyMs !== null && (
            <InfoRow label="LATENCY" value={`${latencyMs}ms`} />
          )}
        </Card>

        {/* ── Biometric ── */}
        {biometricAvailable && isEnrolled && (
          <Card style={styles.card} outlined>
            <View style={styles.biometricRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                  Biometric Login
                </Text>
                <Text style={[{ color: colors.onSurfaceVariant, fontSize: TYPOGRAPHY.bodySmall.fontSize, fontFamily: FONT_FAMILY.regular }]}>
                  Use fingerprint or Face ID to sign in
                </Text>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={(val) => setBiometricEnabled(val)}
                trackColor={{ false: colors.surfaceVariant, true: colors.primaryContainer }}
                thumbColor={biometricEnabled ? colors.primary : colors.onSurfaceVariant}
              />
            </View>
          </Card>
        )}

        {/* ── Sign Out ── */}
        <Card style={styles.card} outlined>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Sign Out
          </Text>
          <Text style={[styles.signOutDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Logging out clears cached tokens, local sessions, and reverts theme branding to GenAlpha brand defaults.
          </Text>
          <Button
            label={isLoading ? 'Signing out...' : 'Sign Out'}
            onPress={logout}
            loading={isLoading}
            disabled={isLoading}
            variant="outlined"
            style={[styles.logoutBtn, { borderColor: colors.error }]}
            labelStyle={{ color: colors.error }}
          />
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  card: { padding: 16, marginBottom: 16 },
  sectionTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    fontWeight: '600',
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    flex: 1,
  },
  infoValue: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    flex: 2,
    textAlign: 'right',
  },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  signOutDesc: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    lineHeight: 20,
    marginBottom: 16,
  },
  logoutBtn: { width: '100%' },
});
