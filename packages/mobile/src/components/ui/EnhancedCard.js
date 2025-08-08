import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing, BorderRadius, Shadows } from '../../styles/CommonStyles';

const EnhancedCard = ({ 
  children,
  title,
  subtitle,
  onPress,
  priority = false,
  elevated = false,
  style = {},
  titleStyle = {},
  subtitleStyle = {},
  contentStyle = {}
}) => {
  const cardStyle = [
    priority ? CommonStyles.priorityCard : 
    elevated ? CommonStyles.cardElevated : 
    CommonStyles.card,
    style
  ];

  const CardContent = () => (
    <View style={cardStyle}>
      {(title || subtitle) && (
        <View style={[CommonStyles.cardHeader, { marginBottom: title || subtitle ? Spacing.md : 0 }]}>
          {title && (
            <Text style={[CommonStyles.cardTitle, titleStyle]}>
              {title}
            </Text>
          )}
          {subtitle && (
            <Text style={[CommonStyles.cardSubtitle, subtitleStyle]}>
              {subtitle}
            </Text>
          )}
        </View>
      )}
      <View style={contentStyle}>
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
