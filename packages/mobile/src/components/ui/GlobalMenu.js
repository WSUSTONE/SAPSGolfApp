import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, Animated, Easing, StyleSheet, Dimensions, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMenu } from '../../contexts/MenuContext';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Colors, Spacing, Typography } from '../../styles/CommonStyles';
import { navigateToScreen } from '../../navigation/navigationRef';
import { notificationService } from '../../services/notificationService';

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function GlobalMenu() {
  const { isOpen, closeMenu } = useMenu();
  const { signOut, player } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [anim] = React.useState(new Animated.Value(0));
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Fetch unread notification count for the Notifications menu item
  useEffect(() => {
    const fetchMenuCounts = async () => {
      try {
        const unreadCount = await notificationService.getUnreadCount(player?.id);
        setUnreadNotificationCount(unreadCount || 0);
      } catch (err) {
        console.error('Error fetching menu counts:', err);
      }
    };

    if (isOpen) {
      fetchMenuCounts();
    }
  }, [isOpen, player?.id]);

  React.useEffect(() => {
    Animated.timing(anim, {
      toValue: isOpen ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isOpen]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-SCREEN_WIDTH * 0.75, 0],
  });
  const overlayOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.4] });

  const go = (name, params) => {
    closeMenu();
    setTimeout(() => navigateToScreen(name, params), 10);
  };

  const onSignOut = async () => {
    closeMenu();
    await new Promise(r => setTimeout(r, 10));
    const result = await signOut();
    if (result?.error) {
      console.error('Sign out error from GlobalMenu:', result.error);
    }
  };

  const onDeleteAccount = () => {
    closeMenu();
    setTimeout(() => navigateToScreen('DeleteAccount'), 300);
  };

  const openSupport = async () => {
    closeMenu();
    await new Promise(r => setTimeout(r, 10));
    try {
      await Linking.openURL('https://saps.wsustone.com/support');
    } catch (e) {
      console.error('Failed to open support URL:', e);
    }
  };

  return (
    <View pointerEvents={isOpen ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 3000 }]}>
      {/* Overlay */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: Colors.black, opacity: overlayOpacity }]}
      >
        <TouchableOpacity style={{ flex: 1 }} onPress={closeMenu} />
      </Animated.View>

      {/* Drawer */}
      <Animated.View
        style={[
          styles.drawer,
          { paddingTop: insets.top + 12, transform: [{ translateX }] },
        ]}
      >
        <Text style={styles.menuTitle}>Account & Settings</Text>

        <Text style={styles.sectionHeader}>Account</Text>

        {player?.id && (
          <TouchableOpacity
            style={styles.item}
            onPress={() => go('PlayerDetails', { playerId: player.id, playerName: player.name, isOwnProfile: true })}
          >
            <Text style={styles.itemText}>👤 My Profile</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.item} onPress={() => go('Notifications')}>
          <View style={styles.itemWithBadge}>
            <Text style={styles.itemText}>🔔 Notifications</Text>
            {unreadNotificationCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadNotificationCount}</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('SeasonSignup')}>
          <Text style={styles.itemText}>� Season Signup</Text>
        </TouchableOpacity>

        <Text style={styles.sectionHeader}>Help & Info</Text>

        <TouchableOpacity style={styles.item} onPress={() => go('RulesAndBylaws')}>
          <Text style={styles.itemText}>� Rules & Bylaws</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={openSupport}>
          <Text style={styles.itemText}>🆘 Support</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('Feedback')}>
          <Text style={styles.itemText}>� Send Feedback</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.item}
          onPress={async () => {
            try {
              await Linking.openURL('https://saps.wsustone.com/privacy');
            } catch (e) {
              console.error('Failed to open privacy URL:', e);
            }
          }}
        >
          <Text style={styles.itemText}>🔒 Privacy Policy</Text>
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.item} onPress={onSignOut}>
          <Text style={[styles.itemText, { color: colors.error }]}>🚪 Sign Out</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.item, styles.deleteItem]} onPress={onDeleteAccount}>
          <Text style={[styles.itemText, styles.deleteText]}>🗑️ Delete Account</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: SCREEN_WIDTH * 0.75,
    backgroundColor: colors.cardBackground,
    borderRightColor: colors.borderLight,
    borderRightWidth: 1,
    paddingHorizontal: Spacing.md,
  },
  menuTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  sectionHeader: {
    fontSize: Typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  item: {
    paddingVertical: Spacing.md,
    borderBottomColor: colors.borderLight,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemText: {
    fontSize: Typography.md,
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: Spacing.md,
  },
  deleteItem: {
    marginTop: Spacing.xs,
    borderBottomWidth: 0,
  },
  deleteText: {
    color: colors.error,
    fontSize: Typography.sm,
  },
  itemWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    color: colors.textOnPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
