import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import { useAuth } from '../contexts/AuthContext';
import { notificationService } from '../services/notificationService';
import { CommonStyles, Colors } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';

export default function NotificationTestScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { player } = useAuth();
  const [pushToken, setPushToken] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [calendarPermission, setCalendarPermission] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadStatus();
    checkCalendarPermission();
  }, []);

  const loadStatus = async () => {
    if (!player?.id) return;

    try {
      // Check unread notifications
      const count = await notificationService.getUnreadCount(player.id);
      setUnreadCount(count);
    } catch (error) {
      console.error('Error loading status:', error);
    }
  };

  const checkCalendarPermission = async () => {
    try {
      const { status } = await Calendar.getCalendarPermissionsAsync();
      setCalendarPermission(status === 'granted');
    } catch (error) {
      console.error('Error checking calendar permission:', error);
      setCalendarPermission(false);
    }
  };

  const handleRegisterPushNotifications = async () => {
    setLoading(true);
    try {
      const token = await notificationService.registerForPushNotifications(player.id);
      if (token) {
        setPushToken(token);
        Alert.alert('Success', 'Push notifications registered!\n\nToken saved to database.');
      } else {
        Alert.alert('Failed', 'Could not register for push notifications. Check console for details.');
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTestNotification = async () => {
    try {
      await notificationService.sendTestNotification();
      Alert.alert('Test Sent', 'Check your notifications in 2 seconds!');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  const handleRequestCalendarPermission = async () => {
    setLoading(true);
    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      setCalendarPermission(status === 'granted');
      if (status === 'granted') {
        Alert.alert('Success', 'Calendar permission granted!');
      } else {
        Alert.alert('Denied', 'Calendar permission was denied.');
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTestCalendarEvent = async () => {
    setLoading(true);
    try {
      // Import calendar service dynamically to avoid permission prompt on load
      const { calendarService } = await import('../services/calendarService');
      
      // Create a test match object
      const testMatch = {
        id: 'test-match-' + Date.now(),
        date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Tomorrow
        tee_time: '14:00:00',
        home_team_name: 'Test Team A',
        away_team_name: 'Test Team B',
        course_name: 'Test Golf Course',
        match_number: 1,
      };

      const eventId = await calendarService.addMatchToCalendar(player.id, testMatch);
      Alert.alert('Success', `Test match added to calendar!\n\nEvent ID: ${eventId}`);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    setLoading(true);
    try {
      const count = await notificationService.markAllAsRead(player.id);
      setUnreadCount(0);
      Alert.alert('Success', `Marked ${count} notifications as read`);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📱 Push Notifications</Text>
        
        <View style={styles.statusRow}>
          <Text style={styles.label}>Status:</Text>
          <Text style={styles.value}>{pushToken ? '✅ Registered' : '❌ Not Registered'}</Text>
        </View>

        <View style={styles.statusRow}>
          <Text style={styles.label}>Unread Count:</Text>
          <Text style={styles.value}>{unreadCount}</Text>
        </View>

        {pushToken && (
          <View style={styles.tokenContainer}>
            <Text style={styles.tokenLabel}>FCM Token:</Text>
            <Text style={styles.tokenText} numberOfLines={2}>{pushToken}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRegisterPushNotifications}
          disabled={loading}
        >
          <Text style={styles.buttonText}>Register for Push Notifications</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.buttonSecondary]}
          onPress={handleTestNotification}
        >
          <Text style={styles.buttonText}>Send Test Notification</Text>
        </TouchableOpacity>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary]}
            onPress={handleMarkAllRead}
          >
            <Text style={styles.buttonText}>Mark All as Read</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📅 Calendar Integration</Text>
        
        <View style={styles.statusRow}>
          <Text style={styles.label}>Permission:</Text>
          <Text style={styles.value}>{calendarPermission ? '✅ Granted' : '❌ Not Granted'}</Text>
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRequestCalendarPermission}
          disabled={loading}
        >
          <Text style={styles.buttonText}>Request Calendar Permission</Text>
        </TouchableOpacity>

        {calendarPermission && (
          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary]}
            onPress={handleTestCalendarEvent}
            disabled={loading}
          >
            <Text style={styles.buttonText}>Add Test Match to Calendar</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ℹ️ Info</Text>
        <Text style={styles.infoText}>
          This screen tests the notification and calendar services.
          {'\n\n'}
          • Push notifications use Firebase Cloud Messaging
          {'\n'}
          • Calendar sync uses native device calendar
          {'\n'}
          • All data is saved to Supabase database
        </Text>
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  section: {
    backgroundColor: colors.cardBackground,
    margin: 16,
    padding: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
    color: colors.textSecondary,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  label: {
    fontSize: 16,
    color: colors.textLight,
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tokenContainer: {
    marginTop: 12,
    padding: 12,
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 4,
  },
  tokenLabel: {
    fontSize: 12,
    color: colors.textLight,
    marginBottom: 4,
  },
  tokenText: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: colors.textSecondary,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonSecondary: {
    backgroundColor: '#666',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  infoText: {
    fontSize: 14,
    color: colors.textLight,
    lineHeight: 22,
  },
});
