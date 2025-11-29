import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';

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
   * Register for push notifications and get the token
   */
  async registerForPushNotifications() {
    let token = null;
    
    if (!Device.isDevice) {
      console.log('Push notifications require a physical device');
      return null;
    }

    // Check existing permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    // Request permission if not granted
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permission not granted');
      return null;
    }

    // Get the token
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: process.env.EXPO_PUBLIC_PROJECT_ID,
      });
      token = tokenData.data;
      
      // Store token locally
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
      
      console.log('Push notification token:', token);
    } catch (error) {
      console.error('Error getting push token:', error);
    }

    // Configure Android channel
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('tournament-matches', {
        name: 'Tournament Matches',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2E7D32',
      });
    }

    return token;
  },

  /**
   * Save push token to user's profile in database
   */
  async savePushTokenToProfile(userId, token) {
    if (!userId || !token) return;

    try {
      const { error } = await supabase
        .from('players')
        .update({ push_token: token })
        .eq('id', userId);

      if (error) {
        console.error('Error saving push token:', error);
      }
    } catch (error) {
      console.error('Error saving push token:', error);
    }
  },

  /**
   * Schedule a local notification for a tournament match
   */
  async scheduleMatchReminder(match, reminderMinutes = 60) {
    if (!match || !match.session?.tee_time) {
      console.log('Cannot schedule reminder: missing match or tee time');
      return null;
    }

    try {
      const teeTime = new Date(match.session.tee_time);
      const reminderTime = new Date(teeTime.getTime() - reminderMinutes * 60 * 1000);
      
      // Don't schedule if reminder time is in the past
      if (reminderTime <= new Date()) {
        console.log('Reminder time is in the past, skipping');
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
      
      console.log(`Scheduled reminder for match ${match.id} at ${reminderTime}`);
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
        console.log(`Cancelled reminder for match ${matchId}`);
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
      console.log('Cancelled all scheduled reminders');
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
