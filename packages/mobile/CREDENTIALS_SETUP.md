# SAPS Golf - Credentials Setup Guide

## 🍎 iOS/Apple Setup

### Step 1: Apple Developer Account
1. **Sign up for Apple Developer Program**: https://developer.apple.com/programs/
   - Cost: $99/year
   - Required for App Store distribution

2. **Find Your Apple Team ID**:
   - Go to: https://developer.apple.com/account/
   - Navigate to: Membership → Team ID
   - Copy the Team ID (`P2QG4DQU2L`)

### Step 2: App Store Connect
1. **Create App in App Store Connect**: https://appstoreconnect.apple.com/
   - App Name: "SAPS Golf"
   - Bundle ID: `com.wsuston.sapsgolf.app`
   - SKU: `wsustone.golfsapsapp`
   - Copy the **App Store Connect App ID** (`6747824510`)

2. **Create Testing App** (Optional): Not set up for now
   - App Name: "SAPS Golf (Testing)"
   - Bundle ID: `com.wsuston.sapsgolf.app.testing`
   - SKU: `saps-golf-app-testing`

### Step 3: Update eas.json
```json
"submit": {
  "production": {
    "ios": {
      "appleId": "juston@wsuston.com",
      "ascAppId": "6747824510",
      "appleTeamId": "P2QG4DQU2L"
    }
  }
}
```

## 🤖 Android/Google Play Setup

### Step 1: Google Play Console Account
1. **Sign up for Google Play Console**: https://play.google.com/console/
   - Cost: $25 one-time fee
   - Required for Google Play distribution

### Step 2: Create Apps in Google Play Console
1. **Production App**:
   - App name: "SAPS Golf"
   - Package name: `com.wsuston.sapsgolf.app`

2. **Testing App**:
   - App name: "SAPS Golf Testing"
   - Package name: `com.wsuston.sapsgolf.app.testing`

### Step 3: Create Google Service Account
1. **Go to Google Cloud Console**: https://console.cloud.google.com/
2. **Create new project** or select existing project
3. **Enable Google Play Developer API**:
   - Go to: APIs & Services → Library
   - Search: "Google Play Developer API"
   - Click "Enable"

4. **Create Service Account**:
   - Go to: IAM & Admin → Service Accounts
   - Click "Create Service Account"
   - Name: `saps-golf-play-console`
   - Role: `Service Account User`
   - Create and download JSON key file 

5. **Grant Access in Google Play Console**:
   - Go to: Google Play Console → Setup → API access
   - Link the service account
   - Grant permissions: "Release apps to production"

6. **Save JSON file**:
   - Save as: `google-service-account.json`
   - Place in: `packages/mobile/` (DO NOT commit to git!)

### Step 4: Update eas.json
```json
"submit": {
  "production": {
    "android": {
      "serviceAccountKeyPath": "./google-service-account.json",
      "track": "production"
    }
  }
}
```

## 🔧 Expo/EAS Setup

### Step 1: Expo Account
1. **Create Expo account**: https://expo.dev/signup
2. **Install EAS CLI**: `npm install -g eas-cli`
3. **Login**: `eas login`

### Step 2: Create/Link EAS Project
1. **Initialize project**: `eas build:configure`
2. **Note your project ID** from the output
3. **Update app.config.js**:
```javascript
extra: {
  eas: {
    projectId: "your-actual-project-id-here"
  }
}
```

## 📋 Complete Credentials Checklist

### ✅ Apple/iOS
- [ ] Apple Developer Program membership ($99/year)
- [ ] Apple ID: `_________________`
- [ ] Apple Team ID: `_________________`
- [ ] App Store Connect App ID (Production): `_________________`
- [ ] App Store Connect App ID (Testing): `_________________`

### ✅ Google/Android
- [ ] Google Play Console account ($25 one-time)
- [ ] Google Service Account JSON file downloaded
- [ ] Service account linked in Google Play Console
- [ ] Production app created: `com.sapsgolf.app`
- [ ] Testing app created: `com.sapsgolf.app.testing`

### ✅ Expo/EAS
- [ ] Expo account created
- [ ] EAS CLI installed: `npm install -g eas-cli`
- [ ] Logged in: `eas login`
- [ ] Project ID: `_________________`

## 🔐 Security Notes

### Files to Keep Secret (DO NOT commit to git):
- `google-service-account.json`
- `.env.production` (with real credentials)
- `.env.testing` (with real credentials)

### Add to .gitignore:
```
# Credentials
google-service-account.json
.env.production
.env.testing
```

## 🚀 First Build Test

Once you have all credentials:

1. **Update environment files** with real Supabase credentials
2. **Update eas.json** with your Apple/Google credentials
3. **Test preview build**: `npm run build:preview`
4. **Test production build**: `npm run build:prod`

## 📞 Support Resources

- **Expo Documentation**: https://docs.expo.dev/build/introduction/
- **Apple Developer Support**: https://developer.apple.com/support/
- **Google Play Support**: https://support.google.com/googleplay/android-developer/
- **EAS Build Issues**: https://github.com/expo/eas-cli/issues
