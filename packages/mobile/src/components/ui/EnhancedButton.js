import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, View } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';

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
  const getButtonStyle = () => {
    let baseStyle;
    
    switch (variant) {
      case 'secondary':
        baseStyle = CommonStyles.buttonSecondary;
        break;
      case 'outline':
        baseStyle = CommonStyles.buttonOutline;
        break;
      case 'small':
        baseStyle = CommonStyles.buttonSmall;
        break;
      case 'danger':
        baseStyle = {
          ...CommonStyles.button,
          backgroundColor: Colors.error,
        };
        break;
      default:
        baseStyle = CommonStyles.button;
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
          color: Colors.primary,
        };
        break;
      case 'small':
        baseTextStyle = CommonStyles.buttonTextSmall;
        break;
      default:
        baseTextStyle = CommonStyles.buttonText;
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
            color={variant === 'outline' ? Colors.primary : Colors.white} 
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
