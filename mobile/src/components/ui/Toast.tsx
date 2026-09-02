import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { CheckCircle, AlertTriangle, Info, X } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { useUIStore } from '@/store/uiStore';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY } from '@/theme';
import { IconButton } from './IconButton';

export function ToastContainer() {
  const toasts = useUIStore((state) => state.toasts);

  return (
    <View style={styles.container}>
      {toasts.map((toast) => (
        <ToastItem key={toast.id} {...toast} />
      ))}
    </View>
  );
}

interface ToastItemProps {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  message: string;
}

function ToastItem({ id, type, title, message }: ToastItemProps) {
  const { colors } = useTheme();
  const hideToast = useUIStore((state) => state.hideToast);
  
  // Animation value
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 15,
        stiffness: 100,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, opacityAnim]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -100,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      hideToast(id);
    });
  };

  const getConfig = () => {
    switch (type) {
      case 'success':
        return {
          bg: colors.successContainer,
          text: colors.onSuccessContainer,
          icon: <CheckCircle size={20} color={colors.success} />,
        };
      case 'error':
        return {
          bg: colors.errorContainer,
          text: colors.onErrorContainer,
          icon: <AlertTriangle size={20} color={colors.error} />,
        };
      case 'warning':
        return {
          bg: colors.warningContainer,
          text: colors.onWarningContainer,
          icon: <AlertTriangle size={20} color={colors.warning} />,
        };
      case 'info':
      default:
        return {
          bg: colors.infoContainer,
          text: colors.onInfoContainer,
          icon: <Info size={20} color={colors.info} />,
        };
    }
  };

  const config = getConfig();

  return (
    <Animated.View
      style={[
        styles.toast,
        {
          backgroundColor: config.bg,
          borderRadius: RADIUS.md,
          paddingVertical: COMPONENT_PADDING.card.vertical,
          paddingHorizontal: COMPONENT_PADDING.card.horizontal,
          opacity: opacityAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.iconContainer}>{config.icon}</View>
      <View style={styles.textContainer}>
        {title && (
          <Text
            style={[
              styles.title,
              {
                color: config.text,
                fontSize: TYPOGRAPHY.labelLarge.fontSize,
                fontWeight: TYPOGRAPHY.labelLarge.fontWeight,
              },
            ]}
          >
            {title}
          </Text>
        )}
        <Text
          style={[
            styles.message,
            {
              color: config.text,
              fontSize: TYPOGRAPHY.bodyMedium.fontSize,
            },
          ]}
        >
          {message}
        </Text>
      </View>
      
      <IconButton
        icon={<X size={16} color={config.text} />}
        onPress={handleDismiss}
        size={32}
        accessibilityLabel="Dismiss toast notification"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 9999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  iconContainer: {
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    marginBottom: 2,
  },
  message: {
    lineHeight: 18,
  },
});
