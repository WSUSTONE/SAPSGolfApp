import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, Linking, Alert } from 'react-native';
import { serviceFactory } from '../../config/supabase';
import { Spacing } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * OpponentContactActions - Displays contact buttons for opponent (call, text, email)
 * Fetches contact info from database if not available in match object
 */
const makeStyles = (colors) => ({
  container: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: Spacing.sm,
  },
  infoContainer: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    width: '100%',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIcon: {
    fontSize: 14,
    marginRight: 6,
    width: 18,
  },
  infoText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
    flex: 1,
  },
});

export default function OpponentContactActions({ match }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [contact, setContact] = useState({
    email: match?.opponent_email || null,
    phone: match?.opponent_phone || match?.opponent_phone_number || null,
  });
  const [loading, setLoading] = useState(false);

  // Fetch contact info from database if not in match object
  useEffect(() => {
    let isMounted = true;
    const loadContact = async () => {
      try {
        // If we already have contact info, no need to fetch
        if (match?.opponent_email || match?.opponent_phone || match?.opponent_phone_number) return;
        if (!match?.opponent_id) return;
        
        setLoading(true);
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
        // Silently fail — opponent contact is non-critical
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadContact();
    return () => { isMounted = false; };
  }, [match?.opponent_id, match?.opponent_email, match?.opponent_phone, match?.opponent_phone_number]);

  const opponentName = match?.opponent_name || 'Opponent';
  const firstName = opponentName.split(' ')[0];

  // Don't render if no contact info available
  if (!contact.phone && !contact.email) return null;

  const handleCall = () => {
    if (contact.phone) {
      Linking.openURL(`tel:${contact.phone}`).catch(() => {
        Alert.alert('Error', 'Unable to open phone app');
      });
    }
  };

  const handleText = () => {
    if (contact.phone) {
      Linking.openURL(`sms:${contact.phone}`).catch(() => {
        Alert.alert('Error', 'Unable to open messaging app');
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
      <View style={styles.infoContainer}>
        {contact.phone && (
          <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>📞</Text>
            <TouchableOpacity onPress={handleCall} activeOpacity={0.7}>
              <Text style={styles.infoText}>{contact.phone}</Text>
            </TouchableOpacity>
          </View>
        )}
        {contact.email && (
          <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>✉️</Text>
            <TouchableOpacity onPress={handleEmail} activeOpacity={0.7}>
              <Text style={styles.infoText} numberOfLines={1} ellipsizeMode="tail">{contact.email}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

