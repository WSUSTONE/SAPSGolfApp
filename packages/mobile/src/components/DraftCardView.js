import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import EnhancedCard from './ui/EnhancedCard';
import EnhancedButton from './ui/EnhancedButton';
import StatusBadge from './ui/StatusBadge';

// Presentational draft card shared by the league and tournament drafts. Callers
// pass a normalized `data` shape (status already mapped to the shared vocabulary
// setup/scheduled/in_progress/completed) plus onPress/onDismiss handlers.
const DraftCardView = ({ data, onPress, onDismiss, hideWhenCompleted = false, dismissed = false }) => {
  const { colors } = useTheme();
  const [countdown, setCountdown] = useState('');

  const status = data?.status;
  const draftDate = data?.draftDate;

  useEffect(() => {
    if (!draftDate || status === 'completed') {
      setCountdown('');
      return;
    }
    const updateCountdown = () => {
      const now = new Date().getTime();
      const draftTime = new Date(draftDate).getTime();
      const distance = draftTime - now;
      if (distance < 0) {
        setCountdown('Draft has started!');
        return;
      }
      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);
      if (days > 0) setCountdown(`${days}d ${hours}h ${minutes}m`);
      else if (hours > 0) setCountdown(`${hours}h ${minutes}m ${seconds}s`);
      else if (minutes > 0) setCountdown(`${minutes}m ${seconds}s`);
      else setCountdown(`${seconds}s`);
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [draftDate, status]);

  if (!data) return null;

  const formatDraftDate = (dateString) => {
    if (!dateString) return 'Date TBD';
    return new Date(dateString).toLocaleString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit',
    });
  };

  // Compact banner for completed drafts
  if (status === 'completed') {
    if (hideWhenCompleted || dismissed) return null;
    return (
      <View style={[completedStyles.banner, { marginBottom: Spacing.md }]}>
        <View style={completedStyles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Text style={{ fontSize: 20 }}>🏆</Text>
            <View style={{ flex: 1 }}>
              <Text style={completedStyles.bannerTitle} numberOfLines={1}>Draft Complete</Text>
              <Text style={completedStyles.bannerTitle} numberOfLines={1}>{data.name}</Text>
              {data.playerInDraft && data.completedParticipationText ? (
                <Text style={completedStyles.bannerSub} numberOfLines={2}>{data.completedParticipationText}</Text>
              ) : (
                <Text style={completedStyles.bannerSub}>{data.detailLine}</Text>
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <EnhancedButton
              title="View Results"
              onPress={onPress}
              variant="primary"
              style={completedStyles.button}
              textStyle={completedStyles.buttonText}
            />
            {onDismiss && (
              <TouchableOpacity onPress={onDismiss} style={completedStyles.dismissButton}>
                <Text style={completedStyles.dismissText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }

  // Full layout for active/upcoming drafts
  return (
    <EnhancedCard
      title={`🎯 ${data.name} Draft`}
      priority={status === 'in_progress'}
      onPress={onPress}
    >
      <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}>
        <StatusBadge status={status === 'setup' ? 'scheduled' : status} size="sm" />
        <Text style={CommonStyles.caption}>{data.detailLine}</Text>
      </View>

      {draftDate && (
        <View style={{ marginBottom: Spacing.sm }}>
          <Text style={[CommonStyles.caption, { marginBottom: 4 }]}>🗓️ {formatDraftDate(draftDate)}</Text>
          {countdown ? (
            <Text style={[CommonStyles.cardDetail, { fontWeight: '700', color: Colors.primary }]}>
              {status === 'in_progress' ? 'Draft Started: ' : 'Starts In: '}{countdown}
            </Text>
          ) : null}
        </View>
      )}

      {data.playerInDraft && data.participationText && (
        <View style={[CommonStyles.infoRow, { marginBottom: Spacing.sm }]}>
          <Text style={[CommonStyles.cardDetail, { fontWeight: '600' }]}>{data.participationText}</Text>
        </View>
      )}

      {!data.playerInDraft && (
        <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: colors.textSecondary }]}>
          You're not participating in this draft
        </Text>
      )}

      {status === 'in_progress' && (
        <View style={{ marginTop: Spacing.sm }}>
          {data.isPlayersTurn ? (
            <Text style={[CommonStyles.caption, { fontWeight: 'bold', color: Colors.error || '#d32f2f' }]}>
              🔥 Your Team's Turn to Pick!
            </Text>
          ) : (
            <Text style={[CommonStyles.caption, { fontWeight: 'bold', color: Colors.primary }]}>
              🔥 Draft is live! Tap to view progress
            </Text>
          )}
        </View>
      )}
    </EnhancedCard>
  );
};

const completedStyles = StyleSheet.create({
  banner: { backgroundColor: '#1e293b', borderRadius: 12, padding: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bannerTitle: { fontSize: 15, fontWeight: '700', color: '#fff' },
  bannerSub: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  button: {
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 8, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 14, paddingVertical: 8, minWidth: 80,
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  dismissButton: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  dismissText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700' },
});

export default DraftCardView;
