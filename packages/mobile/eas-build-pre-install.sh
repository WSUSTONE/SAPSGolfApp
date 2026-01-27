#!/bin/bash

# EAS Build Hook: Pre-install script to fix AndroidManifest.xml
# This runs before dependencies are installed

echo "EAS Build Hook: Preparing to fix AndroidManifest.xml after prebuild..."

if [ -n "$GOOGLE_SERVICES_JSON_BASE64" ]; then
  echo "EAS Build Hook: Reconstructing google-services.json from GOOGLE_SERVICES_JSON_BASE64"
  node -e "const fs=require('fs'); const b=process.env.GOOGLE_SERVICES_JSON_BASE64; fs.writeFileSync('google-services.json', Buffer.from(b,'base64').toString('utf8'));"
fi
