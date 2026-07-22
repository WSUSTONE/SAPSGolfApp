import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { PlayerAvatar } from './PlayerAvatar';

/**
 * Player avatar with a small rank/position number overlaid at the bottom-right
 * corner. The photo (or initials fallback) is the visual anchor; the number is
 * supplementary context, not the lead element.
 *
 * Usage:
 *   <RankedPlayerAvatar name="Bob Smith" photoUrl={url} rank={1} size={44} />
 *   <RankedPlayerAvatar name="Bob Smith" photoUrl={url} rank={3} size={44} badgeColor="#10b981" />
 */
const RankedPlayerAvatar = ({
  name,
  photoUrl,
  rank,           // number to show in the badge (null/undefined = no badge)
  size = 44,
  style,
  badgeColor,     // overrides theme primary for the badge
}) => {
  const { colors } = useTheme();
  const badgeSize = Math.round(size * 0.42);  // ~42% of avatar size
  const badgeFontSize = badgeSize <= 18 ? 9 : 11;

  return (
    <View style={[{ width: size, height: size }, style]}>
      <PlayerAvatar name={name} photoUrl={photoUrl} size={size} />
      {rank != null && (
        <View
          style={{
            position: 'absolute',
            bottom: -3,
            right: -3,
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            backgroundColor: badgeColor ?? colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1.5,
            borderColor: 'white',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.2,
            shadowRadius: 1,
            elevation: 2,
          }}
        >
          <Text
            style={{
              color: 'white',
              fontSize: badgeFontSize,
              fontWeight: '800',
              lineHeight: badgeFontSize + 2,
            }}
          >
            {rank}
          </Text>
        </View>
      )}
    </View>
  );
};

export default RankedPlayerAvatar;
