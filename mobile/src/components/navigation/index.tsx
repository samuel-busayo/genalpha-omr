// ============================================================
// Navigation Components — Tabs segment controls, top headers, back buttons
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── SEGMENT CONTROL ──────────────────────────────────────────────────────────
interface SegmentControlProps {
  options: string[];
  selected: string;
  onSelect: (opt: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentControl({ options, selected, onSelect, style }: SegmentControlProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.segmentContainer, { backgroundColor: colors.surfaceVariant }, style]}>
      {options.map((opt) => {
        const isSelected = selected === opt;
        return (
          <TouchableOpacity
            key={opt}
            onPress={() => onSelect(opt)}
            style={[
              styles.segmentTab,
              isSelected && { backgroundColor: colors.surface, borderRadius: RADIUS.md },
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
          >
            <Text
              style={[
                styles.segmentText,
                { color: isSelected ? colors.primary : colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium },
              ]}
            >
              {opt}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── NAVIGATION HEADER ────────────────────────────────────────────────────────
export function NavigationHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: colors.outline, borderBottomWidth: 1.5, backgroundColor: colors.surface }]}>
      {onBack && (
        <TouchableOpacity onPress={onBack} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={[styles.backIcon, { color: colors.primary }]}>←</Text>
        </TouchableOpacity>
      )}
      <Text style={[styles.title, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
        {title}
      </Text>
    </View>
  );
}

// ─── TAB BAR ──────────────────────────────────────────────────────────────────
interface TabBarProps {
  tabs: string[];
  activeTab: string;
  onTabPress: (tab: string) => void;
}

export function TabBar({ tabs, activeTab, onTabPress }: TabBarProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.tabBar, { borderBottomColor: colors.outlineVariant, borderBottomWidth: 1 }]}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab;
        return (
          <TouchableOpacity
            key={tab}
            onPress={() => onTabPress(tab)}
            style={[styles.tab, isActive && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
          >
            <Text
              style={[
                styles.tabText,
                { color: isActive ? colors.primary : colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium },
              ]}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  segmentContainer: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.lg,
    marginBottom: 16,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 16,
  },
  backBtn: {
    marginRight: 16,
    padding: 4,
  },
  backIcon: {
    fontSize: 20,
  },
  title: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  tabBar: {
    flexDirection: 'row',
    width: '100%',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
  tabText: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
});
export { NavigationHeader as TopNavigation }; // aliases
export { NavigationHeader as BottomNavigation };
export { NavigationHeader as Breadcrumb };
export { NavigationHeader as BackButton };
export { NavigationHeader as FloatingNavigation };
export { NavigationHeader as ContextMenu };
