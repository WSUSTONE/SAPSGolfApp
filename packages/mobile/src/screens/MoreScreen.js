import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { notificationService } from '../services/notificationService';
import { Colors, Spacing, Typography } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import { themes, themeOrder } from '../styles/themes';

export default function MoreScreen({ navigation }) {
  const { player, playerData, isAdmin, adminModeEnabled, signOut } = useAuth();
  const { colors, themeName, setTheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!player?.id) return;
    notificationService.getUnreadCount(player.id).then(n => setUnreadCount(n || 0));
  }, [player?.id]);

  const go = (screen, params) => navigation.navigate(screen, params);

  const openURL = async (url) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Error', 'Could not open link.');
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* Account */}
      <Text style={styles.sectionHeader}>Account</Text>
      <View style={styles.section}>
        {player?.id && (
          <Row
            icon="👤"
            label="My Profile"
            onPress={() => go('PlayerDetails', { playerId: player.id, playerName: player.name, isOwnProfile: true })}
          />
        )}
        <Row
          icon="🔔"
          label="Notifications"
          badge={unreadCount > 0 ? unreadCount : undefined}
          onPress={() => go('Notifications')}
          last
        />
      </View>

      {/* On the Course */}
      <Text style={styles.sectionHeader}>On the Course</Text>
      <View style={styles.section}>
        <Row icon="📍" label="GPS Distance" sublabel="Start a round · distance to green" onPress={() => go('GpsRound')} last />
      </View>

      {/* League */}
      <Text style={styles.sectionHeader}>League</Text>
      <View style={styles.section}>
        <Row icon="🏆" label="Tournaments" onPress={() => go('Tournaments')} />
        <Row icon="📈" label="Index Performance" onPress={() => go('IndexPerformance')} />
        <Row icon="👥" label="Player Directory" onPress={() => go('PlayerDirectory')} />
        <Row icon="📋" label="Season Signup" onPress={() => go('SeasonSignup')} />
        <Row icon="📚" label="Rules & Bylaws" onPress={() => go('RulesAndBylaws')} last />
      </View>

      {/* Appearance */}
      <Text style={styles.sectionHeader}>Appearance</Text>
      <View style={styles.section}>
        {themeOrder.map((key, index) => {
          const t = themes[key];
          const active = themeName === key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.themeRow, active && styles.themeRowActive, index === themeOrder.length - 1 && styles.lastRow]}
              onPress={() => setTheme(key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.themeName, { color: active ? colors.primary : colors.textPrimary }]}>
                {t.name}
              </Text>
              {active && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Support */}
      <Text style={styles.sectionHeader}>Support</Text>
      <View style={styles.section}>
        <Row icon="💬" label="Send Feedback" onPress={() => go('Feedback')} />
        <Row icon="🆘" label="Support" external onPress={() => openURL('https://saps.wsustone.com/support')} />
        <Row icon="🔒" label="Privacy Policy" external onPress={() => openURL('https://saps.wsustone.com/privacy')} last />
      </View>

      {/* Admin */}
      {isAdmin && adminModeEnabled && (
        <>
          <Text style={styles.sectionHeader}>Admin</Text>
          <View style={styles.section}>
            <Row icon="🔔" label="Notification Test" onPress={() => go('NotificationTest')} last />
          </View>
        </>
      )}

      {/* Danger zone */}
      <View style={[styles.section, { marginTop: Spacing.xl }]}>
        <TouchableOpacity style={styles.row} onPress={handleSignOut} activeOpacity={0.7}>
          <Text style={styles.rowIcon}>🚪</Text>
          <Text style={[styles.rowLabel, { color: colors.error }]}>Sign Out</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.row, styles.lastRow]} onPress={() => go('DeleteAccount')} activeOpacity={0.7}>
          <Text style={styles.rowIcon}>🗑️</Text>
          <Text style={[styles.rowLabel, styles.deleteLabel]}>Delete Account</Text>
        </TouchableOpacity>
      </View>

      <View style={{ height: Spacing.xl }} />
    </ScrollView>
  );
}

function Row({ icon, label, sublabel, badge, external, last, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.row, last && styles.lastRow]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={styles.rowIcon}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {sublabel && <Text style={styles.rowSublabel}>{sublabel}</Text>}
      </View>
      <View style={styles.rowRight}>
        {badge != null && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        )}
        <Text style={styles.chevron}>{external ? '↗' : '›'}</Text>
      </View>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  content: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  sectionHeader: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  section: {
    backgroundColor: colors.cardBackground,
    borderRadius: 12,
    marginHorizontal: Spacing.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rowIcon: {
    fontSize: 18,
    width: 28,
  },
  rowLabel: {
    fontSize: Typography.md,
    fontWeight: '400',
    color: colors.textPrimary,
  },
  rowSublabel: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: 1,
  },
  deleteLabel: {
    color: colors.error,
    fontSize: Typography.sm,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  chevron: {
    fontSize: 18,
    color: colors.textSecondary,
    fontWeight: '300',
  },
  badge: {
    backgroundColor: colors.error,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  themeRowActive: {
    backgroundColor: colors.backgroundSecondary,
  },
  themeName: {
    fontSize: Typography.md,
    fontWeight: '500',
  },
  checkmark: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: '600',
  },
});
