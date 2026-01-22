#!/bin/bash

# EAS Build Hook: Post-install script to fix AndroidManifest.xml
# This runs after dependencies are installed but before the build

set -e

echo "EAS Build Hook: Fixing AndroidManifest.xml for Firebase..."

MANIFEST_PATH="android/app/src/main/AndroidManifest.xml"

if [ -f "$MANIFEST_PATH" ]; then
  echo "Found AndroidManifest.xml at $MANIFEST_PATH"
  
  # Add tools namespace if not present
  if ! grep -q 'xmlns:tools' "$MANIFEST_PATH"; then
    echo "Adding tools namespace..."
    sed -i 's/<manifest/<manifest xmlns:tools="http:\/\/schemas.android.com\/tools"/g' "$MANIFEST_PATH"
  fi
  
  # Add tools:replace to Firebase notification channel
  if grep -q 'com.google.firebase.messaging.default_notification_channel_id' "$MANIFEST_PATH"; then
    echo "Adding tools:replace to notification channel..."
    sed -i 's/android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default"\/>/android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default" tools:replace="android:value"\/>/g' "$MANIFEST_PATH"
  fi
  
  # Add tools:replace to Firebase notification color
  if grep -q 'com.google.firebase.messaging.default_notification_color' "$MANIFEST_PATH"; then
    echo "Adding tools:replace to notification color..."
    sed -i 's/android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color\/notification_icon_color"\/>/android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color\/notification_icon_color" tools:replace="android:resource"\/>/g' "$MANIFEST_PATH"
  fi
  
  echo "AndroidManifest.xml fixed successfully!"
  
  # Show the relevant lines for verification
  echo "Verification - Firebase meta-data tags:"
  grep -A 0 'com.google.firebase.messaging.default_notification' "$MANIFEST_PATH" || true
else
  echo "WARNING: AndroidManifest.xml not found at $MANIFEST_PATH"
  echo "This script should run after expo prebuild"
fi

exit 0
