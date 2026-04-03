import React, { useState, useEffect } from 'react';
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
  const { player, playerData, isAdmin, signOut } = useAuth();
  const { colors, themeName, setTheme } = useTheme();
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
    <ScrollView style={[styles.container, { backgroundColor: colors.backgroundSecondary }]} contentContainerStyle={styles.content}>

      {/* Account */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Account</Text>
      <View style={[styles.section, { backgroundColor: colors.cardBackground }]}>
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

      {/* League */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>League</Text>
      <View style={[styles.section, { backgroundColor: colors.cardBackground }]}>
        <Row icon="📋" label="Player Directory" onPress={() => go('PlayerDirectory')} />
        <Row icon="📝" label="Season Signup" onPress={() => go('SeasonSignup')} />
        <Row icon="📚" label="Rules & Bylaws" onPress={() => go('RulesAndBylaws')} last />
      </View>

      {/* Appearance */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Appearance</Text>
      <View style={[styles.section, { padding: Spacing.md, backgroundColor: colors.cardBackground }]}>
        <Text style={styles.themeLabel}>Theme</Text>
        <View style={styles.themeRow}>
          {themeOrder.map((key) => {
            const t = themes[key];
            const active = themeName === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.themeSwatch, active && styles.themeSwatchActive]}
                onPress={() => setTheme(key)}
                activeOpacity={0.75}
              >
                <View style={[styles.swatchDot, { backgroundColor: t.colors.headerBackground }]} />
                <View style={[styles.swatchDot, { backgroundColor: t.colors.cardBackground, borderWidth: 1, borderColor: t.colors.border }]} />
                <View style={[styles.swatchDot, { backgroundColor: t.colors.tabBarActive }]} />
                <Text style={[styles.swatchName, active && styles.swatchNameActive]}>{t.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Support */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Support</Text>
      <View style={[styles.section, { backgroundColor: colors.cardBackground }]}>
        <Row icon="💬" label="Send Feedback" onPress={() => go('Feedback')} />
        <Row icon="🆘" label="Support" external onPress={() => openURL('https://saps.wsustone.com/support')} />
        <Row icon="🔒" label="Privacy Policy" external onPress={() => openURL('https://saps.wsustone.com/privacy')} last />
      </View>

      {/* Admin */}
      {isAdmin && (
        <>
          <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Admin</Text>
          <View style={[styles.section, { backgroundColor: colors.cardBackground }]}>
            <Row icon="🔔" label="Notification Test" onPress={() => go('NotificationTest')} last />
          </View>
        </>
      )}

      {/* Danger zone */}
      <View style={[styles.section, { marginTop: Spacing.xl, backgroundColor: colors.cardBackground }]}>
        <TouchableOpacity style={styles.row} onPress={handleSignOut} activeOpacity={0.7}>
          <Text style={styles.rowIcon}>🚪</Text>
          <Text style={[styles.rowLabel, { color: Colors.error }]}>Sign Out</Text>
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

function Row({ icon, label, badge, external, last, onPress }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[styles.row, last && styles.lastRow]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={styles.rowIcon}>{icon}</Text>
      <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{label}</Text>
      <View style={styles.rowRight}>
        {badge != null && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        )}
        <Text style={[styles.chevron, { color: colors.textSecondary }]}>{external ? '↗' : '›'}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundSecondary,
  },
  content: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  sectionHeader: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  section: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    marginHorizontal: Spacing.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderLight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rowIcon: {
    fontSize: 18,
    width: 28,
  },
  rowLabel: {
    flex: 1,
    fontSize: Typography.md,
    fontWeight: '400',
    color: Colors.textPrimary,
  },
  deleteLabel: {
    color: Colors.error,
    fontSize: Typography.sm,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  chevron: {
    fontSize: 18,
    color: Colors.textSecondary,
    fontWeight: '300',
  },
  badge: {
    backgroundColor: Colors.error,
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
  themeLabel: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  themeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  themeSwatch: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.sm,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: Colors.backgroundSecondary,
  },
  themeSwatchActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.white,
  },
  swatchDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  swatchName: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  swatchNameActive: {
    fontWeight: '700',
    color: Colors.primary,
  },
});
