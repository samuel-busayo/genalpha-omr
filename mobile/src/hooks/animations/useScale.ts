import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { DURATION } from '@/theme';

interface ScaleOptions {
  duration?: number;
  initialValue?: number;
  toValue?: number;
  usePlay?: boolean;
}

/**
 * Reusable scale transition hook.
 */
export function useScale(options: ScaleOptions = {}) {
  const {
    duration = DURATION.normal,
    initialValue = 0.9,
    toValue = 1,
    usePlay = true,
  } = options;

  const scale = useSharedValue(initialValue);

  useEffect(() => {
    if (usePlay) {
      scale.value = withTiming(toValue, {
        duration,
        easing: Easing.bezier(0.175, 0.885, 0.32, 1.275), // Bounce curve
      });
    }
  }, [toValue, duration, usePlay, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return { scale, animatedStyle };
}
