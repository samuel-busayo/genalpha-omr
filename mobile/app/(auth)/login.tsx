import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Animated,
  Modal,
  Pressable,
} from 'react-native';
import { router } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { Button, TextInput, PasswordInput } from '@/components/ui';
import { useTheme } from '@/providers/ThemeProvider';
import { useAuth } from '@/hooks/useAuth';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useBiometric } from '@/hooks/useBiometric';
import { secureStorage } from '@/storage/secureStorage';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { LoginMode, MarkerIdentity } from '@/types/auth';

// ── Validation schemas ─────────────────────────────────────────────────────────
const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
});

const markerSchema = z.object({
  markerName: z.string().min(2, 'Marker name must be at least 2 characters'),
  markerId: z.string().optional(),
});

type LoginFormData = z.infer<typeof loginSchema>;
type MarkerFormData = z.infer<typeof markerSchema>;

// ── Shake animation hook ───────────────────────────────────────────────────────
function useShake() {
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const shake = useCallback(() => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);
  return { shakeAnim, shake };
}

export default function LoginScreen() {
  const { colors } = useTheme();
  const { login, isLoading, error, clearError } = useAuth();
  const { isOffline } = useConnectivity();
  const { isAvailable: isBiometricAvailable, isEnabled: isBiometricEnabled, isEnrolled, authenticate } = useBiometric();
  const { shakeAnim, shake } = useShake();

  const [loginMode, setLoginMode] = useState<LoginMode>('teacher');
  const [showMarkerModal, setShowMarkerModal] = useState(false);
  const [pendingTokens, setPendingTokens] = useState<{ email: string; password: string } | null>(null);

  // Login form
  const {
    control,
    handleSubmit,
    formState: { errors },
    setValue,
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  // Marker identity form (for shared marker mode)
  const {
    control: markerControl,
    handleSubmit: handleMarkerSubmit,
    formState: { errors: markerErrors },
    reset: resetMarker,
  } = useForm<MarkerFormData>({
    resolver: zodResolver(markerSchema),
    defaultValues: { markerName: '', markerId: '' },
  });

  // Restore remembered email on mount
  React.useEffect(() => {
    (async () => {
      const remembered = await secureStorage.getRememberedEmail();
      if (remembered) setValue('email', remembered);
    })();
  }, [setValue]);

  const handleError = useCallback((err: unknown) => {
    shake();
    console.warn(err);
  }, [shake]);

  const onSubmit = useCallback(
    async (data: LoginFormData) => {
      clearError();
      if (loginMode === 'shared_marker') {
        // Store credentials temporarily; show marker modal after this
        setPendingTokens({ email: data.email, password: data.password });
        setShowMarkerModal(true);
        return;
      }

      try {
        if (data.rememberMe) {
          await secureStorage.setRememberMe(true);
          await secureStorage.setRememberedEmail(data.email);
        } else {
          await secureStorage.setRememberMe(false);
          await secureStorage.clearRememberedEmail();
        }
        await login(data.email, data.password, 'teacher');
      } catch (err) {
        handleError(err);
      }
    },
    [loginMode, login, clearError, handleError],
  );

  const onMarkerSubmit = useCallback(
    async (markerData: MarkerFormData) => {
      if (!pendingTokens) return;
      setShowMarkerModal(false);

      const deviceId = await secureStorage.getDeviceUuid() ?? 'unknown';
      const markerIdentity: MarkerIdentity = {
        markerName: markerData.markerName,
        markerId: markerData.markerId || null,
        deviceId,
        loginAt: Date.now(),
      };

      try {
        await login(pendingTokens.email, pendingTokens.password, 'shared_marker', {
          markerIdentity,
        });
      } catch (err) {
        handleError(err);
      } finally {
        setPendingTokens(null);
        resetMarker();
      }
    },
    [pendingTokens, login, handleError, resetMarker],
  );

  const handleBiometricLogin = useCallback(async () => {
    const success = await authenticate('Sign in to GenAlpha OMR');
    if (success) {
      // Biometric success: we already have tokens from previous session
      // The AuthGuard will redirect once isAuthenticated is true
    } else {
      shake();
    }
  }, [authenticate, shake]);

  const showBiometricButton = isBiometricAvailable && isEnrolled && isBiometricEnabled;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Offline Banner */}
      {isOffline && (
        <View style={[styles.offlineBanner, { backgroundColor: colors.errorContainer }]}>
          <Text style={[styles.offlineText, { color: colors.onErrorContainer }]}>
            ⚠ You are offline. Please connect to continue.
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Logo & Header ── */}
        <View style={styles.headerSection}>
          <View style={[styles.logoContainer, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.logoText, { color: colors.primary }]}>GA</Text>
          </View>
          <Text style={[styles.appName, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            GenAlpha OMR
          </Text>
          <Text style={[styles.tagline, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Examiner Portal
          </Text>
        </View>

        {/* ── Mode Toggle ── */}
        <View style={[styles.modeToggle, { backgroundColor: colors.surfaceVariant, borderRadius: 12 }]}>
          {(['teacher', 'shared_marker'] as LoginMode[]).map((mode) => {
            const isActive = loginMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                style={[
                  styles.modeTab,
                  isActive && [styles.modeTabActive, { backgroundColor: colors.primary }],
                ]}
                onPress={() => setLoginMode(mode)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    { color: isActive ? colors.onPrimary : colors.onSurfaceVariant },
                    { fontFamily: FONT_FAMILY.medium },
                  ]}
                >
                  {mode === 'teacher' ? 'Teacher Login' : 'Shared Marker'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Form Card ── */}
        <Animated.View
          style={[
            styles.formCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
            { transform: [{ translateX: shakeAnim }] },
          ]}
        >
          {/* Global error */}
          {error && (
            <View style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}>
              <Text style={[styles.errorText, { color: colors.onErrorContainer }]}>
                {error}
              </Text>
            </View>
          )}

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, value, onBlur } }) => (
              <TextInput
                label={loginMode === 'teacher' ? 'EMAIL ADDRESS' : 'SHARED EMAIL'}
                placeholder={loginMode === 'teacher' ? 'teacher@school.edu' : 'shared@school.edu'}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                editable={!isLoading}
                error={errors.email?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, value, onBlur } }) => (
              <PasswordInput
                label="PASSWORD"
                placeholder="••••••••"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                editable={!isLoading}
                error={errors.password?.message}
              />
            )}
          />

          {/* Remember Me + Forgot Password */}
          <View style={styles.rememberRow}>
            <Controller
              control={control}
              name="rememberMe"
              render={({ field: { value, onChange } }) => (
                <TouchableOpacity
                  style={styles.rememberMe}
                  onPress={() => onChange(!value)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: value }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: value ? colors.primary : colors.outline,
                        backgroundColor: value ? colors.primary : 'transparent',
                      },
                    ]}
                  >
                    {value && (
                      <Text style={{ color: colors.onPrimary, fontSize: 10, lineHeight: 14 }}>✓</Text>
                    )}
                  </View>
                  <Text style={[styles.rememberText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                    Remember me
                  </Text>
                </TouchableOpacity>
              )}
            />

            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              accessibilityRole="button"
            >
              <Text style={[styles.forgotText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                Forgot password?
              </Text>
            </TouchableOpacity>
          </View>

          {/* Submit Button */}
          <Button
            label={isLoading ? 'Signing in...' : 'Sign In'}
            onPress={handleSubmit(onSubmit)}
            loading={isLoading}
            disabled={isLoading}
            style={styles.submitBtn}
          />

          {/* Biometric Login */}
          {showBiometricButton && (
            <TouchableOpacity
              style={[styles.biometricBtn, { borderColor: colors.outline }]}
              onPress={handleBiometricLogin}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel="Sign in with biometrics"
            >
              <Text style={[styles.biometricText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                🔒 Sign in with Biometrics
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>

        {/* ── Footer ── */}
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Need support or system access?
          </Text>
          <Button
            label="Contact IT Administrator"
            variant="outlined"
            style={styles.supportBtn}
          />
        </View>
      </ScrollView>

      {/* ── Shared Marker Identity Modal ── */}
      <Modal
        visible={showMarkerModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowMarkerModal(false);
          setPendingTokens(null);
        }}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => {
            setShowMarkerModal(false);
            setPendingTokens(null);
          }}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.outline }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
              Marker Identity
            </Text>
            <Text style={[styles.modalDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Enter your name and optional marker ID to identify your marking session.
            </Text>

            <Controller
              control={markerControl}
              name="markerName"
              render={({ field: { onChange, value, onBlur } }) => (
                <TextInput
                  label="YOUR NAME"
                  placeholder="e.g. Samuel Babatunde"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={markerErrors.markerName?.message}
                />
              )}
            />
            <Controller
              control={markerControl}
              name="markerId"
              render={({ field: { onChange, value, onBlur } }) => (
                <TextInput
                  label="MARKER ID (OPTIONAL)"
                  placeholder="e.g. MRK-001"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="characters"
                />
              )}
            />

            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outlined"
                onPress={() => {
                  setShowMarkerModal(false);
                  setPendingTokens(null);
                }}
                style={styles.modalBtn}
              />
              <Button
                label="Continue"
                onPress={handleMarkerSubmit(onMarkerSubmit)}
                loading={isLoading}
                style={styles.modalBtn}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  offlineBanner: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  offlineText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoContainer: {
    width: 72,
    height: 72,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  logoText: {
    fontSize: 28,
    fontWeight: '700',
  },
  appName: {
    fontSize: TYPOGRAPHY.headlineMedium.fontSize,
    fontWeight: '700',
    marginBottom: 4,
  },
  tagline: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  modeToggle: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 20,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeTabActive: {},
  modeTabText: {
    fontSize: TYPOGRAPHY.labelMedium.fontSize,
    fontWeight: '600',
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    gap: 4,
    marginBottom: 24,
  },
  errorBanner: {
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  errorText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
  },
  rememberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 12,
  },
  rememberMe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rememberText: {
    fontSize: TYPOGRAPHY.labelMedium.fontSize,
  },
  forgotText: {
    fontSize: TYPOGRAPHY.labelMedium.fontSize,
  },
  submitBtn: {
    width: '100%',
    marginTop: 4,
  },
  biometricBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  biometricText: {
    fontSize: TYPOGRAPHY.labelMedium.fontSize,
  },
  footer: {
    alignItems: 'center',
    gap: 8,
  },
  footerText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
  },
  supportBtn: {
    width: '100%',
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    gap: 4,
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    fontWeight: '600',
    marginBottom: 4,
  },
  modalDesc: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginBottom: 12,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  modalBtn: {
    flex: 1,
  },
});
