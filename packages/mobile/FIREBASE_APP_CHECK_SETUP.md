# Firebase App Check Setup Guide

## Overview

Firebase App Check helps protect your backend resources (Cloud Functions, FCM, etc.) from abuse by verifying that requests come from your authentic app. This guide covers the complete setup for both Android and iOS.

## What's Already Configured

✅ **Mobile App Code**
- `@react-native-firebase/app-check` package installed
- Plugin added to `app.config.js`
- App Check initialized in `App.js` (production builds only)
- iOS entitlements configured for App Attest

✅ **Android**
- SHA-256 fingerprint registered in Firebase Console
- Play Integrity provider enabled in Firebase App Check

## Firebase Console Setup

### Android - Play Integrity API

1. **Get SHA-256 Certificate Fingerprint**
   - Go to Google Play Console → Your App → Setup → App integrity
   - Copy the **SHA-256 certificate fingerprint** under "App signing"
   
2. **Register in Firebase**
   - Firebase Console → Project Settings → App Check
   - Click on your Android app
   - Select **Play Integrity** as the provider
   - Paste the SHA-256 fingerprint
   - Click **Save**

### iOS - App Attest (Recommended)

1. **Enable App Attest in Firebase**
   - Firebase Console → Project Settings → App Check
   - Click on your iOS app
   - Select **App Attest** as the provider
   - Click **Save**

2. **App Attest Requirements**
   - iOS 14.0+ required
   - Automatically uses DeviceCheck as fallback for iOS 11-13
   - Entitlements already configured in `app.config.js`

**Alternative: DeviceCheck Only**
- If you need iOS 11-13 support without App Attest
- Select **DeviceCheck** instead in Firebase Console
- Update `app.config.js` entitlements:
  ```js
  entitlements: {
    "com.apple.developer.devicecheck": true
  }
  ```

## How It Works

### Production Builds
```javascript
// App.js automatically activates App Check
if (!__DEV__) {
  appCheck()
    .activate(
      undefined, // Uses default provider (Play Integrity/App Attest)
      true       // Auto-refresh tokens
    )
}
```

### Development/Debug Builds
- App Check is **disabled** in `__DEV__` mode
- No attestation required during local development
- For testing with App Check enabled, use debug tokens:

```javascript
// For debug testing only
appCheck().activate(
  'YOUR_DEBUG_TOKEN_FROM_FIREBASE_CONSOLE',
  true
)
```

## Getting Debug Tokens (Optional)

If you need to test App Check in development:

1. Firebase Console → App Check → Apps → Your App
2. Click "Manage debug tokens"
3. Add a debug token
4. Use it in the `activate()` call during development

## Enforcement

Once both Android and iOS are configured:

1. **Firebase Console → App Check**
2. Click **"APIs"** tab
3. Enable enforcement for:
   - Cloud Messaging (FCM) - for push notifications
   - Cloud Functions - if using Firebase Functions
   - Any other Firebase services you use

⚠️ **Important:** Only enable enforcement after confirming both platforms are working, or legitimate users will be blocked.

## Verification

### Check App Check Status

```javascript
// In your app code
import appCheck from '@react-native-firebase/app-check';

appCheck()
  .getToken()
  .then(result => {
    console.log('App Check token:', result.token);
  })
  .catch(error => {
    console.error('App Check error:', error);
  });
```

### Monitor in Firebase Console

1. Firebase Console → App Check → Metrics
2. View attestation attempts, successes, and failures
3. Check for any blocked requests

## Troubleshooting

### Android Issues

**Error: "Play Integrity API not available"**
- Ensure device has Google Play Services
- Verify SHA-256 fingerprint matches the signing certificate
- Check that Play Integrity is enabled in Google Play Console

**Error: "App not registered"**
- Verify `google-services.json` is up to date
- Confirm package name matches Firebase project

### iOS Issues

**Error: "App Attest not available"**
- Requires iOS 14+
- Falls back to DeviceCheck on older iOS versions
- Verify entitlements are in the built app

**Error: "Invalid bundle identifier"**
- Ensure bundle ID in Firebase matches `app.config.js`
- Verify `GoogleService-Info.plist` is up to date

### General Issues

**Tokens not refreshing**
- Check that `autoRefresh: true` is set in `activate()`
- Verify network connectivity
- Check Firebase Console for service outages

**Requests blocked after enabling enforcement**
- Temporarily disable enforcement
- Check App Check metrics for failure reasons
- Verify both platforms are properly configured
- Test with debug tokens first

## Security Best Practices

1. **Never commit debug tokens** to version control
2. **Enable enforcement gradually** - test thoroughly first
3. **Monitor metrics** regularly for abuse patterns
4. **Rotate signing keys carefully** - update Firebase when you do
5. **Use App Attest** over DeviceCheck when possible (iOS 14+)

## Next Steps

After EAS builds complete:

1. ✅ Install production APK/IPA on physical devices
2. ✅ Verify App Check tokens are generated (check logs)
3. ✅ Test push notifications work with App Check active
4. ✅ Monitor Firebase Console metrics
5. ✅ Enable enforcement once confirmed working
6. ✅ Set up alerts for App Check failures

## References

- [Firebase App Check Docs](https://firebase.google.com/docs/app-check)
- [Play Integrity API](https://developer.android.com/google/play/integrity)
- [App Attest](https://developer.apple.com/documentation/devicecheck/establishing_your_app_s_integrity)
- [React Native Firebase App Check](https://rnfirebase.io/app-check/usage)
