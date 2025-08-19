import React from 'react';
import { View, Text } from 'react-native';
import { Colors, BorderRadius, Spacing, Typography } from '../../styles/CommonStyles';

const StatusBadge = ({ 
  status, 
  text, 
  variant = 'default', // 'success', 'warning', 'error', 'info', 'default'
  size = 'medium', // accepts: 'small'|'medium'|'large' or aliases 'sm'|'md'|'lg'
  style = {} 
}) => {
  const getStatusColors = () => {
    switch (variant || status?.toLowerCase()) {
      case 'success':
      case 'completed':
      case 'won':
        return {
          backgroundColor: Colors.successLight,
          textColor: Colors.success,
          borderColor: Colors.success,
        };
      case 'warning':
      case 'pending':
      case 'scheduled':
        return {
          backgroundColor: Colors.warningLight,
          textColor: Colors.warning,
          borderColor: Colors.warning,
        };
      case 'error':
      case 'cancelled':
      case 'lost':
        return {
          backgroundColor: Colors.errorLight,
          textColor: Colors.error,
          borderColor: Colors.error,
        };
      case 'info':
      case 'in_progress':
      case 'active':
        return {
          backgroundColor: Colors.infoLight,
          textColor: Colors.info,
          borderColor: Colors.info,
        };
      default:
        return {
          backgroundColor: Colors.gray100,
          textColor: Colors.textSecondary,
          borderColor: Colors.gray300,
        };
    }
  };

  const getSizeStyles = () => {
    // Backward compatible aliasing
    const normalized = (size === 'sm') ? 'small' : (size === 'md') ? 'medium' : (size === 'lg') ? 'large' : size;
    switch (normalized) {
      case 'small':
        return {
          paddingHorizontal: Spacing.xs,
          paddingVertical: 2,
          fontSize: Typography.xs,
          minHeight: 20,
        };
      case 'large':
        return {
          paddingHorizontal: Spacing.md,
          paddingVertical: Spacing.xs,
          fontSize: Typography.md,
          minHeight: 32,
        };
      default: // medium
        return {
          paddingHorizontal: Spacing.sm,
          paddingVertical: 4,
          fontSize: Typography.sm,
          minHeight: 24,
        };
    }
  };

  const colors = getStatusColors();
  const sizeStyles = getSizeStyles();
  const displayText = text || status;

  return (
    <View
      style={[
        {
          backgroundColor: colors.backgroundColor,
          borderWidth: 1,
          borderColor: colors.borderColor,
          borderRadius: BorderRadius.full,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: 'flex-start',
          ...sizeStyles,
        },
        style,
      ]}
    >
      <Text
        style={{
          color: colors.textColor,
          fontSize: sizeStyles.fontSize,
          fontWeight: '600',
          textTransform: 'capitalize',
        }}
      >
        {displayText}
      </Text>
    </View>
  );
};

export default StatusBadge;
