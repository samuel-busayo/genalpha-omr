import '@testing-library/jest-native/extend-expect';

// Mock Reanimated
require('react-native-reanimated/mock');

// Mock SecureStore
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

// Mock SQLite
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => ({
    execAsync: jest.fn(() => Promise.resolve()),
    runAsync: jest.fn(() => Promise.resolve({ changes: 0, lastInsertRowId: 0 })),
    getFirstAsync: jest.fn(() => Promise.resolve(null)),
    getAllAsync: jest.fn(() => Promise.resolve([])),
    withTransactionAsync: jest.fn((fn) => fn()),
    closeAsync: jest.fn(() => Promise.resolve()),
  })),
}));

// Mock FileSystem v57 Directory API
jest.mock('expo-file-system', () => {
  class MockDirectory {
    uri: string;
    exists = true;
    constructor(parent: string, name: string) {
      this.uri = `${parent}/${name}`;
    }
    create = jest.fn();
    delete = jest.fn();
  }

  class MockFile {
    uri: string;
    exists = true;
    constructor(parent: MockDirectory, name: string) {
      this.uri = `${parent.uri}/${name}`;
    }
    write = jest.fn();
    read = jest.fn(() => '');
    delete = jest.fn();
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: {
      document: 'mock-document-directory',
      cache: 'mock-cache-directory',
    },
  };
});

// Mock expo-camera
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  
  class CameraView extends React.Component {
    render() {
      return React.createElement(View, this.props, this.props.children);
    }
  }

  return {
    CameraView,
    useCameraPermissions: () => [
      { granted: true, canAskAgain: true, expires: 'never', status: 'granted' },
      jest.fn(),
    ],
  };
});

// Mock expo-router
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useSegments: () => [],
  useLocalSearchParams: () => ({}),
  Link: 'Link',
  Stack: 'Stack',
  Tabs: 'Tabs',
  Redirect: jest.fn(({ href }) => null),
}));

// Mock expo-device
jest.mock('expo-device', () => ({
  modelName: 'Mock Device',
  manufacturer: 'Mock Manufacturer',
  osVersion: '14.0',
}));

// Mock expo-local-authentication
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(() => Promise.resolve(true)),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
  authenticateAsync: jest.fn(() => Promise.resolve({ success: true })),
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([1])),
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
}));

// Mock @react-native-community/netinfo
jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
    details: { isConnectionExpensive: false },
  })),
  addEventListener: jest.fn((callback) => {
    callback({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
      details: { isConnectionExpensive: false },
    });
    return jest.fn();
  }),
}));

// Mock expo-crypto
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'mock-uuid-1234-5678'),
  digestStringAsync: jest.fn(() => Promise.resolve('mock-sha256-hash-value')),
  CryptoDigestAlgorithm: {
    SHA256: 'SHA-256',
  },
}));

