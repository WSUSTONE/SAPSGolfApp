import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../contexts/ThemeContext';
import { useAppUpdateCheck } from '../hooks/useAppUpdateCheck';

const DISMISS_KEY_PREFIX = 'app-update-banner-dismissed-';

/**
 * Banner shown when the installed app is behind the latest version published
 * to the current platform's store. Dismissal is keyed by the latest_version
 * string so a new release re-shows the banner even if the user dismissed
 * the prior one.
 */
const AppUpdateBanner = () => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const {
    updateAvailable,
    latestVersion,
    installedVersion,
    releaseNotes,
    storeUrl,
  } = useAppUpdateCheck();

  const [dismissed, setDismissed] = useState(true); // hidden until we know

  // Re-read dismissal state when the latest_version changes — a new
  // release should always pop the banner again even if the user dismissed
  // the previous one.
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (!latestVersion) return;
      try {
        const val = await AsyncStorage.getItem(`${DISMISS_KEY_PREFIX}${latestVersion}`);
        if (!cancelled) setDismissed(val === 'true');
      } catch {
        if (!cancelled) setDismissed(false);
      }
    };
    check();
    return () => {
      cancelled = true;
    };
  }, [latestVersion]);

  const handleDismiss = useCallback(async () => {
    setDismissed(true);
    if (latestVersion) {
      try {
        await AsyncStorage.setItem(`${DISMISS_KEY_PREFIX}${latestVersion}`, 'true');
      } catch {
        // ignore — dismissal will simply re-show on next launch
      }
    }
  }, [latestVersion]);

  const handleUpdate = useCallback(() => {
    // openURL handles both itms-apps: and market: schemes
    Linking.openURL(storeUrl).catch(() => {
      // If the deep scheme isn't supported (rare), fall through silently —
      // the user can search the store manually.
    });
  }, [storeUrl]);

  if (!updateAvailable || dismissed) return null;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.info + '22',
          borderBottomColor: colors.info + '33',
          paddingTop: insets.top + 10,
        },
      ]}
    >
      <View style={styles.row}>
        <Text style={styles.icon}>⬆️</Text>
        <View style={styles.textBlock}>
          <Text style={[styles.title, { color: colors.info }]}>
            Update available — v{latestVersion}
          </Text>
          <Text style={[styles.subtitle, { color: colors.info }]}>
            {releaseNotes
              ? releaseNotes
              : `You're on ${installedVersion ?? 'an older version'}. Tap Update to get the latest.`}
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleUpdate}
          style={[styles.updateButton, { borderColor: colors.info }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.updateButtonText, { color: colors.info }]}>Update</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleDismiss}
          style={styles.dismissButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={[styles.dismissIcon, { color: colors.info }]}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 18,
    marginRight: 12,
  },
  textBlock: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    opacity: 0.9,
  },
  updateButton: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    marginRight: 6,
  },
  updateButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dismissButton: {
    padding: 4,
  },
  dismissIcon: {
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default AppUpdateBanner;
