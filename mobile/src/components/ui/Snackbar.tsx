import React, { useEffect, useRef } from 'react';
import { Text, StyleSheet, Animated, View } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY } from '@/theme';
import { Button } from './Button';

interface SnackbarProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  duration?: number;
}

export function Snackbar({
  visible,
  message,
  actionLabel,
  onAction,
  onDismiss,
  duration = 4000,
}: SnackbarProps) {
  const { colors } = useTheme();

  // Animations
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      if (duration > 0) {
        const timer = setTimeout(() => {
          handleDismiss();
        }, duration);
        return () => clearTimeout(timer);
      }
    } else {
      opacity.setValue(0);
      translateY.setValue(20);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 20,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.snackbar,
        {
          backgroundColor: colors.inverseSurface,
          borderRadius: RADIUS.md,
          paddingVertical: COMPONENT_PADDING.badge.vertical * 1.5,
          paddingHorizontal: COMPONENT_PADDING.badge.horizontal * 1.5,
          opacity,
          transform: [{ translateY }],
        },
      ]}
      accessibilityRole="alert"
    >
      <Text
        style={[
          styles.text,
          {
            color: colors.inverseOnSurface,
            fontSize: TYPOGRAPHY.bodyMedium.fontSize,
          },
        ]}
      >
        {message}
      </Text>
      
      <View style={styles.actions}>
        {actionLabel && onAction && (
          <Button
            label={actionLabel}
            onPress={() => {
              onAction();
              handleDismiss();
            }}
            variant="ghost"
            style={styles.actionButton}
            labelStyle={{ color: colors.secondaryContainer }}
          />
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  snackbar: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 9999,
    minHeight: 48,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  text: {
    flex: 1,
    marginRight: 16,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    minHeight: 36,
    paddingVertical: 0,
    paddingHorizontal: 8,
  },
});
