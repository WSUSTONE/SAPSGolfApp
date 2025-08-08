import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    visualizer({
      open: true,
      gzipSize: true,
      brotliSize: true,
    }),
  ],
  resolve: {
    alias: [
      {
        find: /^@react-native-async-storage\/async-storage$/,
        replacement: path.resolve(__dirname, 'src/mocks/async-storage.ts'),
      },
      {
        find: /^react-native$/,
        replacement: path.resolve(__dirname, 'src/mocks/react-native.ts'),
      },
      {
        find: /^react-native\//,
        replacement: path.resolve(__dirname, 'src/mocks/react-native.ts'),
      },
      {
        find: 'expo-random',
        replacement: path.resolve(__dirname, 'src/mocks/expo-random.ts'),
      },
      {
        find: /^~(.+)/,
        replacement: path.join(process.cwd(), 'node_modules/$1'),
      },
      {
        find: /^src(.+)/,
        replacement: path.join(process.cwd(), 'src/$1'),
      },
      {
        find: 'date-fns',
        replacement: 'date-fns/esm'
      },
      {
        find: '@mui/icons-material',
        replacement: '@mui/icons-material/esm'
      },
      {
        find: '@saps-golf/shared',
        replacement: path.resolve(__dirname, '../shared/src')
      },
      {
        find: '@saps-golf/shared/(.*)',
        replacement: path.resolve(__dirname, '../shared/src/$1')
      }
    ]
  },
  define: {
    // Prevent React Native globals from being processed
    __DEV__: false,
    __REACT_DEVTOOLS_GLOBAL_HOOK__: undefined,
  },
  optimizeDeps: {
    esbuildOptions: {
      // Enable esbuild polyfill
      define: {
        global: 'globalThis',
      },
    },
    include: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      '@emotion/react',
      '@emotion/styled',
      '@mui/material',
      '@mui/icons-material',
      'react-router-dom',
      '@react-native-async-storage/async-storage',
      'react-native-url-polyfill',
      '@supabase/supabase-js',
      '@saps-golf/shared',
      'uuid'
    ],
    exclude: [
      'react-native',
      'expo-random'
    ]
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
      include: [/node_modules/],
      exclude: [
        /react-native/,
        /expo-random/,
        /@react-native-async-storage/,
        /react-native\/index\.js/
      ]
    },
    rollupOptions: {
      external: [
        'react-native',
        'expo-random'
      ],
      onwarn(warning, warn) {
        // Suppress specific warnings if needed
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
          return;
        }
        // Suppress React Native related warnings
        if (warning.message && warning.message.includes('react-native')) {
          return;
        }
        // Suppress Flow type warnings
        if (warning.message && warning.message.includes('typeof')) {
          return;
        }
        // Suppress supabase import warnings during build
        if (warning.message && warning.message.includes('@supabase/supabase-js')) {
          return;
        }
        // Suppress uuid import warnings during build
        if (warning.message && warning.message.includes('uuid')) {
          return;
        }
        warn(warning);
      }
    }
  }
});
