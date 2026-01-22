# Testing Firebase App Check Locally

Firebase App Check can be tested in local development builds using debug tokens.

## iOS Local Testing

### Step 1: Run Your App in Debug Mode

```bash
npm run ios
# or
npx expo run:ios
```

### Step 2: Get the Debug Token from Console

When the app runs, check the Xcode console or Metro bundler logs. You'll see a message like:

```
[Firebase/AppCheck][I-FAA001001] Firebase App Check Debug Token: XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
```

Copy this debug token.

### Step 3: Register Debug Token in Firebase Console

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project: **wsustone-bc38b**
3. Navigate to **App Check** in the left sidebar
4. Click on your iOS app (`com.wsustone.sapsgolfapp`)
5. Click on the **Debug tokens** tab
6. Click **Add debug token**
7. Paste the token from Step 2
8. Give it a name (e.g., "Juston's iPhone")
9. Click **Save**

### Step 4: Restart Your App

Stop and restart your app. You should now see:

```
✅ Firebase App Check activated successfully
```

## Android Local Testing

### Step 1: Run Your App in Debug Mode

```bash
npm run android
# or
npx expo run:android
```

### Step 2: Get the Debug Token from Logcat

Check the Android logs (Metro bundler or `adb logcat`). You'll see:

```
D/FirebaseAppCheck: Firebase App Check debug token: XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
```

### Step 3: Register Debug Token in Firebase Console

Same process as iOS:
1. Firebase Console → App Check
2. Select Android app
3. Debug tokens tab → Add debug token
4. Paste token and save

### Step 4: Restart Your App

## Verifying App Check is Working

### Check Console Logs

You should see:
```
✅ Firebase App Check activated successfully
```

If you see an error:
```
❌ App Check activation failed: [error details]
```

This means either:
- Debug token not registered in Firebase Console
- App Check not enabled for your app in Firebase Console
- Wrong bundle identifier or package name

### Test with Firebase Services

Try using a Firebase service (like Cloud Messaging) that requires App Check. If App Check is working, the service should function normally.

## Production Builds

Production builds use different providers:

### iOS Production
- **App Attest** (iOS 14+) - Automatically configured
- **DeviceCheck** (iOS 11-13) - Fallback

### Android Production
- **Play Integrity API** - Automatically configured

No debug tokens needed for production builds - they use device attestation.

## Troubleshooting

### "App Check activation failed"

**Check:**
1. Is App Check enabled in Firebase Console for your app?
2. Is the debug token registered?
3. Is the bundle ID/package name correct?
4. Did you restart the app after adding the debug token?

### "Debug token not found"

The debug token is only printed once when the app first runs. To see it again:
1. Uninstall the app
2. Reinstall and run
3. Check logs immediately

### White Screen on iOS Production Build

If production builds show a white screen but debug builds work:
- App Attest might not be enabled in Firebase Console
- Temporarily disable App Check (set `&& false` in App.js line 58)
- Configure App Attest in Firebase Console
- Re-enable App Check

## References

- [iOS App Check Debug Provider](https://firebase.google.com/docs/app-check/ios/debug-provider)
- [Android App Check Debug Provider](https://firebase.google.com/docs/app-check/android/debug-provider)
- [App Check Documentation](https://firebase.google.com/docs/app-check)
