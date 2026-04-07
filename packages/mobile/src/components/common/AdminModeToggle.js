import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Colors, Typography, Spacing, BorderRadius } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';
import { PlayerImpersonationModal } from './PlayerImpersonationModal';

export const AdminModeToggle = ({ size = 'md', style = {} }) => {
  const {
    isAdmin,
    adminModeEnabled,
    toggleAdminMode,
    isImpersonating,
    impersonatedPlayer,
    stopImpersonating,
  } = useAuth();

  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [showImpersonationModal, setShowImpersonationModal] = useState(false);

  // Only show toggle if user has admin privileges
  if (!isAdmin) {
    return null;
  }

  const sizes = {
    sm: { fontSize: Typography.xs, padding: Spacing.xs, iconSize: 16 },
    md: { fontSize: Typography.sm, padding: Spacing.sm, iconSize: 20 },
    lg: { fontSize: Typography.md, padding: Spacing.md, iconSize: 24 }
  };

  const currentSize = sizes[size];

  return (
    <View style={styles.wrapper}>
      {/* Impersonation Banner */}
      {isImpersonating && impersonatedPlayer && (
        <TouchableOpacity
          style={styles.impersonationBanner}
          onPress={stopImpersonating}
        >
          <Ionicons name="eye" size={14} color={Colors.white} />
          <Text style={styles.impersonationText}>
            Viewing as {impersonatedPlayer.name}
          </Text>
          <Ionicons name="close-circle" size={16} color={Colors.white} />
        </TouchableOpacity>
      )}

      <View style={styles.buttonsRow}>
        {/* Admin Mode Toggle */}
        <TouchableOpacity
          style={[
            styles.container,
            {
              backgroundColor: adminModeEnabled ? Colors.error : Colors.surface,
              borderColor: adminModeEnabled ? Colors.error : colors.border,
              paddingHorizontal: currentSize.padding,
              paddingVertical: currentSize.padding * 0.7,
            },
            style
          ]}
          onPress={toggleAdminMode}
          activeOpacity={0.7}
        >
          <View style={styles.content}>
            <Ionicons
              name="shield"
              size={currentSize.iconSize}
              color={adminModeEnabled ? Colors.white : colors.textSecondary}
            />
            <Text
              style={[
                styles.label,
                {
                  fontSize: currentSize.fontSize,
                  color: adminModeEnabled ? Colors.white : colors.textSecondary,
                }
              ]}
            >
              {adminModeEnabled ? 'Admin' : 'User'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Impersonate Button - only show when admin mode is enabled */}
        {adminModeEnabled && !isImpersonating && (
          <TouchableOpacity
            style={[
              styles.impersonateButton,
              {
                paddingHorizontal: currentSize.padding,
                paddingVertical: currentSize.padding * 0.7,
              }
            ]}
            onPress={() => setShowImpersonationModal(true)}
            activeOpacity={0.7}
          >
            <Ionicons
              name="eye"
              size={currentSize.iconSize}
              color={Colors.white}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Impersonation Modal */}
      <PlayerImpersonationModal
        visible={showImpersonationModal}
        onClose={() => setShowImpersonationModal(false)}
      />
    </View>
  );
};

const makeStyles = (colors) => StyleSheet.create({
  wrapper: {
    alignItems: 'flex-end',
  },
  buttonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  container: {
    borderRadius: 20,
    borderWidth: 2,
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  label: {
    fontWeight: '600',
  },
  impersonateButton: {
    backgroundColor: Colors.info || '#2196F3',
    borderRadius: 20,
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  impersonationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.warning || '#ff9800',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
    gap: Spacing.xs,
  },
  impersonationText: {
    color: Colors.white,
    fontSize: Typography.xs,
    fontWeight: '600',
  },
});

export default AdminModeToggle;
