import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { DURATION } from '@/theme';

interface SlideOptions {
  duration?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  distance?: number;
  usePlay?: boolean;
}

/**
 * Slide transition hook.
 */
export function useSlide(options: SlideOptions = {}) {
  const {
    duration = DURATION.normal,
    direction = 'up',
    distance = 50,
    usePlay = true,
  } = options;

  const translation = useSharedValue(distance);

  useEffect(() => {
    if (usePlay) {
      translation.value = withTiming(0, {
        duration,
        easing: Easing.bezier(0.2, 0.0, 0.0, 1.0),
      });
    }
  }, [duration, usePlay, translation]);

  const animatedStyle = useAnimatedStyle(() => {
    if (direction === 'up') {
      return { transform: [{ translateY: translation.value }] };
    }
    if (direction === 'down') {
      return { transform: [{ translateY: -translation.value }] };
    }
    if (direction === 'left') {
      return { transform: [{ translateX: translation.value }] };
    }
    return { transform: [{ translateX: -translation.value }] };
  });

  return { translation, animatedStyle };
}
