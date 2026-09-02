import React from 'react';
import { View, StyleSheet } from 'react-native';

import { LoadingSpinner } from '@/components/ui';

export default function Index() {
  return (
    <View style={styles.container}>
      <LoadingSpinner label="Booting Examiner Portal..." />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#570013',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
