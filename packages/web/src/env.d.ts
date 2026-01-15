/// <reference types="vite/client" />

declare module '*.jsx' {
  import type { ComponentType } from 'react';
  const Component: ComponentType;
  export default Component;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  // Mobile app download links
  readonly VITE_ANDROID_PLAY_STORE_URL?: string;
  readonly VITE_ANDROID_JOIN_TESTING_URL?: string;
  readonly VITE_IOS_TESTFLIGHT_URL?: string;
  readonly VITE_IOS_INVITE_EMAIL?: string;
  // Add other environment variables here as needed
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
