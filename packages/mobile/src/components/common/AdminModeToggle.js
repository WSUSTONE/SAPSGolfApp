import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Colors, Typography, Spacing } from '../../styles/CommonStyles';

export const AdminModeToggle = ({ size = 'md', style = {} }) => {
  const { isAdmin, adminModeEnabled, toggleAdminMode } = useAuth();

  console.log('🔧 AdminModeToggle render:', { isAdmin, adminModeEnabled });

  // Only show toggle if user has admin privileges
  if (!isAdmin) {
    console.log('🔧 AdminModeToggle: Not showing - user is not admin');
    return null;
  }

  console.log('🔧 AdminModeToggle: Rendering toggle button');

  const sizes = {
    sm: { fontSize: Typography.xs, padding: Spacing.xs, iconSize: 16 },
    md: { fontSize: Typography.sm, padding: Spacing.sm, iconSize: 20 },
    lg: { fontSize: Typography.md, padding: Spacing.md, iconSize: 24 }
  };

  const currentSize = sizes[size];

  return (
    <TouchableOpacity
      style={[
        styles.container,
        {
          backgroundColor: adminModeEnabled ? Colors.error : Colors.surface,
          borderColor: adminModeEnabled ? Colors.error : Colors.border,
          paddingHorizontal: currentSize.padding,
          paddingVertical: currentSize.padding * 0.7,
        },
        style
      ]}
      onPress={toggleAdminMode}
      activeOpacity={0.7}
    >
      <View style={styles.content}>
        {/* Admin icon */}
        <Ionicons
          name="person-circle"
          size={currentSize.iconSize}
          color={adminModeEnabled ? Colors.white : Colors.textSecondary}
        />
        
        {/* Status indicator */}
        <View
          style={[
            styles.indicator,
            {
              backgroundColor: adminModeEnabled ? Colors.white : Colors.textSecondary,
              width: currentSize.iconSize * 0.4,
              height: currentSize.iconSize * 0.4,
            }
          ]}
        />
        
        {/* Label */}
        <Text
          style={[
            styles.label,
            {
              fontSize: currentSize.fontSize,
              color: adminModeEnabled ? Colors.white : Colors.textSecondary,
            }
          ]}
        >
          {adminModeEnabled ? 'Admin' : 'User'}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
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
  indicator: {
    borderRadius: 10,
  },
  label: {
    fontWeight: '600',
  },
});

export default AdminModeToggle;
