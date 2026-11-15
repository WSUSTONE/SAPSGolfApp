import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, View } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const EnhancedButton = ({
  title,
  onPress,
  variant = 'primary', // 'primary', 'secondary', 'outline', 'small', 'danger'
  disabled = false,
  loading = false,
  style = {},
  textStyle = {},
  icon = null,
  fullWidth = false
}) => {
  const { colors } = useTheme();

  const getButtonStyle = () => {
    let baseStyle;

    switch (variant) {
      case 'secondary':
        baseStyle = CommonStyles.buttonSecondary;
        break;
      case 'outline':
        baseStyle = { ...CommonStyles.buttonOutline, borderColor: colors.primary };
        break;
      case 'small':
        baseStyle = { ...CommonStyles.buttonSmall, backgroundColor: colors.primary };
        break;
      case 'danger':
        baseStyle = {
          ...CommonStyles.button,
          backgroundColor: colors.error,
        };
        break;
      default:
        baseStyle = { ...CommonStyles.button, backgroundColor: colors.primary };
    }

    return [
      baseStyle,
      disabled && { opacity: 0.6 },
      fullWidth && { width: '100%' },
      style
    ];
  };

  const getTextStyle = () => {
    let baseTextStyle;

    switch (variant) {
      case 'outline':
        baseTextStyle = {
          ...CommonStyles.buttonText,
          color: colors.primary,
        };
        break;
      case 'small':
        baseTextStyle = { ...CommonStyles.buttonTextSmall, color: colors.textOnPrimary };
        break;
      default:
        baseTextStyle = { ...CommonStyles.buttonText, color: colors.textOnPrimary };
    }

    return [
      baseTextStyle,
      disabled && { opacity: 0.6 },
      textStyle
    ];
  };

  return (
    <TouchableOpacity
      style={getButtonStyle()}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.7}
    >
      <View style={CommonStyles.row}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'outline' ? colors.primary : colors.textOnPrimary}
            style={{ marginRight: Spacing.sm }}
          />
        ) : icon ? (
          <View style={{ marginRight: Spacing.sm }}>
            {icon}
          </View>
        ) : null}
        
        <Text style={getTextStyle()}>
          {loading ? 'Loading...' : title}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export default EnhancedButton;
