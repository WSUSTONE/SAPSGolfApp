import React, { useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

const getInitials = (name) => {
  if (!name) return '?';
  return name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

/**
 * Consistent player avatar for mobile. Shows the player's profile photo when a
 * photoUrl is present and loads; otherwise (or on image load error) falls back
 * to initials on a colored circle. Mirrors the web PlayerAvatar.
 */
export const PlayerAvatar = ({ name, photoUrl, size = 40, style }) => {
  const { colors } = useTheme();
  const [errored, setErrored] = useState(false);
  const showImage = !!photoUrl && !errored;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: photoUrl }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          onError={() => setErrored(true)}
        />
      ) : (
        <Text style={[styles.initials, { color: colors.white, fontSize: size * 0.4 }]}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  initials: {
    fontWeight: '700',
  },
});

export default PlayerAvatar;
