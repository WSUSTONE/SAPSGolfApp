export default {
  name: "SAPS Golf",
  slug: "saps-golf-app",
  version: "1.1.2",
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
  runtimeVersion: "1.1.2",
  web: {
    favicon: "./assets/sapslogo.png"
  },
  owner: "wsustone",
  extra: {
    eas: {
      projectId: "3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
    }
  },
  updates: {
    url: "https://u.expo.dev/3ef19d9a-957f-4375-9f1c-11b2a646b0e9"
  },
  android: {
    package: "com.wsustone.sapsgolfapp",
    versionCode: 15,
    adaptiveIcon: {
      foregroundImage: "./assets/sapslogo_square.png",
      backgroundColor: "#ffffff"
    },
    // Disable Hermes to fix property descriptor conflicts
    jsEngine: "jsc",
    // Disable new React Native architecture (Fabric) to fix ReactFabric errors
    newArchEnabled: false
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.wsustone.sapsgolfapp",
    buildNumber: "15",
    infoPlist: {
      NSCameraUsageDescription: "This app uses the camera to scan QR codes."
    },
    // Disable Hermes to fix property descriptor conflicts
    jsEngine: "jsc",
    // Disable new React Native architecture (Fabric) to fix ReactFabric errors
    newArchEnabled: false
  }
};
