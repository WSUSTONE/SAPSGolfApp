#!/bin/bash

# EAS Build Hook: Pre-install script to fix AndroidManifest.xml
# This runs before dependencies are installed

echo "EAS Build Hook: Preparing to fix AndroidManifest.xml after prebuild..."

if [ -n "$GOOGLE_SERVICES_JSON_BASE64" ]; then
  echo "EAS Build Hook: Reconstructing google-services.json from GOOGLE_SERVICES_JSON_BASE64"
  # Use EAS_BUILD_PROJECT_ROOT so the file lands next to app.config.js regardless of CWD
  node -e "
    const fs = require('fs');
    const dir = process.env.EAS_BUILD_PROJECT_ROOT || process.cwd();
    const dest = dir + '/google-services.json';
    fs.writeFileSync(dest, Buffer.from(process.env.GOOGLE_SERVICES_JSON_BASE64, 'base64').toString('utf8'));
    console.log('EAS Build Hook: google-services.json written to ' + dest);
  "
else
  echo "EAS Build Hook: GOOGLE_SERVICES_JSON_BASE64 not set, skipping google-services.json reconstruction"
fi
