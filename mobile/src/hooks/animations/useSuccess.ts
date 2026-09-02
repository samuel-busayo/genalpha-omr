import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';

/**
 * Success pop / spring scale-up animation hook for success checks or chips.
 */
export function useSuccess(trigger: boolean) {
  const scale = useSharedValue(0.0);

  useEffect(() => {
    if (trigger) {
      scale.value = withSequence(
        withSpring(1.2, { damping: 10, stiffness: 100 }),
        withSpring(1.0, { damping: 15, stiffness: 120 }),
      );
    } else {
      scale.value = 0.0;
    }
  }, [trigger, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return { scale, animatedStyle };
}
