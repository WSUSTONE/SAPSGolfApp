/// <reference types="vite/client" />

declare module '*.jsx' {
  import type { ComponentType } from 'react';
  const Component: ComponentType;
  export default Component;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  // Add other environment variables here as needed
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
