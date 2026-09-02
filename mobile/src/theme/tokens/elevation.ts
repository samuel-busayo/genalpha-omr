import { Platform } from 'react-native';

/** Elevation levels 0–5, mapping to Material Design 3 tonal elevation */
export type ElevationLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface ShadowStyle {
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
}

/** Platform-aware shadow styles per elevation level */
export function getElevation(level: ElevationLevel): ShadowStyle {
  if (Platform.OS === 'ios') {
    const levels: ShadowStyle[] = [
      {},
      { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2 },
      { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4 },
      { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.10, shadowRadius: 8 },
      { shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 12 },
      { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 16 },
    ];
    return levels[level];
  }

  // Android — use elevation prop
  if (Platform.OS === 'android') {
    return level === 0 ? {} : { elevation: level * 2 };
  }

  // Web — box-shadow via elevation
  return {};
}

export const ELEVATION = {
  none: getElevation(0),
  low: getElevation(1),
  medium: getElevation(2),
  high: getElevation(3),
  higher: getElevation(4),
  highest: getElevation(5),
} as const;
