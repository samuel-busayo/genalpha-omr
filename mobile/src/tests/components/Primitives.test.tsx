import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { ThemeProvider } from '@/providers/ThemeProvider';

describe('Design System Primitives', () => {
  it('renders a button with label and responds to presses', () => {
    const handlePress = jest.fn();
    const { getByText } = render(
      <ThemeProvider>
        <Button label="Submit Marks" onPress={handlePress} />
      </ThemeProvider>
    );

    const buttonText = getByText('Submit Marks');
    expect(buttonText).toBeTruthy();

    fireEvent.press(buttonText);
    expect(handlePress).toHaveBeenCalledTimes(1);
  });

  it('renders a status chip with custom text', () => {
    const { getByText } = render(
      <ThemeProvider>
        <StatusChip label="PENDING SYNC" status="warning" />
      </ThemeProvider>
    );

    expect(getByText('PENDING SYNC')).toBeTruthy();
  });
});
