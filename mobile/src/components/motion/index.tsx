// ============================================================
// Motion Components — animated transitions, fade in blocks, scaling indicators
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React, { useEffect } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  withRepeat,
} from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';

// ─── FADE IN CONTAINER ───────────────────────────────────────────────────────
export function FadeIn({ children, _delay = 0 }: { children: React.ReactNode; _delay?: number }) {
  const { reducedMotion } = useTheme();
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = withTiming(1, { duration: 400 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
    };
  }, []);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

// ─── SCALE IN CONTAINER ──────────────────────────────────────────────────────
export function ScaleIn({ children }: { children: React.ReactNode }) {
  const { reducedMotion } = useTheme();
  const scale = useSharedValue(0.9);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = withSpring(1, { damping: 12 });
    opacity.value = withTiming(1, { duration: 300 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
      transform: [{ scale: scale.value }],
    };
  }, []);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

// ─── PULSE / SKELETON PULSE ──────────────────────────────────────────────────
export function Pulse({ children }: { children: React.ReactNode }) {
  const { reducedMotion } = useTheme();
  const opacity = useSharedValue(0.4);

  useEffect(() => {
    if (reducedMotion) return;
    opacity.value = withRepeat(
      withTiming(0.9, { duration: 1000 }),
      -1,
      true
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
    };
  }, []);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

// ─── ALIASES ─────────────────────────────────────────────────────────────────
export { FadeIn as ScreenTransition };
export { ScaleIn as CardTransition };
export { ScaleIn as FABAnimation };
export { ScaleIn as ButtonRipple };
export { Pulse as LoadingPulse };
export { ScaleIn as ScanSuccess };
export { ScaleIn as ScanFailure };
export { FadeIn as PageFade };
export { FadeIn as ProgressAnimation };
export { FadeIn as CounterAnimation };
