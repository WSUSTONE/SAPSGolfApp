import React from 'react';
import { TouchableOpacity, Text } from 'react-native';
import { CommonStyles, Colors } from '../styles/CommonStyles';

/**
 * Universal PlayerLink component for mobile
 * Makes player names clickable and navigates to player profile
 */
export const PlayerLink = ({ 
  playerId, 
  playerName, 
  navigation, 
  style = {},
  textStyle = {},
  disabled = false 
}) => {
  const handlePress = () => {
    if (disabled || !playerId || !navigation) {
      return;
    }
    
    // Navigate to PlayerDetails screen
    navigation.navigate('PlayerDetails', {
      playerId: playerId,
      playerName: playerName
    });
  };

  if (disabled || !playerId || !navigation) {
    // Render as plain text if disabled or missing required props
    return (
      <Text style={[CommonStyles.listItemName, textStyle, style]}>
        {playerName || 'Unknown Player'}
      </Text>
    );
  }

  return (
    <TouchableOpacity 
      onPress={handlePress}
      style={[
        {
          // Add subtle visual feedback for clickable text
          borderRadius: 4,
          paddingHorizontal: 2,
          paddingVertical: 1,
        },
        style
      ]}
      activeOpacity={0.7}
    >
      <Text 
        style={[
          CommonStyles.listItemName,
          {
            color: Colors.primary,
            textDecorationLine: 'underline',
            textDecorationColor: Colors.primary,
          },
          textStyle
        ]}
      >
        {playerName || 'Unknown Player'}
      </Text>
    </TouchableOpacity>
  );
};

export default PlayerLink;
