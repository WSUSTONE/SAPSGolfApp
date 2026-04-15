import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, Linking, Alert } from 'react-native';
import { serviceFactory } from '../../config/supabase';
import { Colors, Spacing } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * OpponentContactInline - Displays opponent contact info inline (email/phone side by side)
 * @param {Object} match - The match data
 * @param {boolean} isOpponentPerspective - If true, current player is the opponent in the row,
 *                                            so we need to swap to player_email/player_phone
 */
export default function OpponentContactInline({ match, isOpponentPerspective = false }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // When current player is the opponent in the row, swap field sources
  const opponentEmail = isOpponentPerspective
    ? (match?.player_email || match?.email)
    : (match?.opponent_email || match?.email);
  const opponentPhone = isOpponentPerspective
    ? (match?.player_phone || match?.player_phone_number)
    : (match?.opponent_phone || match?.opponent_phone_number);
  const opponentId = isOpponentPerspective ? match?.player_id : match?.opponent_id;

  const [contact, setContact] = useState({
    email: opponentEmail || null,
    phone: opponentPhone || null,
  });

  useEffect(() => {
    let isMounted = true;
    const loadContact = async () => {
      try {
        // If we already have email/phone from match data, don't fetch
        if (opponentEmail || opponentPhone) return;
        if (!opponentId) return;

        const playerService = serviceFactory.getPlayerService();
        if (!playerService) return;

        const { data, error } = await playerService.getPlayerByUserId(opponentId);
        if (error) return;

        if (isMounted && data) {
          setContact({
            email: data.email || null,
            phone: data.phone || null
          });
        }
      } catch (e) {
        // Silently fail
      }
    };

    loadContact();
    return () => { isMounted = false };
  }, [opponentId, opponentEmail, opponentPhone]);

  if (!contact.phone && !contact.email) return null;

  const handleCall = () => {
    if (contact.phone) {
      Linking.openURL(`tel:${contact.phone}`).catch(() => {
        Alert.alert('Error', 'Unable to open phone app');
      });
    }
  };

  const handleEmail = () => {
    if (contact.email) {
      Linking.openURL(`mailto:${contact.email}`).catch(() => {
        Alert.alert('Error', 'Unable to open email app');
      });
    }
  };

  return (
    <View style={styles.container}>
      {contact.phone && (
        <TouchableOpacity style={styles.contactItem} onPress={handleCall} activeOpacity={0.7}>
          <Text style={styles.icon}>📞</Text>
          <Text style={styles.text}>{contact.phone}</Text>
        </TouchableOpacity>
      )}
      {contact.email && (
        <TouchableOpacity style={styles.contactItem} onPress={handleEmail} activeOpacity={0.7}>
          <Text style={styles.icon}>✉️</Text>
          <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">{contact.email}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (_colors) => ({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 14,
    marginRight: 4,
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.link || '#2563eb',
  },
});
