const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withFirebaseManifest(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const manifestPath = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'AndroidManifest.xml'
      );

      if (fs.existsSync(manifestPath)) {
        let manifestContent = fs.readFileSync(manifestPath, 'utf-8');

        // Add tools namespace if not present
        if (!manifestContent.includes('xmlns:tools')) {
          manifestContent = manifestContent.replace(
            '<manifest',
            '<manifest xmlns:tools="http://schemas.android.com/tools"'
          );
        }

        // Add tools:replace to Firebase notification channel - exact string match
        if (manifestContent.includes('com.google.firebase.messaging.default_notification_channel_id')) {
          manifestContent = manifestContent.replace(
            'android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default"/>',
            'android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default" tools:replace="android:value"/>'
          );
        }

        // Add tools:replace to Firebase notification color - exact string match
        if (manifestContent.includes('com.google.firebase.messaging.default_notification_color')) {
          manifestContent = manifestContent.replace(
            'android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/notification_icon_color"/>',
            'android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/notification_icon_color" tools:replace="android:resource"/>'
          );
        }

        fs.writeFileSync(manifestPath, manifestContent);
        console.log('✅ Added tools:replace attributes to Firebase meta-data tags');
      }

      return config;
    },
  ]);
};
