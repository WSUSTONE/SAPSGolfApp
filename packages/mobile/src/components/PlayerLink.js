import React from 'react';
import { TouchableOpacity, Text, View } from 'react-native';
import { CommonStyles, Colors } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import { RookieBadge } from './ui/RookieBadge';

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
  disabled = false,
  isRookie = false,
}) => {
  const { colors } = useTheme();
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
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={[CommonStyles.listItemName, textStyle, style]}>
          {playerName || 'Unknown Player'}
        </Text>
        {isRookie && <RookieBadge />}
      </View>
    );
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <TouchableOpacity
        onPress={handlePress}
        style={[{ borderRadius: 4, paddingHorizontal: 2, paddingVertical: 1 }, style]}
        activeOpacity={0.7}
      >
        <Text
          style={[
            CommonStyles.listItemName,
            { color: colors.textPrimary },
            textStyle,
          ]}
        >
          {playerName || 'Unknown Player'}
        </Text>
      </TouchableOpacity>
      {isRookie && <RookieBadge />}
    </View>
  );
};

export default PlayerLink;
