import React from 'react';
import { View, Text } from 'react-native';
import { Colors, BorderRadius, Spacing, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

export const MATCH_STATUS = Object.freeze({
  SCHEDULED: 'scheduled',
  UPCOMING: 'upcoming',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
});

export const getStatusBadgeProps = (status) => {
  switch (status) {
    case MATCH_STATUS.IN_PROGRESS:
      return { label: 'In Progress', variant: 'info' };
    case MATCH_STATUS.SCHEDULED:
      return { label: 'Scheduled', variant: 'warning' };
    case MATCH_STATUS.UPCOMING:
      return { label: 'Upcoming', variant: 'warning' };
    case MATCH_STATUS.COMPLETED:
      return { label: 'Completed', variant: 'success' };
    default:
      return {
        label: status ? String(status).replace(/_/g, ' ') : 'Status',
        variant: 'default',
      };
  }
};

const STATUS_LABELS = {
  [MATCH_STATUS.SCHEDULED]: 'Scheduled',
  [MATCH_STATUS.UPCOMING]: 'Scheduled',
  [MATCH_STATUS.IN_PROGRESS]: 'In Progress',
  [MATCH_STATUS.COMPLETED]: 'Completed',
};

const StatusBadge = ({
  status,
  text,
  variant = 'default', // 'success', 'warning', 'error', 'info', 'default'
  size = 'medium', // accepts: 'small'|'medium'|'large' or aliases 'sm'|'md'|'lg'
  style = {},
  labelMap = STATUS_LABELS,
}) => {
  const { colors } = useTheme();
  const normalizedStatus = status?.toLowerCase?.() || status;
  const overrideVariant = variant === 'default' ? normalizedStatus : variant;

  const getStatusColors = () => {
    switch (overrideVariant) {
      case 'success':
      case 'completed':
      case 'won':
        return {
          backgroundColor: colors.success + '22',
          textColor: colors.success,
          borderColor: colors.success,
        };
      case 'warning':
      case MATCH_STATUS.SCHEDULED:
      case MATCH_STATUS.UPCOMING:
        return {
          backgroundColor: colors.warning + '22',
          textColor: colors.warning,
          borderColor: colors.warning,
        };
      case 'error':
      case 'cancelled':
      case 'lost':
        return {
          backgroundColor: colors.error + '22',
          textColor: colors.error,
          borderColor: colors.error,
        };
      case 'info':
      case MATCH_STATUS.IN_PROGRESS:
        return {
          backgroundColor: colors.info + '22',
          textColor: colors.info,
          borderColor: colors.info,
        };
      default:
        return {
          backgroundColor: Colors.gray100,
          textColor: colors.textSecondary,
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

  const badgeColors = getStatusColors();
  const sizeStyles = getSizeStyles();
  const displayText = text || labelMap?.[normalizedStatus] || status;

  return (
    <View
      style={[
        {
          backgroundColor: badgeColors.backgroundColor,
          borderWidth: 1,
          borderColor: badgeColors.borderColor,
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
          color: badgeColors.textColor,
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
