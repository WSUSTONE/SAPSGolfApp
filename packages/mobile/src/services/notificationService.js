import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';

const log = (...args) => __DEV__ && console.log('[Notifications]', ...args);
const isExpoPushToken = (token) =>
  typeof token === 'string' &&
  (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['));

// Try to import Firebase messaging, but handle gracefully if not available
let messaging = null;
try {
  messaging = require('@react-native-firebase/messaging');
} catch (error) {
  log('Firebase messaging not available - will use local notifications only');
}

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const PUSH_TOKEN_KEY = 'push_notification_token';
const NOTIFICATION_PREFS_KEY = 'notification_preferences';

/**
 * Notification Service for tournament match reminders
 */
export const notificationService = {
  /**
   * Set app icon badge count (best effort)
   */
  async setAppIconBadgeCount(count) {
    try {
      const badgeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
      await Notifications.setBadgeCountAsync(badgeCount);
    } catch (error) {
      log('Unable to set app icon badge count:', error);
    }
  },

  /**
   * Sync app icon badge count to current unread notification count
   */
  async syncAppIconBadgeCount(playerId) {
    if (!playerId) {
      await this.setAppIconBadgeCount(0);
      return 0;
    }

    const unreadCount = await this.getUnreadCount(playerId);
    return unreadCount;
  },

  /**
   * Register for push notifications and get FCM token
   */
  async registerForPushNotifications(playerId) {
    if (!Device.isDevice) {
      log('Push notifications require a physical device');
      return null;
    }

    try {
      // Check if Firebase messaging is available
      if (!messaging) {
        log('Firebase not available - using Expo notifications only');
        // Fall back to Expo push notifications
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        
        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }
        
        if (finalStatus !== 'granted') {
          log('Notification permission denied');
          return null;
        }
        
        const token = (await Notifications.getExpoPushTokenAsync()).data;
        await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);

        // Do not save Expo tokens to push_tokens; backend dispatch uses FCM tokens only.
        if (playerId) {
          log('Expo token generated; skipping push_tokens upsert because backend sends through FCM only');
        }
        log('Expo push token registered:', token);
        return token;
      }

      // Use Firebase if available
      const authStatus = await messaging.requestPermission(messaging.getMessaging());
      const enabled =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;

      if (!enabled) {
        log('Push notification permission denied');
        return null;
      }

      // Get FCM token
      const token = await messaging.getToken(messaging.getMessaging());
      
      // Store token locally
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
      
      // Save to database
      if (playerId) {
        await this.saveTokenToDatabase(playerId, token);
      }
      
      // Listen for token refresh
      messaging.onTokenRefresh(messaging.getMessaging(), async (newToken) => {
        try {
          await AsyncStorage.setItem(PUSH_TOKEN_KEY, newToken);
          if (playerId) {
            await this.saveTokenToDatabase(playerId, newToken);
          }
        } catch (refreshError) {
          console.error('Error handling token refresh:', refreshError);
        }
      });

      // Configure Android channel
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Default',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#1B5E20',
        });
        await Notifications.setNotificationChannelAsync('match-reminders', {
          name: 'Match Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#1B5E20',
        });
        await Notifications.setNotificationChannelAsync('alerts', {
          name: 'Alerts',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#D32F2F',
        });
      }

      log('FCM token registered:', token);
      return token;
    } catch (error) {
      console.error('Error registering for push notifications:', error);
      return null;
    }
  },

  /**
   * Save push token to database
   */
  async saveTokenToDatabase(playerId, token) {
    if (!playerId || !token) return;

    if (isExpoPushToken(token)) {
      log('Skipping Expo token save to push_tokens (FCM-only backend dispatch)');
      return;
    }

    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

    try {
      const { error } = await supabase
        .from('push_tokens')
        .upsert({
          player_id: playerId,
          token: token,
          platform,
          is_active: true,
          last_used_at: new Date().toISOString(),
        }, {
          onConflict: 'player_id,token'
        });

      if (error) {
        console.error('Error saving push token:', error);
      } else {
        log('Push token saved to database');
      }
    } catch (error) {
      console.error('Error saving push token:', error);
    }
  },

  /**
   * Set up FCM message listeners
   */
  setupMessageListeners(onNotificationReceived, onNotificationPressed) {
    // Foreground messages
    const unsubscribeForeground = messaging.onMessage(messaging.getMessaging(), async (remoteMessage) => {
      log('FCM message received in foreground:', remoteMessage);
      
      // Show local notification
      await Notifications.scheduleNotificationAsync({
        content: {
          title: remoteMessage.notification?.title || 'SAPS Golf',
          body: remoteMessage.notification?.body || '',
          data: remoteMessage.data,
        },
        trigger: null,
      });

      if (onNotificationReceived) {
        onNotificationReceived(remoteMessage);
      }
    });

    // Background/quit state messages
    messaging.setBackgroundMessageHandler(messaging.getMessaging(), async (remoteMessage) => {
      log('FCM message received in background:', remoteMessage);
    });

    // Notification pressed
    const unsubscribePressed = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        log('Notification pressed:', response);
        if (onNotificationPressed) {
          onNotificationPressed(response);
        }
      }
    );

    return () => {
      unsubscribeForeground();
      unsubscribePressed.remove();
    };
  },

  /**
   * Get notifications for a player (includes broadcast notifications)
   */
  async getNotifications(playerId, options = {}) {
    if (!playerId) return [];

    const { limit = 50, unreadOnly = false } = options;

    try {
      let query = supabase
        .from('notifications')
        .select('id, player_id, type, title, body, data, priority, sent_at, read_at, dismissed_at, created_at')
        .or(`player_id.eq.${playerId},player_id.is.null`)
        .is('dismissed_at', null)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (unreadOnly) {
        query = query.is('read_at', null);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching notifications:', error);
      return [];
    }
  },

  /**
   * Get unread notification count from database
   */
  async getUnreadCount(playerId) {
    if (!playerId) return 0;

    try {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .or(`player_id.eq.${playerId},player_id.is.null`)
        .is('read_at', null)
        .is('dismissed_at', null);
      
      if (error) throw error;
      const unreadCount = count || 0;
      await this.setAppIconBadgeCount(unreadCount);
      return unreadCount;
    } catch (error) {
      console.error('Error getting unread count:', error);
      return 0;
    }
  },

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId, playerId = null) {
    try {
      const { error } = await supabase
        .rpc('mark_notification_read', { p_notification_id: notificationId });
      
      if (error) throw error;

      if (playerId) {
        await this.syncAppIconBadgeCount(playerId);
      }

      return true;
    } catch (error) {
      console.error('Error marking notification as read:', error);
      return false;
    }
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(playerId) {
    try {
      const { data, error } = await supabase
        .rpc('mark_all_notifications_read', { p_player_id: playerId });
      
      if (error) throw error;

      await this.syncAppIconBadgeCount(playerId);

      return data;
    } catch (error) {
      console.error('Error marking all as read:', error);
      return 0;
    }
  },

  /**
   * Get notification preferences from database
   */
  async getPreferencesFromDatabase(playerId) {
    try {
      const { data, error } = await supabase
        .rpc('get_notification_preferences', { p_player_id: playerId });
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error getting preferences from database:', error);
      return null;
    }
  },

  /**
   * Update notification preferences in database
   */
  async updatePreferencesInDatabase(playerId, preferences) {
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
  },

  /**
   * Schedule a local notification for a tournament match
   */
  async scheduleMatchReminder(match, reminderMinutes = 60) {
    if (!match || !match.session?.tee_time) {
      log('Cannot schedule reminder: missing match or tee time');
      return null;
    }

    try {
      const teeTime = new Date(match.session.tee_time);
      const reminderTime = new Date(teeTime.getTime() - reminderMinutes * 60 * 1000);
      
      // Don't schedule if reminder time is in the past
      if (reminderTime <= new Date()) {
        log('Reminder time is in the past, skipping');
        return null;
      }

      const homeTeam = match.home_team_name || 'Home';
      const awayTeam = match.away_team_name || 'Away';
      const tournamentName = match.tournament?.name || 'Tournament';

      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: `⛳ Match Starting Soon`,
          body: `${homeTeam} vs ${awayTeam} - ${tournamentName}`,
          data: { 
            type: 'tournament_match',
            matchId: match.id,
            tournamentId: match.tournament_id,
          },
          sound: true,
        },
        trigger: {
          date: reminderTime,
          channelId: 'tournament-matches',
        },
      });

      // Store scheduled notification ID
      await this.storeScheduledNotification(match.id, notificationId);
      
      log(`Scheduled reminder for match ${match.id} at ${reminderTime}`);
      return notificationId;
    } catch (error) {
      console.error('Error scheduling match reminder:', error);
      return null;
    }
  },

  /**
   * Schedule reminders for all upcoming tournament matches
   */
  async scheduleAllMatchReminders(matches, reminderMinutes = 60) {
    const results = [];
    
    for (const match of matches) {
      const notificationId = await this.scheduleMatchReminder(match, reminderMinutes);
      if (notificationId) {
        results.push({ matchId: match.id, notificationId });
      }
    }
    
    return results;
  },

  /**
   * Cancel a scheduled notification
   */
  async cancelMatchReminder(matchId) {
    try {
      const notificationId = await this.getScheduledNotificationId(matchId);
      if (notificationId) {
        await Notifications.cancelScheduledNotificationAsync(notificationId);
        await this.removeScheduledNotification(matchId);
        log(`Cancelled reminder for match ${matchId}`);
      }
    } catch (error) {
      console.error('Error cancelling reminder:', error);
    }
  },

  /**
   * Cancel all scheduled notifications
   */
  async cancelAllReminders() {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      await AsyncStorage.removeItem('scheduled_notifications');
      log('Cancelled all scheduled reminders');
    } catch (error) {
      console.error('Error cancelling all reminders:', error);
    }
  },

  /**
   * Store scheduled notification ID for later reference
   */
  async storeScheduledNotification(matchId, notificationId) {
    try {
      const stored = await AsyncStorage.getItem('scheduled_notifications');
      const notifications = stored ? JSON.parse(stored) : {};
      notifications[matchId] = notificationId;
      await AsyncStorage.setItem('scheduled_notifications', JSON.stringify(notifications));
    } catch (error) {
      console.error('Error storing notification ID:', error);
    }
  },

  /**
   * Get stored notification ID for a match
   */
  async getScheduledNotificationId(matchId) {
    try {
      const stored = await AsyncStorage.getItem('scheduled_notifications');
      if (stored) {
        const notifications = JSON.parse(stored);
        return notifications[matchId] || null;
      }
      return null;
    } catch (error) {
      console.error('Error getting notification ID:', error);
      return null;
    }
  },

  /**
   * Remove stored notification ID
   */
  async removeScheduledNotification(matchId) {
    try {
      const stored = await AsyncStorage.getItem('scheduled_notifications');
      if (stored) {
        const notifications = JSON.parse(stored);
        delete notifications[matchId];
        await AsyncStorage.setItem('scheduled_notifications', JSON.stringify(notifications));
      }
    } catch (error) {
      console.error('Error removing notification ID:', error);
    }
  },

  /**
   * Get notification preferences
   */
  async getPreferences() {
    try {
      const prefs = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
      return prefs ? JSON.parse(prefs) : {
        matchReminders: true,
        reminderMinutes: 60,
        scoreUpdates: true,
      };
    } catch (error) {
      console.error('Error getting notification preferences:', error);
      return {
        matchReminders: true,
        reminderMinutes: 60,
        scoreUpdates: true,
      };
    }
  },

  /**
   * Save notification preferences
   */
  async savePreferences(preferences) {
    try {
      await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(preferences));
    } catch (error) {
      console.error('Error saving notification preferences:', error);
    }
  },

  /**
   * Add notification response listener
   */
  addNotificationResponseListener(callback) {
    return Notifications.addNotificationResponseReceivedListener(callback);
  },

  /**
   * Add notification received listener
   */
  addNotificationReceivedListener(callback) {
    return Notifications.addNotificationReceivedListener(callback);
  },

  /**
   * Send a test notification (for debugging)
   */
  async sendTestNotification() {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '⛳ Test Notification',
        body: 'Push notifications are working!',
        data: { type: 'test' },
      },
      trigger: { seconds: 2 },
    });
  },
};

export default notificationService;
