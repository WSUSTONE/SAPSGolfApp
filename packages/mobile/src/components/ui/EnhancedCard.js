import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const EnhancedCard = ({
  children,
  title,
  subtitle,
  headerRight,
  onPress,
  priority = false,
  elevated = false,
  size = 'md', // 'sm' | 'md' | 'lg'
  dense = false,
  style = {},
  titleStyle = {},
  subtitleStyle = {},
  contentStyle = {}
}) => {
  // Size mappings for typography and padding overrides
  const sizeMap = {
    sm: {
      titleFontSize: Typography.lg,
      subtitleFontSize: Typography.md,
      padding: Spacing.cardPadding - 2,
      headerMarginBottom: Spacing.sm,
      contentGap: Spacing.sm,
    },
    md: {
      titleFontSize: Typography.xl,
      subtitleFontSize: Typography.lg,
      padding: Spacing.cardPadding,
      headerMarginBottom: Spacing.md,
      contentGap: Spacing.md,
    },
    lg: {
      titleFontSize: Typography.xxl,
      subtitleFontSize: Typography.xl,
      padding: Spacing.cardPadding + 2,
      headerMarginBottom: Spacing.lg,
      contentGap: Spacing.lg,
    },
  };

  const sz = sizeMap[size] || sizeMap.md;
  const { colors } = useTheme();

  const baseCardStyle = priority
    ? CommonStyles.priorityCard
    : elevated
    ? CommonStyles.cardElevated
    : CommonStyles.card;

  const cardStyle = [
    baseCardStyle,
    { padding: dense ? Math.max(12, sz.padding - 4) : sz.padding, backgroundColor: colors.cardBackground },
    style,
  ];

  const computedTitleStyle = [
    CommonStyles.cardTitle,
    { fontSize: sz.titleFontSize },
    titleStyle,
    { color: colors.textPrimary },
  ];

  const computedSubtitleStyle = [
    CommonStyles.cardSubtitle,
    { fontSize: sz.subtitleFontSize },
    subtitleStyle,
    { color: colors.textSecondary },
  ];

  const CardContent = () => (
    <View style={cardStyle}>
      {(title || subtitle || headerRight) && (
        <View style={[
          CommonStyles.cardHeader,
          { marginBottom: sz.headerMarginBottom },
          (headerRight) && { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
        ]}>
          <View style={{ flex: 1 }}>
            {title && (
              <Text style={computedTitleStyle}>
                {title}
              </Text>
            )}
            {subtitle && (
              <Text style={computedSubtitleStyle}>
                {subtitle}
              </Text>
            )}
          </View>
          {headerRight && (
            <View style={{ marginLeft: 8 }}>
              {headerRight}
            </View>
          )}
        </View>
      )}
      <View style={[{ gap: dense ? Spacing.xs : sz.contentGap }, contentStyle]}>
        {children}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        <CardContent />
      </TouchableOpacity>
    );
  }

  return <CardContent />;
};

export default EnhancedCard;
