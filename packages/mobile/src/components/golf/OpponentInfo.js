import React, { useState, useEffect } from 'react';
import { View, Text, Linking } from 'react-native';
import { serviceFactory } from '../../config/supabase';
import { CommonStyles, Colors, Spacing } from '../../styles/CommonStyles';

const OpponentInfo = ({ match }) => {
  const [contact, setContact] = useState({
    email: match.opponent_email || null,
    phone: match.opponent_phone || null,
  });
  const [loadingContact, setLoadingContact] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const loadContact = async () => {
      try {
        if (match.opponent_email || match.opponent_phone) return;
        if (!match.opponent_id) return;
        setLoadingContact(true);
        const playerService = serviceFactory.getPlayerService();
        if (!playerService) return;
        const { data, error } = await playerService.getPlayerByUserId(match.opponent_id);
        if (error) return;
        if (isMounted && data) {
          setContact({ email: data.email || null, phone: data.phone || null });
        }
      } catch (e) {
        // Silently fail — opponent contact is non-critical
      } finally {
        if (isMounted) setLoadingContact(false);
      }
    };

    loadContact();
    return () => { isMounted = false; };
  }, [match.opponent_id]);

  const hasAny = !!(match.opponent_name || contact.email || contact.phone);
  if (!hasAny) return null;

  return (
    <View style={{ marginTop: Spacing.xs, marginBottom: Spacing.xs }}>
      {match.opponent_name ? (
        <Text style={[CommonStyles.cardDetail, { fontWeight: '600', marginBottom: Spacing.xs }]}>
          🏌️ {match.opponent_name}
          {match.opponent_handicap && ` (HCP: ${match.opponent_handicap})`}
        </Text>
      ) : null}

      {contact.email ? (
        <View style={CommonStyles.infoRow}>
          <Text
            style={[CommonStyles.infoText, { color: Colors.link, textDecorationLine: 'underline' }]}
            onPress={() => Linking.openURL(`mailto:${contact.email}`)}
          >
            📧 Send Email
          </Text>
        </View>
      ) : null}

      {contact.phone ? (
        <View style={CommonStyles.infoRow}>
          <Text
            style={[CommonStyles.infoText, { color: Colors.link, textDecorationLine: 'underline' }]}
            onPress={() => Linking.openURL(`tel:${contact.phone}`)}
          >
            📞 {contact.phone}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

export default OpponentInfo;
