# SAPS Golf - EAS Build & Publish Guide

## 🚀 Quick Start

### Prerequisites
1. Install EAS CLI: `npm install -g eas-cli`
2. Login to Expo: `eas login`
3. Configure your project: `eas build:configure`

### Environment Setup
1. Copy your actual Supabase credentials to `.env.testing` and `.env.production`
2. Update the Apple/Google Play credentials in `eas.json`

## 📱 Build Commands

### Development Builds
```bash
npm run build:dev          # Development client for both platforms
npm run build:preview      # Preview builds for testing
```

### Testing Builds
```bash
npm run build:test         # Testing build for both platforms
npm run build:test:android # Android testing build only
npm run build:test:ios     # iOS testing build only
```

### Production Builds
```bash
npm run build:prod         # Production build for both platforms (runs EAS profiles)
npm run build:prod:android # Android production build only
npm run build:prod:ios     # iOS production build only

# Direct Expo/EAS equivalents
npx expo run:ios --configuration Release              # Local release build via Xcode
eas build --platform ios --profile production         # Cloud build artifact for App Store/TestFlight
```

## 🚀 Publishing to Stores

### Testing/Internal Distribution
```bash
npm run submit:test         # Submit testing build to both stores
npm run submit:test:android # Submit to Google Play Internal Testing
npm run submit:test:ios     # Submit to TestFlight
```

### Production Release
```bash
npm run submit:prod         # Submit production build to both stores
npm run submit:prod:android # Submit to Google Play Store
npm run submit:prod:ios     # Submit to App Store
```

## 🔄 Over-the-Air Updates

### Testing Updates
```bash
npm run update:test         # Push update to testing branch
```

### Production Updates
```bash
npm run update:prod         # Push update to production branch
```

## 🛠️ Build Scripts & Direct Commands

### Windows (PowerShell)
```powershell
# Testing build
.\scripts\build-testing.ps1

# Production build
.\scripts\build-production.ps1

# Direct iOS production build
npx expo run:ios --configuration Release
```

### Universal (EAS CLI)
```powershell
# Trigger cloud build artifact for App Store/TestFlight
eas build --platform ios --profile production
```

### macOS/Linux (Bash)
```bash
# Testing build
./scripts/build-testing.sh

# Production build
./scripts/build-production.sh

# Direct iOS production build
npx expo run:ios --configuration Release
```

## 🏗️ Build Profiles Explained

### Development
- **Purpose**: Development client for local testing
- **Distribution**: Internal only
- **Features**: Hot reloading, debugging tools

### Preview
- **Purpose**: Internal testing and QA
- **Distribution**: Internal (APK/IPA files)
- **Features**: Production-like build for testing

### Testing
- **Purpose**: Beta testing and staging
- **Bundle ID**: `com.sapsgolf.app.testing`
- **Distribution**: TestFlight/Internal Testing
- **Features**: Separate app instance for testing

### Production
- **Purpose**: App Store release
- **Bundle ID**: `com.sapsgolf.app`
- **Distribution**: App Store/Google Play
- **Features**: Optimized, production-ready build

## 📋 Setup Checklist

### Before First Build
- [ ] Install EAS CLI: `npm install -g eas-cli`
- [ ] Login to Expo: `eas login`
- [ ] Update Supabase credentials in environment files
- [ ] Configure Apple Developer account credentials
- [ ] Configure Google Play Console credentials
- [ ] Test build with: `npm run build:preview`

### For App Store Submission
- [ ] Update app version in `package.json`
- [ ] Update Apple ID and Team ID in `eas.json`
- [ ] Prepare App Store Connect listing
- [ ] Run production build: `npm run build:prod`
- [ ] Submit to App Store: `npm run submit:prod:ios`

### For Google Play Submission
- [ ] Update app version in `package.json`
- [ ] Add Google Service Account JSON file
- [ ] Prepare Google Play Console listing
- [ ] Run production build: `npm run build:prod`
- [ ] Submit to Google Play: `npm run submit:prod:android`

## 🔧 Configuration Files

- **`eas.json`**: EAS build and submit configuration
- **`app.config.js`**: Expo app configuration with environment support
- **`.env.testing`**: Testing environment variables
- **`.env.production`**: Production environment variables

## 🎯 Best Practices

1. **Always test builds** with preview profile before production
2. **Use testing profile** for beta testing and QA
3. **Increment version numbers** for production releases
4. **Keep environment files secure** and never commit credentials
5. **Monitor build status** on EAS dashboard
6. **Test OTA updates** on testing branch first

## 🆘 Troubleshooting

### Common Issues
- **Build fails**: Check environment variables and credentials
- **Wrong bundle ID**: Verify `eas.json` profile configuration
- **Submission fails**: Check App Store Connect/Google Play Console setup
- **OTA update not working**: Ensure correct branch and runtime version

### Getting Help
- EAS Documentation: https://docs.expo.dev/build/introduction/
- Expo Forums: https://forums.expo.dev/
- Discord: https://chat.expo.dev/
