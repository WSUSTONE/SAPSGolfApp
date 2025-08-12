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

// Get version from environment or use git tags for automated versioning
const getVersion = () => {
  // Use VERSION environment variable if set (useful for CI/CD)
  if (process.env.VERSION) return process.env.VERSION;
  
  // For local development, use a default version
  // In CI/CD, this will be overridden by the environment variable
  const baseVersion = "0.0.1";
  
  // Append environment suffix if needed (App Store doesn't allow these in version numbers)
  if (IS_TESTING || IS_PREVIEW) return baseVersion;
  return baseVersion;
};

// Generate build number from CI or git commit count
const getBuildNumber = () => {
  // 1. Use BUILD_NUMBER from CI (already set in GitHub Actions)
  if (process.env.BUILD_NUMBER) return process.env.BUILD_NUMBER;
  
  // 2. For local development, use timestamp (format: YYMMDD.HHmm)
  const now = new Date();
  const localBuildNumber = now.getFullYear().toString().slice(-2) + 
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0') + '.' +
    String(now.getHours()).padStart(2, '0') +
    String(now.getMinutes()).padStart(2, '0');
    
  return localBuildNumber;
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
