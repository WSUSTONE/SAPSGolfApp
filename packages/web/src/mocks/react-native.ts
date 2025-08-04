// Mock for react-native in web builds
// This prevents React Native modules from being processed by Vite

export const Platform = {
  OS: 'web' as const,
  Version: 0,
  select: (obj: any) => obj.web || obj.default,
};

export const Dimensions = {
  get: () => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }),
  addEventListener: () => {},
  removeEventListener: () => {},
};

export const StyleSheet = {
  create: (styles: any) => styles,
  flatten: (style: any) => style,
};

export const View = 'div';
export const Text = 'span';
export const ScrollView = 'div';
export const TouchableOpacity = 'button';
export const Image = 'img';

// Mock other commonly used React Native modules
export const Alert = {
  alert: (title: string, message?: string) => {
    window.alert(`${title}${message ? `\n${message}` : ''}`);
  },
};

export const Linking = {
  openURL: (url: string) => {
    window.open(url, '_blank');
  },
};

export const AppState = {
  currentState: 'active',
  addEventListener: () => {},
  removeEventListener: () => {},
};

export const NativeModules = {
  // Mock native modules that might be used by polyfills
  URLPolyfill: {},
  PlatformConstants: {
    interfaceIdiom: 'web',
  },
};

// Default export for compatibility
export default {
  Platform,
  Dimensions,
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Linking,
  AppState,
  NativeModules,
};
