#!/bin/bash

# SAPS Golf - Production Build Script
echo "🏌️ Building SAPS Golf for Production Environment..."

# Load production environment variables
export $(cat .env.production | xargs)

# Increment version for production release
echo "📈 Incrementing version number..."
npm version patch --no-git-tag-version

echo "📱 Building for both platforms..."
eas build --profile production --non-interactive

echo "✅ Production build completed!"
echo "📧 Check your email or EAS dashboard for build status"
echo "🚀 Ready for App Store submission!"
