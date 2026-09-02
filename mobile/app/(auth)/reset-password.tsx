import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { Button, PasswordInput } from '@/components/ui';
import { useTheme } from '@/providers/ThemeProvider';
import { authenticationService } from '@/services/AuthenticationService';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

const schema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormData = z.infer<typeof schema>;

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (data: FormData) => {
    if (!token) {
      setError('Invalid or missing reset token. Please request a new reset link.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      await authenticationService.resetPassword(token, data.newPassword);
      setSuccess(true);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setError(e.message ?? 'Password reset failed. The link may have expired.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.replace('/(auth)/login')} style={styles.backBtn}>
          <Text style={[styles.backText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
            ← Back to Sign In
          </Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            Create New Password
          </Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Your password must be at least 8 characters.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
          {!success ? (
            <>
              {error && (
                <View style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}>
                  <Text style={{ color: colors.onErrorContainer, fontFamily: FONT_FAMILY.regular }}>
                    {error}
                  </Text>
                </View>
              )}

              <Controller
                control={control}
                name="newPassword"
                render={({ field: { onChange, value, onBlur } }) => (
                  <PasswordInput
                    label="NEW PASSWORD"
                    placeholder="Minimum 8 characters"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    editable={!isLoading}
                    error={errors.newPassword?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="confirmPassword"
                render={({ field: { onChange, value, onBlur } }) => (
                  <PasswordInput
                    label="CONFIRM PASSWORD"
                    placeholder="Repeat password"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    editable={!isLoading}
                    error={errors.confirmPassword?.message}
                  />
                )}
              />

              <Button
                label={isLoading ? 'Resetting...' : 'Reset Password'}
                onPress={handleSubmit(onSubmit)}
                loading={isLoading}
                disabled={isLoading}
                style={styles.btn}
              />
            </>
          ) : (
            <>
              <View style={[styles.successIcon, { backgroundColor: colors.primaryContainer }]}>
                <Text style={{ fontSize: 32 }}>✅</Text>
              </View>
              <Text style={[styles.successTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                Password Reset Successful
              </Text>
              <Text style={[styles.successDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Your password has been updated. You can now sign in with your new password.
              </Text>
              <Button
                label="Sign In"
                onPress={() => router.replace('/(auth)/login')}
                style={styles.btn}
              />
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  backBtn: { marginBottom: 24 },
  backText: { fontSize: TYPOGRAPHY.labelMedium.fontSize },
  header: { marginBottom: 24 },
  title: { fontSize: TYPOGRAPHY.headlineSmall.fontSize, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: TYPOGRAPHY.bodyMedium.fontSize, lineHeight: 22 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    gap: 8,
  },
  errorBanner: {
    borderRadius: 8,
    padding: 12,
  },
  btn: { width: '100%', marginTop: 8 },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    alignSelf: 'center',
  },
  successTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  successDesc: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
});
