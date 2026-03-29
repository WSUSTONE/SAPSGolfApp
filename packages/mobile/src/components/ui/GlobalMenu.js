import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Animated, Easing, StyleSheet, Dimensions, Linking, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMenu } from '../../contexts/MenuContext';
import { useAuth } from '../../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';
import { navigate, resetTo } from '../../navigation/navigationRef';
import { supabase } from '../../config/supabase';
import { notificationService } from '../../services/notificationService';

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function GlobalMenu() {
  const { isOpen, closeMenu } = useMenu();
  const { signOut, playerData, player } = useAuth();
  const insets = useSafeAreaInsets();

  const [anim] = React.useState(new Animated.Value(0));
  const [activeTournamentCount, setActiveTournamentCount] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  // Fetch active tournament count + unread notification count
  useEffect(() => {
    const fetchMenuCounts = async () => {
      try {
        const [tournamentResult, unreadCount] = await Promise.all([
          supabase
            .from('tournaments')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'in_progress')
            .eq('is_test', false),
          notificationService.getUnreadCount(player?.id),
        ]);

        if (!tournamentResult.error && tournamentResult.count !== null) {
          setActiveTournamentCount(tournamentResult.count);
        }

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
    setTimeout(() => navigate(name, params), 10);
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
    // Small delay so the drawer closes before Alert appears
    setTimeout(() => {
      Alert.alert(
        'Delete Account',
        'This will permanently delete your account and remove your personal information. Your match history and scores will remain in the league records anonymized.\n\nThis action cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Account',
            style: 'destructive',
            onPress: () => {
              Alert.alert(
                'Are you sure?',
                'Your account will be permanently deleted. You will not be able to recover it.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Yes, Delete My Account',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        const { error } = await supabase.rpc('delete_current_user_account');
                        if (error) throw error;
                        await signOut();
                      } catch (err) {
                        console.error('Account deletion error:', err);
                        Alert.alert(
                          'Deletion Failed',
                          'There was a problem deleting your account. Please contact support at support@saps.wsustone.com.',
                        );
                      }
                    },
                  },
                ],
              );
            },
          },
        ],
      );
    }, 300);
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
        <Text style={styles.menuTitle}>☰ Menu</Text>

        <TouchableOpacity
          style={styles.item}
          onPress={() => {
            closeMenu();
            setTimeout(() => resetTo('Dashboard'), 10);
          }}
        >
          <Text style={styles.itemText}>🏠 Dashboard</Text>
        </TouchableOpacity>

        {player?.id && (
          <TouchableOpacity
            style={styles.item}
            onPress={() => go('PlayerDetails', { playerId: player.id, playerName: player.name, isOwnProfile: true })}
          >
            <Text style={styles.itemText}>👤 My Profile</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.item} onPress={() => go('PlayerDirectory')}>
          <Text style={styles.itemText}>📋 Players</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('Leaderboard')}>
          <Text style={styles.itemText}>🏆 Leaderboard</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('PotGames')}>
          <Text style={styles.itemText}>💰 Pot Games</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('TeamsBrowser')}>
          <Text style={styles.itemText}>👥 Teams</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('Tournaments')}>
          <View style={styles.itemWithBadge}>
            <Text style={styles.itemText}>🏆 Tournaments</Text>
            {activeTournamentCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{activeTournamentCount}</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>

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

        <TouchableOpacity style={styles.item} onPress={() => go('RulesAndBylaws')}>
          <Text style={styles.itemText}>📚 Rules & Bylaws</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('SeasonSignup')}>
          <Text style={styles.itemText}>📝 Season Signup</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={() => go('Feedback')}>
          <Text style={styles.itemText}>💬 Send Feedback</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.item} onPress={openSupport}>
          <Text style={styles.itemText}>🆘 Support</Text>
        </TouchableOpacity>

        {playerData?.teamInfo?.team_id ? (
          <TouchableOpacity
            style={styles.item}
            onPress={() => go('Team', { teamId: playerData.teamInfo.team_id, teamName: playerData.teamInfo.team_name })}
          >
            <Text style={styles.itemText}>🛡️ My Team</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.divider} />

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

        <TouchableOpacity style={styles.item} onPress={onSignOut}>
          <Text style={[styles.itemText, { color: Colors.error }]}>🚪 Sign Out</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.item, styles.deleteItem]} onPress={onDeleteAccount}>
          <Text style={[styles.itemText, styles.deleteText]}>🗑️ Delete Account</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: SCREEN_WIDTH * 0.75,
    backgroundColor: Colors.cardBackground,
    borderRightColor: Colors.borderLight,
    borderRightWidth: 1,
    paddingHorizontal: Spacing.md,
  },
  menuTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  item: {
    paddingVertical: Spacing.md,
    borderBottomColor: Colors.borderLight,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemText: {
    fontSize: Typography.md,
    color: Colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  deleteItem: {
    marginTop: Spacing.xs,
    borderBottomWidth: 0,
  },
  deleteText: {
    color: Colors.error,
    fontSize: Typography.sm,
  },
  itemWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
});
