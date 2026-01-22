const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

module.exports = function withFirebaseManifest(config) {
  return withAndroidManifest(config, (config) => {
    const androidManifest = config.modResults;

    // Add tools namespace to manifest root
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

    // Find existing Firebase notification meta-data tags and add tools:replace
    let foundChannel = false;
    let foundColor = false;

    application['meta-data'].forEach((meta) => {
      if (!meta.$) return;
      
      const name = meta.$['android:name'];

      if (name === 'com.google.firebase.messaging.default_notification_channel_id') {
        meta.$['tools:replace'] = 'android:value';
        foundChannel = true;
      }

      if (name === 'com.google.firebase.messaging.default_notification_color') {
        meta.$['tools:replace'] = 'android:resource';
        foundColor = true;
      }
    });

    // If tags don't exist yet (they should be added by expo-notifications or firebase plugins),
    // add them ourselves with tools:replace already set
    if (!foundChannel) {
      application['meta-data'].push({
        $: {
          'android:name': 'com.google.firebase.messaging.default_notification_channel_id',
          'android:value': 'default',
          'tools:replace': 'android:value'
        }
      });
    }

    if (!foundColor) {
      application['meta-data'].push({
        $: {
          'android:name': 'com.google.firebase.messaging.default_notification_color',
          'android:resource': '@color/notification_icon_color',
          'tools:replace': 'android:resource'
        }
      });
    }

    return config;
  });
};
