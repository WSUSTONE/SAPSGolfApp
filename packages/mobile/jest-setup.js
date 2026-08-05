// Shared setup for the "component" (jest-expo + React Native Testing Library) project.
// Runs after the test framework is set up, before each test file.

// AsyncStorage — used by ThemeContext, Supabase auth storage, and the mobile
// offline score-save queue. The library ships an official in-memory mock.
jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// expo-network — used by the offline score-save queues (ScoringScreen,
// PlayingGroupScorecardScreen) to poll connectivity. Default to "online" so
// tests exercise the normal save path unless a test explicitly overrides it.
jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
}));

// react-native-safe-area-context — screens call useSafeAreaInsets(); provide
// a minimal manual mock with zeroed insets/frame.
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  const frame = { x: 0, y: 0, width: 320, height: 640 };
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: ({ children, ...props }) => React.createElement('SafeAreaView', props, children),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});

// Silence noisy console output from expected error-path tests while still
// surfacing genuine failures via test assertions.
global.console = {
  ...console,
  error: jest.fn(),
  warn: jest.fn(),
};
