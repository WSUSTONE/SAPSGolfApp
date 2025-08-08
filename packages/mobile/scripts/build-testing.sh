#!/bin/bash

# SAPS Golf - Testing Build Script
echo "🏌️ Building SAPS Golf for Testing Environment..."

# Load testing environment variables
export $(cat .env.testing | xargs)

# Increment build number (optional)
# npm version patch --no-git-tag-version

echo "📱 Building for both platforms..."
eas build --profile testing --non-interactive

echo "✅ Testing build completed!"
echo "📧 Check your email or EAS dashboard for build status"
