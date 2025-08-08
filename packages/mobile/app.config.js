import 'dotenv/config';

const IS_TESTING = process.env.APP_VARIANT === 'testing';
const IS_PRODUCTION = process.env.APP_VARIANT === 'production';

const getAppName = () => {
  if (IS_TESTING) return "SAPS Golf (Testing)";
  if (IS_PRODUCTION) return "SAPS Golf";
  return "SAPS Golf (Dev)";
};

const getBundleId = () => {
  if (IS_TESTING) return "com.wsuston.sapsgolf.app.testing";
  return "com.wsuston.sapsgolf.app";
};

const getPackageName = () => {
  if (IS_TESTING) return "com.wsuston.sapsgolf.app.testing";
  return "com.wsuston.sapsgolf.app";
};

export default {
  expo: {
    name: getAppName(),
    slug: "saps-golf-app",
    version: "1.0.0",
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
