import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS } from '@/theme';

interface SkeletonLoaderProps {
  width?: number | string;
  height?: number | string;
  variant?: 'rectangle' | 'circle';
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonLoader({
  width = '100%',
  height = 20,
  variant = 'rectangle',
  borderRadius,
  style,
}: SkeletonLoaderProps) {
  const { colors } = useTheme();
  
  // Opacity reference for pulsing animation
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.7,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    );

    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  const resolvedBorderRadius =
    variant === 'circle'
      ? RADIUS.full
      : (borderRadius ?? RADIUS.md);

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius: resolvedBorderRadius,
          backgroundColor: colors.surfaceContainerHigh,
          opacity,
        } as any,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  skeleton: {
    overflow: 'hidden',
  },
});
