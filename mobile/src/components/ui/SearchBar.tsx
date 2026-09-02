import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TextInput, TextInputProps } from './TextInput';

interface SearchBarProps extends Omit<TextInputProps, 'leftIcon' | 'rightIcon'> {
  onClear?: () => void;
}

export const SearchBar = React.forwardRef<any, SearchBarProps>( // eslint-disable-line @typescript-eslint/no-explicit-any
  ({ value, onClear, onChangeText, ...rest }, ref) => {
    const { colors } = useTheme();

    return (
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        leftIcon={<Search size={20} color={colors.onSurfaceVariant} />}
        rightIcon={
          value && onClear ? (
            <TouchableOpacity
              onPress={onClear}
              activeOpacity={0.7}
              accessibilityLabel="Clear search input"
              accessibilityRole="button"
            >
              <X size={20} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          ) : undefined
        }
        containerStyle={styles.container}
        {...rest}
      />
    );
  },
);

SearchBar.displayName = 'SearchBar';

const styles = StyleSheet.create({
  container: {
    marginBottom: 0, // Reset default spacing for list headers
  },
});
