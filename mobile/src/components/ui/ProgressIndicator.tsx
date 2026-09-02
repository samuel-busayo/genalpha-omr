import React, { useEffect } from 'react';
import { View, StyleSheet, Animated } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS } from '@/theme';

interface ProgressIndicatorProps {
  progress: number; // 0 to 1
  height?: number;
  animated?: boolean;
}

export function ProgressIndicator({
  progress,
  height = 4,
  animated = true,
}: ProgressIndicatorProps) {
  const { colors } = useTheme();
  
  // Safe bounds [0, 1]
  const clampedProgress = Math.max(0, Math.min(1, progress));
  
  // Animated value
  const animation = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (animated) {
      Animated.timing(animation, {
        toValue: clampedProgress,
        duration: 300,
        useNativeDriver: false, // width layout animation requires JS thread
      }).start();
    } else {
      animation.setValue(clampedProgress);
    }
  }, [clampedProgress, animated, animation]);

  const widthInterpolation = animation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={[
        styles.track,
        {
          height,
          backgroundColor: colors.surfaceContainerHigh,
          borderRadius: RADIUS.full,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            height,
            backgroundColor: colors.primary,
            borderRadius: RADIUS.full,
            width: widthInterpolation,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
