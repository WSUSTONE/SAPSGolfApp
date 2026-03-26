# Banner System Deployment Guide

This guide walks you through deploying the admin-managed banner system for SAPS Golf App.

## Overview

The banner system allows admins to create and manage notification banners that display across both web and mobile apps. Features include:

- ✅ Admin UI for creating/editing banners
- ✅ Scheduling (start/end dates)
- ✅ Auto-hide functionality
- ✅ Persistent dismissal (users can close and won't see again)
- ✅ Multiple severity levels (info, success, warning, error)
- ✅ Real-time updates across all platforms

---

## Step 1: Deploy Database Schema

Run this SQL in your Supabase SQL Editor:

**File:** `packages/shared/docs/sql/create_banner_messages_table.sql`

This creates:
- `banner_messages` table
- RLS policies (anyone can read active banners, only admins can manage)
- `get_active_banner()` function
- Indexes and triggers

---

## Step 2: Add Banner Management to Admin Menu

You'll need to add a route to the Banner Management page in your admin section.

### Web

Add to your admin routes (likely in `App.tsx` or admin routing file):

```tsx
import BannerManagement from './pages/admin/BannerManagement';

// In your admin routes:
<Route path="/admin/banners" element={<BannerManagement />} />
```

Add to admin navigation menu:
```tsx
<MenuItem onClick={() => navigate('/admin/banners')}>
  Banner Management
</MenuItem>
```

---

## Step 3: Integrate Banner Display

### Web Integration

**Option A: Add to Layout Component**

Find your main Layout component (e.g., `src/components/Layout.tsx`) and add:

```tsx
import MessageBanner from './MessageBanner';
import { useActiveBanner } from '../hooks/useActiveBanner';

export default function Layout({ children }) {
  const { banner } = useActiveBanner();

  return (
    <Box>
      <AppBar>...</AppBar>
      
      {/* Add banner here */}
      {banner && (
        <MessageBanner
          message={banner.message}
          severity={banner.severity}
          storageKey={banner.storage_key || undefined}
          autoHideDuration={banner.auto_hide_duration || undefined}
        />
      )}
      
      <Box component="main">
        {children}
      </Box>
    </Box>
  );
}
```

**Option B: Add to App.tsx (Global)**

```tsx
import MessageBanner from './components/MessageBanner';
import { useActiveBanner } from './hooks/useActiveBanner';

function App() {
  const { banner } = useActiveBanner();

  return (
    <>
      {banner && (
        <MessageBanner
          message={banner.message}
          severity={banner.severity}
          storageKey={banner.storage_key || undefined}
          autoHideDuration={banner.auto_hide_duration || undefined}
        />
      )}
      <Routes>
        {/* Your routes */}
      </Routes>
    </>
  );
}
```

### Mobile Integration

Add to your `App.js`:

```javascript
import MessageBanner from './src/components/MessageBanner';
import { supabase } from './src/config/supabase';

function AppContent() {
  const { user } = useAuth();
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    fetchActiveBanner();

    // Subscribe to banner changes
    const subscription = supabase
      .channel('banner_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'banner_messages',
      }, () => {
        fetchActiveBanner();
      })
      .subscribe();

    return () => subscription.unsubscribe();
  }, []);

  const fetchActiveBanner = async () => {
    try {
      const { data } = await supabase.rpc('get_active_banner');
      setBanner(data && data.length > 0 ? data[0] : null);
    } catch (err) {
      console.error('Error fetching banner:', err);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Add banner at the top */}
      {banner && (
        <MessageBanner
          message={banner.message}
          severity={banner.severity}
          storageKey={banner.storage_key}
          autoHideDuration={banner.auto_hide_duration}
        />
      )}
      
      <NavigationContainer>
        {/* Your navigation */}
      </NavigationContainer>
    </View>
  );
}
```

---

## Step 4: Test the System

1. **Deploy SQL** - Run the SQL script in Supabase
2. **Navigate to Admin** - Go to `/admin/banners` (or wherever you added the route)
3. **Create a Test Banner**:
   - Message: "Welcome to the new banner system!"
   - Severity: Info
   - Active: Yes
   - Leave other fields empty for now
4. **Check Web App** - Refresh and you should see the banner
5. **Check Mobile App** - Restart and you should see the banner
6. **Test Dismissal** - Click the X to close, refresh - it should stay closed
7. **Test Scheduling** - Create a banner with start/end dates
8. **Test Auto-Hide** - Create a banner with auto_hide_duration: 5000 (5 seconds)

---

## Usage Examples

### Announcement Banner
```
Message: "🎉 Season 2025 signup is now open! Click here to register."
Severity: success
Active: Yes
Storage Key: season-2025-signup
```

### Maintenance Warning
```
Message: "⚠️ Scheduled maintenance Sunday 2AM-4AM EST. App may be unavailable."
Severity: warning
Active: Yes
Start Date: (3 days before maintenance)
End Date: (day of maintenance)
Storage Key: maintenance-jan-2025
```

### Temporary Success Message
```
Message: "✅ New feature: Tournament brackets are now available!"
Severity: info
Active: Yes
Auto-Hide Duration: 10000 (10 seconds)
Storage Key: tournament-brackets-launch
```

### Critical Alert
```
Message: "❌ We're experiencing issues with score submission. Our team is working on it."
Severity: error
Active: Yes
(No storage key - can't be dismissed until fixed)
```

---

## Admin Features

### Banner Management Page

- **Create** - Add new banners with full configuration
- **Edit** - Modify existing banners
- **Toggle Active** - Quick on/off switch
- **Delete** - Remove banners permanently
- **Schedule** - Set start/end dates for automatic display
- **Real-time Updates** - Changes appear immediately on all platforms

### Banner Fields

| Field | Description | Example |
|-------|-------------|---------|
| Message | Banner text | "Welcome to SAPS Golf!" |
| Severity | Visual style | info, success, warning, error |
| Active | Show/hide toggle | true/false |
| Start Date | When to start showing | 2025-02-01 |
| End Date | When to stop showing | 2025-02-28 |
| Storage Key | Unique dismissal key | "season-signup-2025" |
| Auto-Hide | Milliseconds to auto-hide | 5000 (5 seconds) |

---

## Troubleshooting

### TypeScript Errors

After deploying the SQL, you may see TypeScript errors about `banner_messages` not existing. These will resolve once:
1. The table is created in Supabase
2. You regenerate TypeScript types (if using Supabase CLI)

To regenerate types:
```bash
npx supabase gen types typescript --project-id YOUR_PROJECT_ID > types.ts
```

### Banner Not Showing

1. Check banner is **Active** in admin panel
2. Check **Start Date** hasn't passed yet (or is null)
3. Check **End Date** hasn't expired (or is null)
4. Check browser console for errors
5. Verify RLS policies allow reading

### Banner Shows After Dismissal

1. Check **Storage Key** is set and unique
2. Clear localStorage (web) or AsyncStorage (mobile)
3. Verify dismissal is being saved

---

## Files Created

### Database
- `packages/shared/docs/sql/create_banner_messages_table.sql`
- `packages/shared/docs/db-schema.md` (updated)

### Web
- `packages/web/src/components/MessageBanner.tsx`
- `packages/web/src/hooks/useActiveBanner.ts`
- `packages/web/src/pages/admin/BannerManagement.tsx`

### Mobile
- `packages/mobile/src/components/MessageBanner.js`

### Documentation
- `packages/shared/docs/MESSAGE_BANNER_USAGE.md`
- `packages/shared/docs/BANNER_SYSTEM_DEPLOYMENT.md` (this file)

---

## Next Steps

1. ✅ Deploy SQL to Supabase
2. ✅ Add admin route for Banner Management
3. ✅ Integrate banner display in Layout/App
4. ✅ Test creating and displaying banners
5. ✅ Create your first announcement banner!

---

## Support

For questions or issues:
- Check `MESSAGE_BANNER_USAGE.md` for component API
- Review `db-schema.md` for database structure
- Test in development before deploying to production
