import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import path from 'path';

// Non-production database for Netlify deploy previews and branch deploys:
// SAPS - INT holds only reference and TEST data. Netlify sets CONTEXT during
// its builds; the production site and local dev keep their own settings.
// The anon key is public by design (it ships in every bundle); RLS protects data.
const INT_SUPABASE = {
  url: 'https://qdgiarpkpjpxrfbevdfa.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFkZ2lhcnBrcGpweHJmYmV2ZGZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0MjI3NTQsImV4cCI6MjA5ODk5ODc1NH0.gDK03vR0D7Vx3zBaTxviAAMiYAOO8_MPgmmAiyEX8R4',
};
const useInt = ['deploy-preview', 'branch-deploy'].includes(process.env.CONTEXT || '');
const intDefines = useInt
  ? {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(INT_SUPABASE.url),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(INT_SUPABASE.anonKey),
    }
  : {};

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    visualizer({
      filename: 'dist/stats.html',
      open: false,
    }),
  ],
  server: {
    port: 5173,
    fs: {
      allow: [
        // Allow reading files from monorepo root and mobile/docs
        path.resolve(__dirname, '..'),
        path.resolve(__dirname, '../mobile/docs'),
      ],
    },
  },
  resolve: {
    alias: {
      // Alias shared package to source for both dev and production
      '@saps-golf/core': path.resolve(__dirname, '../core/src'),
      // React Native polyfills for web
      'react-native': 'react-native-web',
      '@react-native-async-storage/async-storage': path.resolve(__dirname, 'src/mocks/async-storage.ts'),
    },
    // Ensure a single instance and that it is bundled by Rollup
    dedupe: ['react', 'react-dom', '@supabase/supabase-js'],
  },
  define: {
    // Prevent React Native globals from being processed
    __DEV__: false,
    __REACT_DEVTOOLS_GLOBAL_HOOK__: undefined,
    ...intDefines,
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
      '@supabase/supabase-js'
    ],
    exclude: [
      'react-native',
      'expo-random'
    ]
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    minify: 'terser',
    cssCodeSplit: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 550,
    commonjsOptions: {
      transformMixedEsModules: true,
      include: [/node_modules/],
      exclude: [
        /react-native/,
        /expo-random/,
        /@react-native-async-storage/,
        /react-native\/index\.js/,
        /@saps-golf\/core/
      ]
    },
    rollupOptions: {
      external: [
        'react-native',
        'expo-random'
      ],
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }

          if (id.includes('react-pdf') || id.includes('pdfjs-dist')) {
            return 'pdf-viewer';
          }

          // Split MUI icons into their own chunk (large icon set, tree-shaken per page)
          if (id.includes('@mui/icons-material')) {
            return 'mui-icons';
          }

          // Split MUI date pickers (only used on admin/tournament pages)
          if (id.includes('@mui/x-date-pickers')) {
            return 'mui-date-pickers';
          }

          // Keep MUI core + Emotion in the same chunk to avoid circular init order/TDZ issues.
          if (id.includes('@mui/') || id.includes('@emotion/')) {
            return 'mui';
          }

          if (id.includes('@supabase')) {
            return 'supabase-client';
          }

          if (id.includes('react-router')) {
            return 'react-router';
          }

          if (id.includes('date-fns')) {
            return 'date-utils';
          }

          return undefined;
        },
      },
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
}));
