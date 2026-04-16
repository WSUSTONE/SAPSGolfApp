import React from 'react';
import { View, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

/**
 * Small circular badge shown next to a player name when they are in their first season.
 * Matches the web RookieChip style — amber outlined circle with a star icon.
 */
export const RookieBadge = ({ size = 18 }) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 1.5,
      borderColor: '#c20c0c',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <MaterialIcons name="auto-awesome" size={size * 0.6} color="#c20c0c" />
  </View>
);

export default RookieBadge;
