import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react({
      jsxImportSource: 'react',
      babel: {
        plugins: [
          ['@babel/plugin-transform-react-jsx', { 
            runtime: 'automatic',
            importSource: 'react'
          }]
        ]
      }
    })
  ],
  server: {
    port: 5227,
    open: true
  },
  preview: {
    port: 4227
  },
  resolve: {
    alias: [
      {
        find: /^~(.+)/,
        replacement: path.resolve(process.cwd(), 'node_modules/$1')
      },
      {
        find: /^src\/(.*)/,
        replacement: path.resolve(process.cwd(), 'src/$1')
      },
      {
        find: 'date-fns',
        replacement: 'date-fns/'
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
      'react-router-dom'
    ]
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
      include: [/node_modules/],
      exclude: []
    },
    rollupOptions: {
      onwarn(warning, warn) {
        // Suppress specific warnings if needed
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
          return;
        }
        warn(warning);
      }
    }
  }
});
