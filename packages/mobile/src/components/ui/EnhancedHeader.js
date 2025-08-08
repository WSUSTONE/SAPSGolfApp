import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';

const EnhancedHeader = ({ 
  title,
  subtitle,
  onClose,
  onBack,
  rightAction,
  style = {},
  showCloseButton = true,
  showBackButton = false
}) => {
  return (
    <View style={[CommonStyles.header, style]}>
      <View style={CommonStyles.headerContent}>
        {/* Left Action */}
        <View style={{ width: 40 }}>
          {showBackButton && onBack && (
            <TouchableOpacity 
              style={CommonStyles.headerButton}
              onPress={onBack}
            >
              <Text style={CommonStyles.headerButtonText}>←</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Title Section */}
        <View style={CommonStyles.headerText}>
          <Text style={CommonStyles.headerTitle}>{title}</Text>
          {subtitle && (
            <Text style={CommonStyles.headerSubtitle}>{subtitle}</Text>
          )}
        </View>

        {/* Right Action */}
        <View style={{ width: 40, alignItems: 'flex-end' }}>
          {rightAction ? (
            rightAction
          ) : showCloseButton && onClose ? (
            <TouchableOpacity 
              style={CommonStyles.headerCloseButton}
              onPress={onClose}
            >
              <Text style={CommonStyles.closeButtonText}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default EnhancedHeader;
