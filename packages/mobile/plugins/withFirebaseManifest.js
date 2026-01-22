const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

module.exports = function withFirebaseManifest(config) {
  return withAndroidManifest(config, (config) => {
    const androidManifest = config.modResults;

    // Ensure tools namespace exists
    if (!androidManifest.manifest.$) {
      androidManifest.manifest.$ = {};
    }
    androidManifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    // Get the application element
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);

    // Ensure meta-data array exists
    if (!application['meta-data']) {
      application['meta-data'] = [];
    }

    // Process existing meta-data tags
    application['meta-data'].forEach((meta) => {
      if (!meta.$) return;
      
      const name = meta.$['android:name'];

      // Add tools:replace for Firebase notification channel
      if (name === 'com.google.firebase.messaging.default_notification_channel_id') {
        meta.$['tools:replace'] = 'android:value';
      }

      // Add tools:replace for Firebase notification color
      if (name === 'com.google.firebase.messaging.default_notification_color') {
        meta.$['tools:replace'] = 'android:resource';
      }
    });

    return config;
  });
};
