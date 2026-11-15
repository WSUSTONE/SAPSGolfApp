import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { notificationService } from '../services/notificationService';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';

const TAB_ALL = 'all';
const TAB_UNREAD = 'unread';

function formatNotificationType(type) {
  if (!type) return 'Notification';
  return type
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatTimestamp(dateString) {
  if (!dateString) return 'Now';

  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { player } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [activeTab, setActiveTab] = useState(TAB_UNREAD);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingId, setMarkingId] = useState(null);
  const [markAllLoading, setMarkAllLoading] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.read_at).length,
    [notifications]
  );

  const loadNotifications = useCallback(
    async ({ showLoader = true } = {}) => {
      if (!player?.id) {
        setNotifications([]);
        setLoading(false);
        return;
      }

      if (showLoader) {
        setLoading(true);
      }

      const unreadOnly = activeTab === TAB_UNREAD;
      const rows = await notificationService.getNotifications(player.id, {
        unreadOnly,
        limit: 100,
      });
      setNotifications(Array.isArray(rows) ? rows : []);
      setLoading(false);
      setRefreshing(false);
    },
    [activeTab, player?.id]
  );

  useFocusEffect(
    useCallback(() => {
      loadNotifications({ showLoader: true });

      if (player?.id) {
        notificationService.syncAppIconBadgeCount(player.id);
      }
    }, [loadNotifications, player?.id])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadNotifications({ showLoader: false });
  }, [loadNotifications]);

  const handleMarkAsRead = useCallback(
    async (notificationId) => {
      if (!notificationId) return;

      setMarkingId(notificationId);
      let success = false;
      try {
        success = await notificationService.markAsRead(notificationId, player?.id);
      } catch (err) {
        console.error('Error marking notification as read:', err);
      } finally {
        setMarkingId(null);
      }

      if (!success) {
        Alert.alert('Update Failed', 'Could not mark this notification as read. Please try again.');
        return;
      }

      if (activeTab === TAB_UNREAD) {
        setNotifications((prev) => prev.filter((item) => item.id !== notificationId));
        return;
      }

      const readAt = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notificationId
            ? { ...item, read_at: item.read_at || readAt }
            : item
        )
      );
    },
    [activeTab, player?.id]
  );

  const handleMarkAllAsRead = useCallback(async () => {
    if (!player?.id || unreadCount === 0) return;

    setMarkAllLoading(true);
    const changed = await notificationService.markAllAsRead(player.id);
    setMarkAllLoading(false);

    if (changed === 0) {
      Alert.alert('No Changes', 'There were no unread notifications to update.');
      return;
    }

    if (activeTab === TAB_UNREAD) {
      setNotifications([]);
    } else {
      const readAt = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          item.read_at
            ? item
            : { ...item, read_at: readAt }
        )
      );
    }
  }, [activeTab, player?.id, unreadCount]);

  const renderNotificationRow = ({ item }) => {
    const isUnread = !item.read_at;

    return (
      <View style={[styles.card, isUnread && styles.cardUnread]}>
        <View style={styles.cardTopRow}>
          <Text style={styles.typeText}>{formatNotificationType(item.type)}</Text>
          <Text style={styles.timeText}>{formatTimestamp(item.sent_at || item.created_at)}</Text>
        </View>

        <Text style={styles.titleText}>{item.title || 'Notification'}</Text>
        <Text style={styles.bodyText}>{item.body || ''}</Text>

        <View style={styles.cardBottomRow}>
          <Text style={styles.priorityText}>Priority: {item.priority || 'normal'}</Text>

          {isUnread ? (
            <TouchableOpacity
              style={styles.readButton}
              onPress={() => handleMarkAsRead(item.id)}
              disabled={markingId === item.id}
            >
              <Text style={styles.readButtonText}>
                {markingId === item.id ? 'Saving...' : 'Mark Read'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.readLabel}>Read</Text>
          )}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={CommonStyles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={CommonStyles.loadingText}>Loading notifications...</Text>
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <View style={styles.toolbar}>
        <View style={styles.tabGroup}>
          <TouchableOpacity
            style={[styles.tab, activeTab === TAB_UNREAD && styles.tabActive]}
            onPress={() => setActiveTab(TAB_UNREAD)}
          >
            <Text style={[styles.tabText, activeTab === TAB_UNREAD && styles.tabTextActive]}>Unread</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === TAB_ALL && styles.tabActive]}
            onPress={() => setActiveTab(TAB_ALL)}
          >
            <Text style={[styles.tabText, activeTab === TAB_ALL && styles.tabTextActive]}>All</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.markAllButton, (unreadCount === 0 || markAllLoading) && styles.markAllButtonDisabled]}
          onPress={handleMarkAllAsRead}
          disabled={unreadCount === 0 || markAllLoading}
        >
          <Text style={styles.markAllButtonText}>{markAllLoading ? 'Saving...' : 'Mark All Read'}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderNotificationRow}
        contentContainerStyle={notifications.length === 0 ? styles.emptyListContainer : styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListEmptyComponent={
          <View style={CommonStyles.emptyContainer}>
            <Text style={CommonStyles.emptyTitle}>
              {activeTab === TAB_UNREAD ? 'No unread notifications' : 'No notifications yet'}
            </Text>
            <Text style={CommonStyles.emptyText}>
              {activeTab === TAB_UNREAD
                ? 'You are all caught up.'
                : 'Notifications from matches, schedule changes, and admin updates will appear here.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  toolbar: {
    paddingHorizontal: Spacing.screenPadding,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: colors.backgroundSecondary,
  },
  tabGroup: {
    flexDirection: 'row',
    backgroundColor: Colors.gray100,
    borderRadius: 10,
    padding: 4,
    marginBottom: Spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingVertical: Spacing.sm,
  },
  tabActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontWeight: Typography.semibold,
  },
  tabTextActive: {
    color: colors.textOnPrimary,
  },
  markAllButton: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  markAllButtonDisabled: {
    opacity: 0.45,
  },
  markAllButtonText: {
    color: colors.textOnPrimary,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },
  listContent: {
    paddingHorizontal: Spacing.screenPadding,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.huge,
  },
  emptyListContainer: {
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  cardUnread: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  typeText: {
    color: colors.textSecondary,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },
  timeText: {
    color: colors.textLight,
    fontSize: Typography.xs,
  },
  titleText: {
    color: colors.textPrimary,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    marginBottom: Spacing.xs,
  },
  bodyText: {
    color: colors.textSecondary,
    fontSize: Typography.sm,
    lineHeight: 20,
    marginBottom: Spacing.sm,
  },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priorityText: {
    color: colors.textLight,
    fontSize: Typography.xs,
    textTransform: 'capitalize',
  },
  readButton: {
    backgroundColor: Colors.gray100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  readButtonText: {
    color: colors.textPrimary,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
  },
  readLabel: {
    color: colors.success,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
  },
});
