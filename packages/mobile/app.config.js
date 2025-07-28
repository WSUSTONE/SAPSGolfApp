import 'dotenv/config';

export default {
  name: "SAPS Golf",
  slug: "saps-golf-app",
  version: "1.0.0",
  orientation: "default",
  icon: "./assets/sapslogo_square.png",
  splash: {
    image: "./assets/sapslogo.png",
    resizeMode: "contain",
    backgroundColor: "#ffffff"
  },
  assetBundlePatterns: [
    "**/*"
  ],
  runtimeVersion: "1.0.0",
  web: {
    favicon: "./assets/sapslogo.png"
  },
  owner: "wsustone",
  extra: {
    eas: {
      projectId: "3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
    },
    // Expose Supabase environment variables safely without direct process.env assignment
    EXPO_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  },
  updates: {
    url: "https://u.expo.dev/3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
  },
  android: {
    package: "com.wsustone.sapsgolfapp",
    adaptiveIcon: {
      foregroundImage: "./assets/sapslogo_square.png",
      backgroundColor: "#ffffff"
    },
    // Disable Hermes to fix property descriptor conflicts
    jsEngine: "jsc"
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.wsustone.sapsgolfapp",
    infoPlist: {
      NSCameraUsageDescription: "This app uses the camera to scan QR codes."
    },
    // Disable Hermes to fix property descriptor conflicts
    jsEngine: "jsc"
  }
};
