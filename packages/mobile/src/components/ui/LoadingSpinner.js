import React from 'react';
import { View, ActivityIndicator, Text } from 'react-native';
import { CommonStyles, Colors, Typography, Spacing } from '../../styles/CommonStyles';

const LoadingSpinner = ({ 
  size = 'large', 
  color = Colors.primary, 
  text = 'Loading...', 
  showText = true,
  style = {} 
}) => {
  return (
    <View style={[CommonStyles.centerContent, CommonStyles.container, style]}>
      <ActivityIndicator 
        size={size} 
        color={color}
        style={{ marginBottom: showText ? Spacing.md : 0 }}
      />
      {showText && (
        <Text style={CommonStyles.loadingText}>
          {text}
        </Text>
      )}
    </View>
  );
};

export default LoadingSpinner;
