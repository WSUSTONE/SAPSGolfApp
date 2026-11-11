import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const EnhancedListItem = ({
  title,
  subtitle,
  description,
  leftIcon,
  rightContent,
  onPress,
  highlighted = false,
  style = {},
  titleStyle = {},
  subtitleStyle = {},
  descriptionStyle = {}
}) => {
  const { colors } = useTheme();

  const itemStyle = [
    {
      backgroundColor: highlighted ? colors.primaryLight + '20' : colors.cardBackground,
      padding: Spacing.cardPadding,
      borderRadius: BorderRadius.card,
      marginBottom: Spacing.sm,
      borderWidth: 1,
      borderColor: highlighted ? colors.primary : colors.borderLight,
      ...CommonStyles.shadows?.sm,
    },
    style
  ];

  const ItemContent = () => (
    <View style={itemStyle}>
      <View style={[CommonStyles.row, { alignItems: 'flex-start' }]}>
        {/* Left Icon */}
        {leftIcon && (
          <View style={{ marginRight: Spacing.md, alignItems: 'center', justifyContent: 'center' }}>
            {leftIcon}
          </View>
        )}

        {/* Content */}
        <View style={{ flex: 1 }}>
          {title && (
            <Text style={[
              {
                fontSize: Typography.md,
                fontWeight: '600',
                color: highlighted ? colors.primary : colors.textPrimary,
                marginBottom: subtitle || description ? Spacing.xs : 0,
              },
              titleStyle
            ]}>
              {title}
            </Text>
          )}

          {subtitle && (
            <Text style={[
              {
                fontSize: Typography.sm,
                color: colors.textSecondary,
                marginBottom: description ? Spacing.xs : 0,
              },
              subtitleStyle
            ]}>
              {subtitle}
            </Text>
          )}

          {description && (
            <Text style={[
              {
                fontSize: Typography.sm,
                color: colors.textLight,
                lineHeight: 20,
              },
              descriptionStyle
            ]}>
              {description}
            </Text>
          )}
        </View>

        {/* Right Content */}
        {rightContent && (
          <View style={{ marginLeft: Spacing.md, alignItems: 'flex-end', justifyContent: 'center' }}>
            {rightContent}
          </View>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        <ItemContent />
      </TouchableOpacity>
    );
  }

  return <ItemContent />;
};

export default EnhancedListItem;
