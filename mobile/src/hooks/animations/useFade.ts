import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { DURATION } from '@/theme';

interface FadeOptions {
  duration?: number;
  delay?: number;
  initialValue?: number;
  toValue?: number;
  usePlay?: boolean;
}

/**
 * Reusable Reanimated opacity fade animation hook.
 */
export function useFade(options: FadeOptions = {}) {
  const {
    duration = DURATION.normal,
    delay = 0,
    initialValue = 0,
    toValue = 1,
    usePlay = true,
  } = options;

  const opacity = useSharedValue(initialValue);

  useEffect(() => {
    if (usePlay) {
      const timing = withTiming(toValue, {
        duration,
        easing: Easing.bezier(0.2, 0.0, 0.0, 1.0),
      });

      if (delay > 0) {
        opacity.value = withTiming(toValue, {
          duration,
          easing: Easing.bezier(0.2, 0.0, 0.0, 1.0),
        });
      } else {
        opacity.value = timing;
      }
    }
  }, [toValue, duration, delay, usePlay, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return { opacity, animatedStyle };
}
