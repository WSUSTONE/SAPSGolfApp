# Mobile App Download Links Configuration

The mobile app download links on the "Get Mobile App" page can now be configured via environment variables without requiring a full redeploy.

## Environment Variables

### Android Links
- **`VITE_ANDROID_PLAY_STORE_URL`** - Direct link to the app on Google Play Store
  - Default: `https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp`
  
- **`VITE_ANDROID_JOIN_TESTING_URL`** - Link to join the Android testing program
  - Default: `https://play.google.com/apps/testing/com.wsustone.sapsgolfapp`

### iOS Links
- **`VITE_IOS_TESTFLIGHT_URL`** - Link to download TestFlight from the App Store
  - Default: `https://apps.apple.com/us/app/testflight/id899247664`
  
- **`VITE_IOS_INVITE_EMAIL`** - Email address for requesting iOS TestFlight invites
  - Default: `justonmorgan@gmail.com`

## How to Update Links Without Redeploying

### For Vercel
1. Go to your project settings in Vercel dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add or update the environment variable (e.g., `VITE_ANDROID_PLAY_STORE_URL`)
4. Set the value to your new URL
5. **Important**: Trigger a redeploy for the changes to take effect
   - Go to **Deployments** tab
   - Click the three dots on the latest deployment
   - Select **Redeploy**

### For Netlify
1. Go to your site settings in Netlify dashboard
2. Navigate to **Site settings** → **Environment variables**
3. Add or update the environment variable
4. Trigger a redeploy:
   - Go to **Deploys** tab
   - Click **Trigger deploy** → **Clear cache and deploy site**

### For Other Hosting Platforms
Most hosting platforms support environment variables. The process is similar:
1. Find the environment variables section in your hosting dashboard
2. Add/update the `VITE_*` variables
3. Trigger a redeploy (usually required for env var changes)

## Local Development

Create a `.env.local` file in the `packages/web` directory:

```bash
# .env.local
VITE_ANDROID_PLAY_STORE_URL=https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp
VITE_ANDROID_JOIN_TESTING_URL=https://play.google.com/apps/testing/com.wsustone.sapsgolfapp
VITE_IOS_TESTFLIGHT_URL=https://apps.apple.com/us/app/testflight/id899247664
VITE_IOS_INVITE_EMAIL=your-email@example.com
```

**Note**: `.env.local` is gitignored and won't be committed to the repository.

## Why This Approach?

- **No code changes needed**: Update links by changing environment variables only
- **Faster updates**: Redeploy is much faster than a full code change + build + deploy cycle
- **Flexibility**: Different environments (staging, production) can have different links
- **Fallback defaults**: If environment variables aren't set, sensible defaults are used

## Example Use Cases

1. **Switching from testing to production**: Update `VITE_ANDROID_PLAY_STORE_URL` to point to the production app instead of testing track
2. **Changing testing program**: Update `VITE_ANDROID_JOIN_TESTING_URL` if you change the testing program structure
3. **Updating contact email**: Change `VITE_IOS_INVITE_EMAIL` if the TestFlight admin email changes
