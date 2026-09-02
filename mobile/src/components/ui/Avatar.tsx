import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS } from '@/theme';

interface AvatarProps {
  name: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function Avatar({ name, size = 40, style }: AvatarProps) {
  const { colors } = useTheme();

  const getInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const initials = getInitials(name);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: RADIUS.full,
          backgroundColor: colors.primaryContainer,
        },
        style,
      ]}
      accessibilityLabel={`Avatar of ${name}`}
      accessibilityRole="image"
    >
      <Text
        style={[
          styles.text,
          {
            color: colors.onPrimaryContainer,
            fontSize: size * 0.4,
            fontWeight: '600',
          },
        ]}
      >
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
