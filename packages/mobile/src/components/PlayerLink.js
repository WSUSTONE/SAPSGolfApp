import React from 'react';
import { TouchableOpacity, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CommonStyles, Colors } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { RookieBadge } from './ui/RookieBadge';
import { PlayerAvatar } from './ui/PlayerAvatar';

/**
 * Universal PlayerLink for mobile.
 *
 * Tapping the player name navigates to PlayerDetails. When already on
 * PlayerDetails we `replace` instead of `push` to keep the nav stack flat.
 *
 * Self-links (current user → own profile) render as plain text by default,
 * since a round-trip to your own page is a no-op.
 */
export const PlayerLink = ({
  playerId,
  playerName,
  navigation: navigationProp,   // kept for backwards-compat; new callers don't need to pass this
  style = {},
  textStyle = {},
  disabled = false,
  isRookie = false,
  suppressSelfLink = true,
  showAvatar = false,           // render a small profile avatar before the name
  photoUrl = null,              // player's profile_photo_url (falls back to initials)
  avatarSize = 24,
}) => {
  const { colors } = useTheme();
  const { player } = useAuth();
  const hookNavigation = useNavigation();
  const hookRoute = useRoute();
  const navigation = navigationProp || hookNavigation;

  const isSelf = suppressSelfLink && player?.id && playerId && player.id === playerId;
  const inactive = disabled || !playerId || !navigation || isSelf;

  const handlePress = () => {
    if (inactive) return;
    const params = { playerId, playerName };
    if (hookRoute?.name === 'PlayerDetails') {
      // Avoid pushing PlayerDetails on top of PlayerDetails — replace keeps the stack flat.
      navigation.replace?.('PlayerDetails', params) ?? navigation.navigate('PlayerDetails', params);
    } else {
      (navigation.push ?? navigation.navigate).call(navigation, 'PlayerDetails', params);
    }
  };

  const labelStyle = [
    CommonStyles.listItemName,
    { color: inactive ? colors.textPrimary : Colors.primary },
    textStyle,
  ];

  const avatar = showAvatar ? (
    <PlayerAvatar name={playerName} photoUrl={photoUrl} size={avatarSize} />
  ) : null;

  if (inactive) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {avatar}
        <Text style={labelStyle}>{playerName || 'Unknown Player'}</Text>
        {isRookie && <RookieBadge />}
      </View>
    );
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {avatar}
      <TouchableOpacity
        onPress={handlePress}
        style={[{ borderRadius: 4, paddingHorizontal: 2, paddingVertical: 1 }, style]}
        activeOpacity={0.7}
      >
        <Text style={labelStyle}>{playerName || 'Unknown Player'}</Text>
      </TouchableOpacity>
      {isRookie && <RookieBadge />}
    </View>
  );
};

export default PlayerLink;
