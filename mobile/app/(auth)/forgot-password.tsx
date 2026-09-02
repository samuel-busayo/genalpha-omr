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
import { router } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { Button, TextInput } from '@/components/ui';
import { useTheme } from '@/providers/ThemeProvider';
import { authenticationService } from '@/services/AuthenticationService';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
});

type FormData = z.infer<typeof schema>;

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const [sent, setSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { control, handleSubmit, formState: { errors }, getValues } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    setError(null);
    try {
      await authenticationService.forgotPassword(data.email);
      setSent(true);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setError(e.message ?? 'Failed to send reset email. Please try again.');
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
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={[styles.backText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
            ← Back to Sign In
          </Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            Reset Password
          </Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Enter your email address and we'll send you a password reset link.
          </Text>
        </View>

        {!sent ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
            {error && (
              <View style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}>
                <Text style={{ color: colors.onErrorContainer, fontFamily: FONT_FAMILY.regular }}>
                  {error}
                </Text>
              </View>
            )}

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, value, onBlur } }) => (
                <TextInput
                  label="EMAIL ADDRESS"
                  placeholder="teacher@school.edu"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  editable={!isLoading}
                  error={errors.email?.message}
                />
              )}
            />

            <Button
              label={isLoading ? 'Sending...' : 'Send Reset Link'}
              onPress={handleSubmit(onSubmit)}
              loading={isLoading}
              disabled={isLoading}
              style={styles.btn}
            />
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
            <View style={[styles.successIcon, { backgroundColor: colors.primaryContainer }]}>
              <Text style={{ fontSize: 32 }}>✉️</Text>
            </View>
            <Text style={[styles.successTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
              Check your email
            </Text>
            <Text style={[styles.successDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              We sent a password reset link to{' '}
              <Text style={{ color: colors.primary }}>{getValues('email')}</Text>.
              Check your inbox and follow the instructions.
            </Text>
            <Button
              label="Back to Sign In"
              onPress={() => router.replace('/(auth)/login')}
              style={styles.btn}
            />
          </View>
        )}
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
    alignItems: 'center',
  },
  errorBanner: {
    borderRadius: 8,
    padding: 12,
    width: '100%',
  },
  btn: { width: '100%', marginTop: 8 },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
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
