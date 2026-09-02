import React, { useState } from 'react';
import { TouchableOpacity } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TextInput, TextInputProps } from './TextInput';

export const PasswordInput = React.forwardRef<any, Omit<TextInputProps, 'secureTextEntry' | 'rightIcon'>>( // eslint-disable-line @typescript-eslint/no-explicit-any
  (props, ref) => {
    const { colors } = useTheme();
    const [isSecure, setIsSecure] = useState(true);

    const toggleSecure = () => {
      setIsSecure((prev) => !prev);
    };

    return (
      <TextInput
        ref={ref}
        secureTextEntry={isSecure}
        rightIcon={
          <TouchableOpacity
            onPress={toggleSecure}
            activeOpacity={0.7}
            accessibilityLabel={isSecure ? 'Show password' : 'Hide password'}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !isSecure }}
          >
            {isSecure ? (
              <EyeOff size={20} color={colors.onSurfaceVariant} />
            ) : (
              <Eye size={20} color={colors.onSurfaceVariant} />
            )}
          </TouchableOpacity>
        }
        {...props}
      />
    );
  },
);

PasswordInput.displayName = 'PasswordInput';
