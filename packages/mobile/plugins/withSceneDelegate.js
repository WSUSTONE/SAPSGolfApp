const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SCENE_DELEGATE = `class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: nil)
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else { return }
    _ = RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = RCTLinkingManager.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}

`;

const FIREBASE_APP_CHECK_BLOCK = `// @generated begin @react-native-firebase/app-check - expo prebuild (DO NOT MODIFY) sync-cf2eb2cc4ab0c44de03d7c0dddc7165fa89d986f
RNFBAppCheckModule.sharedInstance()
    FirebaseApp.configure()
// @generated end @react-native-firebase/app-check
`;

module.exports = function withSceneDelegate(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const file = path.join(
        config.modRequest.platformProjectRoot,
        config.modRequest.projectName,
        'AppDelegate.swift'
      );
      if (!fs.existsSync(file)) return config;

      let src = fs.readFileSync(file, 'utf-8');
      if (src.includes('class SceneDelegate')) return config;

      src = src.replace(/^[ \t]*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n/m, '');
      src = src.replace(/^[ \t]*factory\.startReactNative\([\s\S]*?launchOptions: launchOptions\)\n/m, '');
      src = src.replace(/\nclass ReactNativeDelegate/, `\n${SCENE_DELEGATE}class ReactNativeDelegate`);

      if (!src.includes('@react-native-firebase/app-check - expo prebuild')) {
        src = src.replace(/(#if os\(iOS\) \|\| os\(tvOS\)\n)/, `$1${FIREBASE_APP_CHECK_BLOCK}`);
      }

      fs.writeFileSync(file, src);
      return config;
    },
  ]);
};
