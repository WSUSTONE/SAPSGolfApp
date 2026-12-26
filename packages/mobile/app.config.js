import 'dotenv/config';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_TESTING = process.env.APP_VARIANT === 'testing';
const IS_PRODUCTION = process.env.APP_VARIANT === 'production';
const IS_PREVIEW = process.env.APP_VARIANT === 'preview';
// EAS sets EAS_BUILD_PROFILE during builds (e.g., "staging-store", "production")
const IS_STORE_BUILD =
  process.env.EAS_BUILD_PROFILE === 'staging-store' ||
  process.env.EAS_BUILD_PROFILE === 'production';

const getAppName = () => {
  if (IS_TESTING) return "SAPS Golf (Testing)";
  if (IS_PRODUCTION) return "SAPS Golf";
  if (IS_PREVIEW) return "SAPS Golf (Preview)";
  return "SAPS Golf (Dev)";
};

// Get version from package.json (controlled by bump scripts)
const getVersion = () => {
  // 1. Always use version from package.json first (set by bump scripts)
  try {
    const packageJsonPath = path.join(__dirname, 'package.json');
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
    if (packageJson.version) {
      console.log('Using version from package.json:', packageJson.version);
      return packageJson.version;
    }
  } catch (error) {
    console.log('Could not read package.json version');
  }
  
  // 2. Use VERSION from environment if set (CI/CD override)
  if (process.env.VERSION) {
    console.log('Using version from environment:', process.env.VERSION);
    return process.env.VERSION;
  }
  
  // 3. Try to get version from git tags as fallback
  try {
    const gitTag = execSync('git describe --tags --abbrev=0', { encoding: 'utf8' }).trim();
    if (gitTag && gitTag.match(/^v?(\d+\.\d+\.\d+)$/)) {
      const version = gitTag.replace(/^v/, ''); // Remove 'v' prefix if present
      console.log('Using version from git tag:', version);
      return version;
    }
  } catch (error) {
    console.log('No git tags found or git not available');
  }
  
  // 4. Final fallback
  const fallbackVersion = '1.0.0';
  console.log('Using fallback version:', fallbackVersion);
  return fallbackVersion;
};

// iOS requires a monotonically increasing buildNumber (string).
// Use Unix time in seconds to guarantee monotonic growth across all environments.
const getIosBuildNumber = () => {
  return String(Math.floor(Date.now() / 1000));
};

// Android versionCode must be a monotonically increasing 32-bit integer.
// Derive from semver so package.json bumps directly control Play Store ordering.
// Example semver component: 1.2.6 -> 10206
// Keep codes above legacy timestamp-based codes already uploaded to Play Console.
const LEGACY_ANDROID_VERSION_CODE_BASE = 1771018786;

const getAndroidVersionCode = () => {
  const version = getVersion();
  const [majorPart = '0', minorPart = '0', patchPart = '0'] = version.split('.');

  const major = parseInt(majorPart, 10);
  const minor = parseInt(minorPart, 10);
  const patch = parseInt(patchPart, 10);

  if ([major, minor, patch].some((num) => Number.isNaN(num) || num < 0)) {
    throw new Error(`Invalid version "${version}". Expected semver like 1.2.6 for Android versionCode generation.`);
  }

  const semverCode = (major * 10000) + (minor * 100) + patch;
  const versionCode = LEGACY_ANDROID_VERSION_CODE_BASE + semverCode;

  if (versionCode > 2147483647) {
    throw new Error(`Android versionCode ${versionCode} exceeds 32-bit integer max.`);
  }

  return versionCode;
};

const getBundleId = () => {
  // Use production bundle for store/TestFlight builds
  if (IS_STORE_BUILD) return "com.wsustone.sapsgolfapp";
  if (IS_TESTING) return "com.wsustone.sapsgolfapp.testing";
  return "com.wsustone.sapsgolfapp";
};

const getPackageName = () => {
  // Align Android package with the same approach (though not used for TestFlight)
  if (IS_STORE_BUILD) return "com.wsustone.sapsgolfapp";
  if (IS_TESTING) return "com.wsustone.sapsgolfapp.testing";
  return "com.wsustone.sapsgolfapp";
};

export default {
  expo: {
    name: getAppName(),
    slug: "saps-golf-app",
    version: getVersion(),
    // Over-the-air updates: an update only reaches builds with the same app
    // version, so native changes always ship with a version bump.
    runtimeVersion: { policy: "appVersion" },
    updates: {
      url: "https://u.expo.dev/3ef19d9a-957f-4375-9f1c-11b2a646b0e9",
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0
    },
    orientation: "default",
    icon: "./assets/saps_512.png",
    userInterfaceStyle: "light",
    splash: {
      image: "./assets/saps_1024.png",
      resizeMode: "contain",
      backgroundColor: "#34C759"
    },
    assetBundlePatterns: [
      "**/*"
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: getBundleId(),
      buildNumber: getIosBuildNumber(),
      googleServicesFile: "./GoogleService-Info.plist",
      infoPlist: {
        // Required by App Store Connect to declare export compliance
        ITSAppUsesNonExemptEncryption: false,
        NSCalendarsUsageDescription: "Allow SAPS Golf to add match reminders to your calendar.",
        NSRemindersUsageDescription: "Allow SAPS Golf to set reminders for upcoming matches.",
        NSCameraUsageDescription: "Allow SAPS Golf to take photos of scorecards.",
        NSPhotoLibraryUsageDescription: "Allow SAPS Golf to select scorecard photos from your library.",
        NSLocationWhenInUseUsageDescription: "Allow SAPS Golf to show your distance to the green while playing.",
        UIApplicationSceneManifest: {
          UIApplicationSupportsMultipleScenes: false,
          UISceneConfigurations: {
            UIWindowSceneSessionRoleApplication: [
              {
                UISceneConfigurationName: "Default Configuration",
                UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate"
              }
            ]
          }
        }
      },
      entitlements: {
        "com.apple.developer.devicecheck.appattest-environment": "production"
      },
      deploymentTarget: "16.4"
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/saps_512.png",
        backgroundColor: "#34C759"
      },
      package: getPackageName(),
      versionCode: getAndroidVersionCode(),
      googleServicesFile: "./google-services.json",
      permissions: [
        "CAMERA",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE",
        "READ_CALENDAR",
        "WRITE_CALENDAR",
        "ACCESS_FINE_LOCATION",
        "ACCESS_COARSE_LOCATION"
      ]
    },
    web: {
      favicon: "./assets/favicon.png",
      bundler: "metro"
    },
    plugins: [
      "expo-dev-client",
      [
        "expo-build-properties",
        {
          ios: {
            useFrameworks: "dynamic"
          },
          // R8 code + resource shrinking for smaller, faster release builds
          // (Play Console: "Resource shrinking isn't enabled"). Release builds only.
          android: {
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true
          }
        }
      ],
      "expo-font",
      "expo-status-bar",
      "@react-native-community/datetimepicker",
      [
        "expo-location",
        {
          locationWhenInUsePermission: "Allow SAPS Golf to show your distance to the green while playing."
        }
      ],
      "@react-native-firebase/app",
      "@react-native-firebase/messaging",
      "@react-native-firebase/app-check",
      [
        "expo-notifications",
        {
          icon: "./assets/saps_512.png",
          color: "#1B5E20",
          defaultChannel: "default"
        }
      ],
      [
        "expo-calendar",
        {
          calendarPermission: "Allow SAPS Golf to access your calendar to add match reminders."
        }
      ],
      [
        "expo-image-picker",
        {
          "cameraPermission": "Allow SAPS Golf to take photos of scorecards.",
          "photosPermission": "Allow SAPS Golf to select scorecard photos from your library."
        }
      ],
      // Firebase manifest plugin MUST run last to ensure it modifies the final manifest
      "./plugins/withFirebaseManifest.js"
    ],
    extra: {
      supabaseUrl: process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '',
      supabaseKey: process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
      appVariant: process.env.APP_VARIANT || 'development',
      eas: {
        projectId: "3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
      }
    }
  }
};
