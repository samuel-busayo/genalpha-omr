import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableWithoutFeedback } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';
import { Button } from './Button';
import { Card } from './Card';

interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
}

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  isDestructive = false,
}: ConfirmationDialogProps) {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <TouchableWithoutFeedback onPress={onCancel}>
        <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
          <TouchableWithoutFeedback>
            <View style={styles.cardWrapper}>
              <Card style={styles.card} elevation={5}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: isDestructive ? colors.error : colors.onSurface,
                      fontSize: TYPOGRAPHY.titleMedium.fontSize,
                      fontWeight: TYPOGRAPHY.titleMedium.fontWeight,
                    },
                  ]}
                >
                  {title}
                </Text>
                
                <Text
                  style={[
                    styles.message,
                    {
                      color: colors.onSurfaceVariant,
                      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
                    },
                  ]}
                >
                  {message}
                </Text>
                
                <View style={styles.actions}>
                  <Button
                    label={cancelLabel}
                    onPress={onCancel}
                    variant="ghost"
                    style={styles.button}
                  />
                  <Button
                    label={confirmLabel}
                    onPress={onConfirm}
                    variant={isDestructive ? 'primary' : 'primary'}
                    style={[
                      styles.button,
                      isDestructive && { backgroundColor: colors.error },
                    ]}
                    labelStyle={isDestructive && { color: colors.onError }}
                  />
                </View>
              </Card>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  cardWrapper: {
    width: '100%',
    maxWidth: 320,
  },
  card: {
    width: '100%',
    padding: 20,
  },
  title: {
    marginBottom: 12,
  },
  message: {
    lineHeight: 20,
    marginBottom: 24,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  button: {
    marginLeft: 8,
    minWidth: 80,
  },
});
