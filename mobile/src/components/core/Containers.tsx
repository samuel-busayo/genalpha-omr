// ============================================================
// Containers — Content organization structures (Card, Surface, Accordion)
// centralizing spacing, radius, elevations, and shadows
// ============================================================

import React, { useState } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { ChevronDown } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

interface ContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  outlined?: boolean;
}

// ─── CARD ────────────────────────────────────────────────────────────────────
export function Card({ children, style, outlined = false }: ContainerProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outline,
          borderWidth: outlined ? 1.5 : 0,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: outlined ? 0 : 0.08,
          shadowRadius: 4,
          elevation: outlined ? 0 : 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ─── SURFACE ─────────────────────────────────────────────────────────────────
export function Surface({ children, style }: ContainerProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: colors.background,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ─── PANEL ───────────────────────────────────────────────────────────────────
export function Panel({ children, style }: ContainerProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.surfaceVariant,
          borderRadius: RADIUS.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ─── SECTION ─────────────────────────────────────────────────────────────────
interface SectionProps extends ContainerProps {
  title: string;
}

export function Section({ children, title, style }: SectionProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.section, style]}>
      <Text style={[styles.sectionTitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.semiBold }]}>
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

// ─── ACCORDION ───────────────────────────────────────────────────────────────
interface AccordionProps extends ContainerProps {
  title: string;
}

export function Accordion({ children, title, style }: AccordionProps) {
  const { colors, reducedMotion } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const rotation = useSharedValue(0);

  const animatedChevronStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${rotation.value}deg` }],
    };
  });

  const toggle = () => {
    setExpanded(!expanded);
    if (!reducedMotion) {
      rotation.value = withSpring(expanded ? 0 : 180, { damping: 12 });
    } else {
      rotation.value = expanded ? 0 : 180;
    }
  };

  return (
    <View style={[styles.accordion, { borderColor: colors.outline }, style]}>
      <TouchableOpacity
        onPress={toggle}
        activeOpacity={0.8}
        style={[styles.accordionHeader, { backgroundColor: colors.surfaceVariant }]}
      >
        <Text style={[styles.accordionTitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
          {title}
        </Text>
        <Animated.View style={animatedChevronStyle}>
          <ChevronDown size={20} color={colors.onSurfaceVariant} />
        </Animated.View>
      </TouchableOpacity>
      {expanded && (
        <View style={[styles.accordionContent, { backgroundColor: colors.surface }]}>
          {children}
        </View>
      )}
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    padding: 16,
  },
  surface: {
    flex: 1,
  },
  panel: {
    padding: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  accordion: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  accordionTitle: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  accordionContent: {
    padding: 16,
  },
});
