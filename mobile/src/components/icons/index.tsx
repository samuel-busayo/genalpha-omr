// ============================================================
// Icons — Unified state and domain icons mapping
// Resolves standard filled and outlined variants consistently
// ============================================================

import React from 'react';
import { Text } from 'react-native';
import {
  BookOpen,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Zap,
  Camera,
  Search,
  ChevronRight,
  Settings,
  Database,
  Lock,
  User,
  Shield,
} from 'lucide-react-native';

export type IconName =
  | 'package'
  | 'success'
  | 'warning'
  | 'sync'
  | 'torch'
  | 'camera'
  | 'search'
  | 'chevronRight'
  | 'settings'
  | 'database'
  | 'lock'
  | 'user'
  | 'shield';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
}

export function Icon({ name, size = 20, color }: IconProps) {
  switch (name) {
    case 'package':
      return <BookOpen size={size} color={color} />;
    case 'success':
      return <CheckCircle size={size} color={color} />;
    case 'warning':
      return <AlertTriangle size={size} color={color} />;
    case 'sync':
      return <RefreshCw size={size} color={color} />;
    case 'torch':
      return <Zap size={size} color={color} />;
    case 'camera':
      return <Camera size={size} color={color} />;
    case 'search':
      return <Search size={size} color={color} />;
    case 'chevronRight':
      return <ChevronRight size={size} color={color} />;
    case 'settings':
      return <Settings size={size} color={color} />;
    case 'database':
      return <Database size={size} color={color} />;
    case 'lock':
      return <Lock size={size} color={color} />;
    case 'user':
      return <User size={size} color={color} />;
    case 'shield':
      return <Shield size={size} color={color} />;
    default:
      return <HelpCircle size={size} color={color} />;
  }
}

// Stub for missing fallback
function HelpCircle({ size, color }: { size: number; color?: string }) {
  return <Text style={{ color, fontSize: size }}>?</Text>;
}
