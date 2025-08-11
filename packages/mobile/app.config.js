import 'dotenv/config';

const IS_TESTING = process.env.APP_VARIANT === 'testing';
const IS_PRODUCTION = process.env.APP_VARIANT === 'production';
const IS_PREVIEW = process.env.APP_VARIANT === 'preview';

const getAppName = () => {
  if (IS_TESTING) return "SAPS Golf (Testing)";
  if (IS_PRODUCTION) return "SAPS Golf";
  if (IS_PREVIEW) return "SAPS Golf (Preview)";
  return "SAPS Golf (Dev)";
};

const getVersion = () => {
  const baseVersion = "1.0.0";
  if (IS_TESTING) return `${baseVersion}-testing`;
  if (IS_PREVIEW) return `${baseVersion}-preview`;
  return baseVersion;
};

const getBuildNumber = () => {
  // Use environment variable or default to 2 (incremented for TestFlight)
  return process.env.BUILD_NUMBER || "2";
};

const getBundleId = () => {
  if (IS_TESTING) return "com.wsustone.sapsgolfapp.testing";
  return "com.wsustone.sapsgolfapp";
};

const getPackageName = () => {
  if (IS_TESTING) return "com.wsustone.sapsgolfapp.testing";
  return "com.wsustone.sapsgolfapp";
};

export default {
  expo: {
    name: getAppName(),
    slug: "saps-golf-app",
    version: getVersion(),
    orientation: "default",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#34C759"
    },
    assetBundlePatterns: [
      "**/*"
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: getBundleId()
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#34C759"
      },
      package: getPackageName(),
      permissions: [
        "CAMERA",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE"
      ]
    },
    web: {
      favicon: "./assets/favicon.png",
      bundler: "metro"
    },
    plugins: [
      "expo-font"
    ],
    extra: {
      supabaseUrl: process.env.SUPABASE_URL,
      supabaseKey: process.env.SUPABASE_ANON_KEY,
      appVariant: process.env.APP_VARIANT || 'development',
      eas: {
        projectId: "3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
      }
    }
  }
};
