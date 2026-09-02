import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

interface PulseOptions {
  duration?: number;
  lowScale?: number;
  highScale?: number;
  usePlay?: boolean;
}

/**
 * Continuous pulse animation hook (useful for scanning viewfinders or recording states).
 */
export function usePulse(options: PulseOptions = {}) {
  const {
    duration = 1000,
    lowScale = 0.95,
    highScale = 1.05,
    usePlay = true,
  } = options;

  const scale = useSharedValue(1.0);

  useEffect(() => {
    if (usePlay) {
      scale.value = withRepeat(
        withSequence(
          withTiming(lowScale, { duration: duration / 2, easing: Easing.linear }),
          withTiming(highScale, { duration: duration / 2, easing: Easing.linear }),
        ),
        -1, // Infinite repeat
        true, // Reverse direction
      );
    } else {
      scale.value = withTiming(1.0, { duration: 200 });
    }
  }, [duration, lowScale, highScale, usePlay, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return { scale, animatedStyle };
}
