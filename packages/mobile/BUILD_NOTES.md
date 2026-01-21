# Mobile Build Notes - Notifications & Calendar

## Current Status

### ✅ Completed
1. **Database Schema** - All tables created (`push_tokens`, `notifications`, `notification_preferences`, `calendar_events`)
2. **Notification Service** - Updated with Firebase FCM support and Expo fallback
3. **Calendar Service** - Native calendar integration via `expo-calendar`
4. **Test Screen** - Created `NotificationTestScreen` with full testing UI
5. **Navigation** - Test screen accessible from Information page (admin only)
6. **Firebase Config Files** - Both `google-services.json` and `GoogleService-Info.plist` in mobile root

### ⚠️ Build Issues

Local builds with `npm run android` are failing due to `expo prebuild` generating incomplete Android project files:

1. Missing color resources (`iconBackground`, `splashscreen_background`) - Fixed manually
2. Missing `BuildConfig` class in Kotlin - Current blocker
3. File lock issues on Windows with Gradle JAR files

These are known issues with `expo prebuild` when adding native modules like Firebase.

## Recommended Solution: EAS Build

Use Expo's cloud build service which handles all native dependencies correctly:

```bash
# Install EAS CLI globally (if not already)
npm install -g eas-cli

# Login to Expo account
eas login

# Build development version for Android
eas build --profile development --platform android

# Build will run in cloud and provide download link when complete
```

### Why EAS Build?
- ✅ Handles Firebase native modules correctly
- ✅ No local Android SDK/Gradle issues
- ✅ Consistent builds across machines
- ✅ Recommended by Expo for production apps

## What Works Without Rebuild

The following features work with the existing app build using Expo managed workflow:

- ✅ **Calendar Integration** - Full native calendar sync
- ✅ **Local Notifications** - Using `expo-notifications`
- ✅ **Database Integration** - All Supabase operations
- ✅ **Expo Push Tokens** - Fallback notification system

## What Requires EAS Build

- ⏳ **Firebase Cloud Messaging** - Remote push notifications
- ⏳ **Background Notification Handling** - FCM-specific features
- ⏳ **iOS Push Notifications** - Requires proper provisioning

## Testing Without Rebuild

You can test calendar and local notifications now:

1. Start dev server: `npx expo start`
2. Open existing app on device
3. Navigate to Information → Test Notifications & Calendar
4. Test calendar permissions and event creation
5. Test local notification scheduling

## Next Steps

1. **Option A: EAS Build (Recommended)**
   - Run `eas build --profile development --platform android`
   - Wait ~15-20 minutes for build
   - Download and install APK
   - Full Firebase support

2. **Option B: Test Without Firebase**
   - Use existing app build
   - Test calendar integration
   - Test local notifications
   - Skip Firebase features for now

3. **Later: Backend Integration**
   - Create Supabase Edge Function for sending notifications
   - Set up scheduled reminders
   - Add notification preferences UI
