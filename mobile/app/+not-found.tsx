import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Link, Stack } from 'expo-router';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';

export default function NotFoundScreen() {
  const { colors } = useTheme();

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.onSurface, fontSize: TYPOGRAPHY.headlineSmall.fontSize, fontWeight: TYPOGRAPHY.headlineSmall.fontWeight }]}>
          Screen Doesn't Exist
        </Text>
        <Link href="/" style={styles.link}>
          <Text style={{ color: colors.primary, fontSize: TYPOGRAPHY.bodyLarge.fontSize }}>
            Go to home screen
          </Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    marginBottom: 16,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
});
