# Edge Functions Setup Guide

## Overview

This guide covers deploying and configuring the push notification Edge Functions for SAPS Golf.

## Prerequisites

1. **Supabase CLI** installed: `npm install -g supabase`
2. **Firebase Service Account JSON** from Firebase Console
3. **Supabase project** linked: `supabase link --project-ref YOUR_PROJECT_REF`

## Edge Functions

### 1. send-push-notification
Sends push notifications via Firebase Cloud Messaging (FCM) to specified players.

**Endpoint:** `https://YOUR_PROJECT.supabase.co/functions/v1/send-push-notification`

**Request Body:**
```json
{
  "player_ids": ["uuid1", "uuid2"],
  "title": "Match Reminder",
  "body": "Your match starts in 1 hour!",
  "notification_type": "match_reminder",
  "data": {
    "match_id": "uuid",
    "custom_field": "value"
  }
}
```

**Response:**
```json
{
  "success": true,
  "sent": 2,
  "failed": 0,
  "total": 2
}
```

### 2. schedule-match-reminders
Automated cron job that sends match reminders (24hr and 1hr before matches).

**Endpoint:** `https://YOUR_PROJECT.supabase.co/functions/v1/schedule-match-reminders`

**Trigger:** Cron schedule (recommended: every 5 minutes)

**Response:**
```json
{
  "success": true,
  "reminders_24h": 3,
  "reminders_1h": 2,
  "total_sent": 15
}
```

### 3. golf-course-api
Proxies GolfCourseAPI (api.golfcourseapi.com) for the web admin course import so the API key never ships in the client bundle. Admins only (`is_app_admin()`); returns GolfCourseAPI's body and status unchanged.

**Secret:** `GOLFCOURSE_API_KEY`

**Request Body:** `{ "action": "search", "query": "Heron Lakes" }` or `{ "action": "course", "id": "hw86dvnt" }`

```bash
supabase secrets set GOLFCOURSE_API_KEY=<key> --project-ref sqqpnlotyyootgdjzqkz
supabase functions deploy golf-course-api --project-ref sqqpnlotyyootgdjzqkz
```

## Deployment Steps

### Step 1: Set Firebase Service Account Secret

1. Get your Firebase service account JSON:
   - Go to Firebase Console → Project Settings → Service Accounts
   - Click "Generate New Private Key"
   - Save the JSON file

2. Set as Supabase secret:
```bash
# Copy the entire JSON content (minified, no newlines)
supabase secrets set FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"your-project",...}'
```

### Step 2: Deploy Edge Functions

```bash
# Deploy send-push-notification
supabase functions deploy send-push-notification

# Deploy schedule-match-reminders
supabase functions deploy schedule-match-reminders
```

### Step 3: Set Up Cron Job for Match Reminders

In Supabase Dashboard → Database → Extensions:

1. Enable `pg_cron` extension
2. Create cron job:

```sql
-- Run every 5 minutes
SELECT cron.schedule(
  'match-reminders',
  '*/5 * * * *',
  $$
  SELECT
    net.http_post(
      url:='https://YOUR_PROJECT.supabase.co/functions/v1/schedule-match-reminders',
      headers:='{"Content-Type": "application/json", "Authorization": "Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb
    ) as request_id;
  $$
);
```

### Step 4: Apply SQL Functions

Run the notification preferences SQL:

```bash
psql YOUR_DATABASE_URL < packages/shared/docs/sql/notification_preferences_functions.sql
```

Or via Supabase Dashboard → SQL Editor:
- Copy contents of `notification_preferences_functions.sql`
- Paste and run

## Testing

### Test Send Push Notification

```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/send-push-notification \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "player_ids": ["YOUR_PLAYER_UUID"],
    "title": "Test Notification",
    "body": "This is a test notification",
    "notification_type": "general"
  }'
```

### Test Match Reminders

```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/schedule-match-reminders \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY"
```

### Test Notification Preferences

```sql
-- Get preferences
SELECT * FROM get_notification_preferences('YOUR_PLAYER_UUID');

-- Update preferences
SELECT update_notification_preferences(
  'YOUR_PLAYER_UUID',
  p_match_reminders := false,
  p_tee_time_changes := true
);
```

## Environment Variables

The Edge Functions use these environment variables (automatically available):

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key (for internal calls)
- `FIREBASE_SERVICE_ACCOUNT` - Firebase service account JSON (set manually)

## Monitoring

### View Function Logs

```bash
# Real-time logs
supabase functions logs send-push-notification --follow

# Last 100 logs
supabase functions logs schedule-match-reminders --limit 100
```

### Check Cron Job Status

```sql
-- View scheduled jobs
SELECT * FROM cron.job;

-- View job run history
SELECT * FROM cron.job_run_details 
ORDER BY start_time DESC 
LIMIT 10;
```

## Troubleshooting

### Function Fails with "FIREBASE_SERVICE_ACCOUNT not configured"

**Solution:** Set the secret properly:
```bash
supabase secrets set FIREBASE_SERVICE_ACCOUNT='YOUR_MINIFIED_JSON'
```

### No notifications sent

**Possible causes:**
1. No active push tokens in database
2. Player has notifications disabled in preferences
3. FCM token expired or invalid

**Check:**
```sql
-- Check active tokens
SELECT * FROM push_tokens WHERE is_active = true;

-- Check preferences
SELECT * FROM notification_preferences;

-- Check recent notifications
SELECT * FROM notifications ORDER BY created_at DESC LIMIT 10;
```

### Cron job not running

**Check:**
```sql
-- Verify cron extension is enabled
SELECT * FROM pg_extension WHERE extname = 'pg_cron';

-- Check job schedule
SELECT * FROM cron.job WHERE jobname = 'match-reminders';

-- Check for errors
SELECT * FROM cron.job_run_details 
WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'match-reminders')
ORDER BY start_time DESC;
```

## Security Notes

1. **Service Role Key** - Only use in server-side code, never expose to clients
2. **Firebase Service Account** - Keep secret, has full Firebase access
3. **RLS Policies** - Ensure proper Row Level Security on all tables
4. **Function Auth** - Edge Functions require proper authorization headers

## Next Steps

After deployment:

1. ✅ Test notifications with test players
2. ✅ Verify cron job runs successfully
3. ✅ Monitor logs for errors
4. ✅ Add notification preferences UI to mobile app
5. ✅ Add "Add to Calendar" buttons to match screens
6. ✅ Test on physical devices with production build

## Support

- Supabase Docs: https://supabase.com/docs/guides/functions
- Firebase FCM Docs: https://firebase.google.com/docs/cloud-messaging
- Deno Deploy: https://deno.com/deploy/docs
