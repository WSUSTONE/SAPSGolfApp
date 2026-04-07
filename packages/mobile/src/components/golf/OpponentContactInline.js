import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, Linking, Alert } from 'react-native';
import { serviceFactory } from '../../config/supabase';
import { Colors, Spacing } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * OpponentContactInline - Displays opponent contact info inline (email/phone side by side)
 */
export default function OpponentContactInline({ match }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [contact, setContact] = useState({
    email: match?.opponent_email || null,
    phone: match?.opponent_phone || match?.opponent_phone_number || null,
  });

  useEffect(() => {
    let isMounted = true;
    const loadContact = async () => {
      try {
        if (match?.opponent_email || match?.opponent_phone || match?.opponent_phone_number) return;
        if (!match?.opponent_id) return;

        const playerService = serviceFactory.getPlayerService();
        if (!playerService) return;

        const { data, error } = await playerService.getPlayerByUserId(match.opponent_id);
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
    return () => { isMounted = false; };
  }, [match?.opponent_id, match?.opponent_email, match?.opponent_phone, match?.opponent_phone_number]);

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
