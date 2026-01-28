# Push Notifications & Calendar Integration Setup Guide

This guide covers setting up Firebase Cloud Messaging (FCM) for push notifications and native calendar sync for the SAPS Golf mobile app.

## Overview

### Features
1. **Push Notifications** (Firebase Cloud Messaging)
   - Match reminders (24 hours before)
   - Signup deadline reminders
   - Payment reminders
   - Tee time change alerts
   - Admin messages
   - Score posted notifications

2. **Native Calendar Sync** (expo-calendar)
   - Add matches to device calendar
   - Add tournament events
   - Auto-update when schedule changes
   - Reminder alerts via native calendar

---

## Part 1: Database Setup

### Run the SQL Migration

Execute the SQL file in Supabase SQL Editor:
```
packages/shared/docs/sql/create_notifications_tables.sql
```

This creates:
- `push_tokens` - Stores FCM tokens per device
- `notifications` - Notification history and queue
- `notification_preferences` - Per-player settings
- `calendar_events` - Tracks synced calendar events

---

## Part 2: Firebase Setup

### Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" or select existing project
3. Enable Google Analytics (optional)

### Step 2: Add iOS App

1. In Firebase Console, click "Add app" → iOS
2. Enter iOS bundle ID: `com.sapsgolf.mobile` (or your bundle ID)
3. Download `GoogleService-Info.plist`
4. Place in `packages/mobile/ios/` directory

### Step 3: Add Android App

1. In Firebase Console, click "Add app" → Android
2. Enter Android package name: `com.sapsgolf.mobile`
3. Download `google-services.json`
4. Place in `packages/mobile/android/app/` directory

### Step 4: Get Server Key

1. In Firebase Console → Project Settings → Cloud Messaging
2. Copy the "Server key" (or create a new one)
3. Store securely - needed for sending notifications from backend

### Step 5: Install Dependencies

```bash
cd packages/mobile

# Install Firebase messaging
npx expo install @react-native-firebase/app @react-native-firebase/messaging

# Install expo-notifications for local notifications
npx expo install expo-notifications expo-device

# Install expo-calendar for calendar sync
npx expo install expo-calendar
```

### Step 6: Configure app.json

Add to `packages/mobile/app.json`:

```json
{
  "expo": {
    "plugins": [
      "@react-native-firebase/app",
      "@react-native-firebase/messaging",
      [
        "expo-notifications",
        {
          "icon": "./assets/notification-icon.png",
          "color": "#1B5E20",
          "sounds": ["./assets/notification-sound.wav"]
        }
      ],
      [
        "expo-calendar",
        {
          "calendarPermission": "Allow SAPS Golf to access your calendar to add match reminders."
        }
      ]
    ],
    "android": {
      "googleServicesFile": "./android/app/google-services.json"
    },
    "ios": {
      "googleServicesFile": "./ios/GoogleService-Info.plist"
    }
  }
}
```

---

## Part 3: Mobile Implementation

### Notification Service

Create `packages/mobile/src/services/notificationService.js`:

```javascript
import messaging from '@react-native-firebase/messaging';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from '../config/supabase';

// Configure notification handling
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

class NotificationService {
  constructor() {
    this.notificationListener = null;
    this.responseListener = null;
  }

  // Request permission and get FCM token
  async registerForPushNotifications(playerId) {
    if (!Device.isDevice) {
      console.log('Push notifications require a physical device');
      return null;
    }

    // Request permission
    const authStatus = await messaging().requestPermission();
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;

    if (!enabled) {
      console.log('Push notification permission denied');
      return null;
    }

    // Get FCM token
    const token = await messaging().getToken();
    
    // Save token to database
    await this.saveToken(playerId, token);
    
    // Listen for token refresh
    messaging().onTokenRefresh(async (newToken) => {
      await this.saveToken(playerId, newToken);
    });

    return token;
  }

  // Save token to Supabase
  async saveToken(playerId, token) {
    try {
      const { error } = await supabase
        .from('push_tokens')
        .upsert({
          player_id: playerId,
          token: token,
          platform: Platform.OS,
          is_active: true,
          last_used_at: new Date().toISOString(),
        }, {
          onConflict: 'player_id,token'
        });

      if (error) throw error;
      console.log('Push token saved successfully');
    } catch (error) {
      console.error('Error saving push token:', error);
    }
  }

  // Set up notification listeners
  setupListeners(onNotificationReceived, onNotificationPressed) {
    // Foreground notifications
    this.notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log('Notification received:', notification);
        if (onNotificationReceived) {
          onNotificationReceived(notification);
        }
      }
    );

    // Notification pressed
    this.responseListener = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        console.log('Notification pressed:', response);
        if (onNotificationPressed) {
          onNotificationPressed(response);
        }
      }
    );

    // Background/quit state messages
    messaging().onMessage(async (remoteMessage) => {
      console.log('FCM message received:', remoteMessage);
      
      // Show local notification
      await Notifications.scheduleNotificationAsync({
        content: {
          title: remoteMessage.notification?.title || 'SAPS Golf',
          body: remoteMessage.notification?.body || '',
          data: remoteMessage.data,
        },
        trigger: null, // Show immediately
      });
    });

    // Handle background messages
    messaging().setBackgroundMessageHandler(async (remoteMessage) => {
      console.log('Background message:', remoteMessage);
    });
  }

  // Clean up listeners
  removeListeners() {
    if (this.notificationListener) {
      Notifications.removeNotificationSubscription(this.notificationListener);
    }
    if (this.responseListener) {
      Notifications.removeNotificationSubscription(this.responseListener);
    }
  }

  // Get unread count
  async getUnreadCount(playerId) {
    try {
      const { data, error } = await supabase
        .rpc('get_unread_notification_count', { p_player_id: playerId });
      
      if (error) throw error;
      return data || 0;
    } catch (error) {
      console.error('Error getting unread count:', error);
      return 0;
    }
  }

  // Mark notification as read
  async markAsRead(notificationId) {
    try {
      const { error } = await supabase
        .rpc('mark_notification_read', { p_notification_id: notificationId });
      
      if (error) throw error;
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }

  // Mark all as read
  async markAllAsRead(playerId) {
    try {
      const { data, error } = await supabase
        .rpc('mark_all_notifications_read', { p_player_id: playerId });
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error marking all as read:', error);
      return 0;
    }
  }

  // Get notification preferences
  async getPreferences(playerId) {
    try {
      const { data, error } = await supabase
        .rpc('get_notification_preferences', { p_player_id: playerId });
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error getting preferences:', error);
      return null;
    }
  }

  // Update notification preferences
  async updatePreferences(playerId, preferences) {
    try {
      const { error } = await supabase
        .from('notification_preferences')
        .upsert({
          player_id: playerId,
          ...preferences,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'player_id'
        });

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error updating preferences:', error);
      return false;
    }
  }
}

export const notificationService = new NotificationService();
export default notificationService;
```

### Calendar Service

Create `packages/mobile/src/services/calendarService.js`:

```javascript
import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';
import { supabase } from '../config/supabase';

class CalendarService {
  constructor() {
    this.defaultCalendarId = null;
  }

  // Request calendar permission
  async requestPermission() {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    return status === 'granted';
  }

  // Get or create SAPS Golf calendar
  async getOrCreateCalendar() {
    const hasPermission = await this.requestPermission();
    if (!hasPermission) {
      throw new Error('Calendar permission denied');
    }

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    
    // Look for existing SAPS Golf calendar
    let sapsCalendar = calendars.find(cal => cal.title === 'SAPS Golf');
    
    if (!sapsCalendar) {
      // Create new calendar
      const defaultCalendarSource = Platform.OS === 'ios'
        ? calendars.find(cal => cal.source.name === 'iCloud')?.source
        : { isLocalAccount: true, name: 'SAPS Golf', type: Calendar.SourceType.LOCAL };

      const calendarId = await Calendar.createCalendarAsync({
        title: 'SAPS Golf',
        color: '#1B5E20',
        entityType: Calendar.EntityTypes.EVENT,
        sourceId: defaultCalendarSource?.id,
        source: defaultCalendarSource,
        name: 'SAPS Golf',
        ownerAccount: 'personal',
        accessLevel: Calendar.CalendarAccessLevel.OWNER,
      });

      this.defaultCalendarId = calendarId;
    } else {
      this.defaultCalendarId = sapsCalendar.id;
    }

    return this.defaultCalendarId;
  }

  // Add match to calendar
  async addMatchToCalendar(playerId, match) {
    try {
      const calendarId = await this.getOrCreateCalendar();
      
      const startDate = new Date(match.date);
      const endDate = new Date(startDate.getTime() + 4 * 60 * 60 * 1000); // 4 hours

      const eventDetails = {
        title: `SAPS Golf: ${match.home_team_name} vs ${match.away_team_name}`,
        startDate,
        endDate,
        location: match.course_name || 'TBD',
        notes: `Match #${match.match_number || ''}\nTee Time: ${match.tee_time || 'TBD'}`,
        alarms: [
          { relativeOffset: -1440 }, // 24 hours before
          { relativeOffset: -60 },   // 1 hour before
        ],
      };

      // Check if event already exists
      const existing = await this.getExistingEvent(playerId, match.id);
      
      let eventId;
      if (existing) {
        // Update existing event
        await Calendar.updateEventAsync(existing.device_event_id, eventDetails);
        eventId = existing.device_event_id;
      } else {
        // Create new event
        eventId = await Calendar.createEventAsync(calendarId, eventDetails);
      }

      // Save to database for sync tracking
      await this.saveCalendarEvent(playerId, {
        match_id: match.id,
        event_type: 'match',
        device_calendar_id: calendarId,
        device_event_id: eventId,
        platform: Platform.OS,
        title: eventDetails.title,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        location: eventDetails.location,
      });

      return eventId;
    } catch (error) {
      console.error('Error adding match to calendar:', error);
      throw error;
    }
  }

  // Remove match from calendar
  async removeMatchFromCalendar(playerId, matchId) {
    try {
      const existing = await this.getExistingEvent(playerId, matchId);
      
      if (existing?.device_event_id) {
        await Calendar.deleteEventAsync(existing.device_event_id);
        
        // Remove from database
        await supabase
          .from('calendar_events')
          .delete()
          .eq('id', existing.id);
      }
    } catch (error) {
      console.error('Error removing match from calendar:', error);
    }
  }

  // Get existing calendar event from database
  async getExistingEvent(playerId, matchId) {
    try {
      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .eq('player_id', playerId)
        .eq('match_id', matchId)
        .eq('platform', Platform.OS)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      return data;
    } catch (error) {
      console.error('Error getting existing event:', error);
      return null;
    }
  }

  // Save calendar event to database
  async saveCalendarEvent(playerId, eventData) {
    try {
      const { error } = await supabase
        .from('calendar_events')
        .upsert({
          player_id: playerId,
          ...eventData,
          last_synced_at: new Date().toISOString(),
        }, {
          onConflict: 'player_id,match_id,platform'
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error saving calendar event:', error);
    }
  }

  // Sync all upcoming matches to calendar
  async syncUpcomingMatches(playerId, matches) {
    const results = [];
    
    for (const match of matches) {
      try {
        const eventId = await this.addMatchToCalendar(playerId, match);
        results.push({ matchId: match.id, eventId, success: true });
      } catch (error) {
        results.push({ matchId: match.id, error: error.message, success: false });
      }
    }

    return results;
  }
}

export const calendarService = new CalendarService();
export default calendarService;
```

---

## Part 4: Backend Notification Sending

For sending notifications, you'll need a backend service. Options:

### Option A: Supabase Edge Function

Create `supabase/functions/send-notification/index.ts`:

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const FCM_SERVER_KEY = Deno.env.get('FCM_SERVER_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

serve(async (req) => {
  const { player_id, title, body, data, type } = await req.json()
  
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
  
  // Get player's push tokens
  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('token')
    .eq('player_id', player_id)
    .eq('is_active', true)
  
  if (!tokens?.length) {
    return new Response(JSON.stringify({ error: 'No tokens found' }), { status: 404 })
  }
  
  // Send to FCM
  const results = await Promise.all(tokens.map(async ({ token }) => {
    const response = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Authorization': `key=${FCM_SERVER_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: token,
        notification: { title, body },
        data: { ...data, type },
      }),
    })
    return response.json()
  }))
  
  // Save notification to database
  await supabase.from('notifications').insert({
    player_id,
    type,
    title,
    body,
    data,
    sent_at: new Date().toISOString(),
  })
  
  return new Response(JSON.stringify({ success: true, results }))
})
```

### Option B: Scheduled Reminders (Supabase pg_cron)

```sql
-- Create a function to send match reminders
CREATE OR REPLACE FUNCTION send_match_reminders()
RETURNS void AS $$
DECLARE
  match_record RECORD;
BEGIN
  -- Find matches happening in 24 hours
  FOR match_record IN
    SELECT m.*, 
           pm.player_id,
           ht.name as home_team_name,
           at.name as away_team_name
    FROM matches m
    JOIN player_matches pm ON pm.match_id = m.id
    JOIN teams ht ON m.home_team_id = ht.id
    JOIN teams at ON m.away_team_id = at.id
    WHERE m.date BETWEEN now() + interval '23 hours' 
                     AND now() + interval '25 hours'
      AND m.status = 'scheduled'
  LOOP
    -- Insert notification (Edge Function will pick this up)
    INSERT INTO notifications (
      player_id, type, title, body, data, scheduled_for
    ) VALUES (
      match_record.player_id,
      'match_reminder',
      'Match Tomorrow!',
      format('Your match: %s vs %s', 
             match_record.home_team_name, 
             match_record.away_team_name),
      jsonb_build_object('match_id', match_record.id),
      now()
    );
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Schedule to run every Monday at 10 AM
SELECT cron.schedule('match-reminders', '0 10 * * 1', 'SELECT send_match_reminders()');
```

---

## Part 5: Testing

### Test Push Notifications

1. Run app on physical device
2. Check console for FCM token
3. Use Firebase Console → Cloud Messaging → Send test message
4. Enter the FCM token and send

### Test Calendar Sync

1. Navigate to a match in the app
2. Tap "Add to Calendar" button
3. Check device calendar for the event
4. Verify reminders are set

---

## Next Steps

1. **Run SQL migration** in Supabase
2. **Set up Firebase project** and download config files
3. **Install dependencies** in mobile package
4. **Create notification service** files
5. **Integrate into app** (AuthContext, screens)
6. **Set up backend** for sending notifications
7. **Test on physical devices**

---

## Troubleshooting

### Push notifications not received
- Verify FCM token is saved to database
- Check Firebase Console for delivery status
- Ensure app has notification permissions
- Test with Firebase Console test message

### Calendar events not created
- Check calendar permissions in device settings
- Verify expo-calendar is properly configured
- Check for errors in console logs

### Token refresh issues
- Implement token refresh listener
- Update database when token changes
- Handle expired tokens gracefully
