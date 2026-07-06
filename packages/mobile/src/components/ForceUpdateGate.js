import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { useTheme } from '../contexts/ThemeContext';
import { useAppUpdateCheck } from '../hooks/useAppUpdateCheck';

/**
 * Full-screen, non-dismissible gate shown when the installed app is below
 * app_releases.min_version for the platform. Unlike AppUpdateBanner (soft,
 * dismissible), there is deliberately no close button and no way past it —
 * the user must update to continue.
 *
 * Rendered as an absolute-fill overlay above the app so it blocks all
 * interaction with the screens underneath. Returns null when not forced,
 * so it has no effect in the normal case.
 */
const ForceUpdateGate = () => {
  const { colors } = useTheme();
  const { forceUpdate, installedVersion, minVersion, releaseNotes, storeUrl } = useAppUpdateCheck();

  const handleUpdate = useCallback(() => {
    // openURL handles both itms-apps: (iOS) and market: (Android) schemes.
    Linking.openURL(storeUrl).catch(() => {
      // Deep scheme unsupported (rare) — user can search the store manually.
    });
  }, [storeUrl]);

  if (!forceUpdate) return null;

  return (
    <View style={[styles.overlay, { backgroundColor: colors.background }]} pointerEvents="auto">
      <View style={styles.content}>
        <Text style={styles.icon}>⬆️</Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Update required</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {releaseNotes
            ? releaseNotes
            : 'This version of SAPS Golf is no longer supported. Please update to keep using the app.'}
        </Text>
        {(installedVersion || minVersion) && (
          <Text style={[styles.versions, { color: colors.textSecondary }]}>
            {installedVersion ? `You have v${installedVersion}` : ''}
            {installedVersion && minVersion ? ' · ' : ''}
            {minVersion ? `Minimum v${minVersion}` : ''}
          </Text>
        )}
        <TouchableOpacity
          onPress={handleUpdate}
          style={[styles.button, { backgroundColor: colors.primary }]}
          activeOpacity={0.85}
        >
          <Text style={[styles.buttonText, { color: colors.white }]}>Update Now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  content: {
    alignItems: 'center',
    maxWidth: 360,
  },
  icon: {
    fontSize: 48,
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 12,
  },
  versions: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 24,
  },
  button: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
    minWidth: 200,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
  },
});

export default ForceUpdateGate;
