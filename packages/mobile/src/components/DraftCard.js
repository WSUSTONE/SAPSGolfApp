import React, { useState, useEffect } from 'react';
import { View, Text, Alert, StyleSheet, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonStyles, Colors, Spacing } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import EnhancedCard from './ui/EnhancedCard';
import EnhancedButton from './ui/EnhancedButton';
import StatusBadge from './ui/StatusBadge';

const DraftCard = ({ navigation, hideWhenCompleted = false }) => {
  const { colors } = useTheme();
  const [draftInfo, setDraftInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState('');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    loadDraftInfo();
  }, []);

  useEffect(() => {
    const draft = draftInfo?.draft;
    if (!draft?.draft_date || draft.status === 'completed') {
      setCountdown('');
      return;
    }

    const updateCountdown = () => {
      const now = new Date().getTime();
      const draftTime = new Date(draft.draft_date).getTime();
      const distance = draftTime - now;

      if (distance < 0) {
        setCountdown('Draft has started!');
        return;
      }

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      if (days > 0) {
        setCountdown(`${days}d ${hours}h ${minutes}m`);
      } else if (hours > 0) {
        setCountdown(`${hours}h ${minutes}m ${seconds}s`);
      } else if (minutes > 0) {
        setCountdown(`${minutes}m ${seconds}s`);
      } else {
        setCountdown(`${seconds}s`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [draftInfo?.draft?.draft_date, draftInfo?.draft?.status]);

  const loadDraftInfo = async () => {
    try {
      const { serviceFactory } = await import('../config/supabase');
      const draftService = serviceFactory.getDraftService();
      const result = await draftService.getActiveSeasonDraft();
      if (result.success && result.data?.draft) {
        setDraftInfo(result.data);
        // Check if this completed draft was dismissed
        if (result.data.draft.status === 'completed') {
          const raw = await AsyncStorage.getItem('dismissedDrafts');
          const dismissed = raw ? JSON.parse(raw) : [];
          if (dismissed.includes(result.data.draft.id)) {
            setDismissed(true);
          }
        }
      }
    } catch (error) {
      console.error('Error loading draft:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async () => {
    if (!draftInfo?.draft?.id) return;
    try {
      const raw = await AsyncStorage.getItem('dismissedDrafts');
      const list = raw ? JSON.parse(raw) : [];
      if (!list.includes(draftInfo.draft.id)) {
        list.push(draftInfo.draft.id);
        await AsyncStorage.setItem('dismissedDrafts', JSON.stringify(list));
      }
      setDismissed(true);
    } catch (error) {
      console.error('Error dismissing draft:', error);
    }
  };

  const handleDraftPress = async () => {
    if (!draftInfo?.draft) {
      Alert.alert('Draft', 'No active draft found for this season');
      return;
    }

    try {
      if (draftInfo.draft.status === 'completed') {
        navigation.navigate('DraftResults', { draftId: draftInfo.draft.id });
      } else {
        navigation.navigate('DraftStatus', { draftId: draftInfo.draft.id });
      }
    } catch (error) {
      console.error('Error navigating to draft:', error);
      Alert.alert('Error', 'Failed to load draft information');
    }
  };

  if (loading) {
    return null; // Don't show anything while loading
  }

  if (!draftInfo?.draft) {
    return null; // Don't show draft card if no draft exists
  }

  const { draft, playerInDraft, playerTeamName, playerPositionBucket, isPlayersTurn } = draftInfo;

  const formatDraftDate = (dateString) => {
    if (!dateString) return 'Date TBD';
    return new Date(dateString).toLocaleString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  

  const participationText = playerPositionBucket === 1
      ? "You're drafting!"
      : playerPositionBucket
        ? `You're in position ${playerPositionBucket}, waiting your turn to get picked.`
        : "You're participating in this draft";

  const completedParticipationText = playerTeamName
    ? `You're on ${playerTeamName}`
    : playerPositionBucket
      ? `Position ${playerPositionBucket}`
      : 'You participated in this draft';

  // Summary layout for completed drafts
  if (draft.status === 'completed') {
    if (hideWhenCompleted || dismissed) {
      return null;
    }

    return (
      <View style={[completedStyles.banner, { marginBottom: Spacing.md }]}>
        <View style={completedStyles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Text style={{ fontSize: 20 }}>🏆</Text>
            <View style={{ flex: 1 }}>
              <Text style={completedStyles.bannerTitle} numberOfLines={1}>
                Draft Complete
              </Text>
              <Text style={completedStyles.bannerTitle} numberOfLines={1}>
                {draft.season_name}
              </Text>
              {playerInDraft ? (
                <Text style={completedStyles.bannerSub} numberOfLines={2}>
                  {completedParticipationText}
                </Text>
              ) : (
                <Text style={completedStyles.bannerSub}>
                  {draft.team_count} teams • 6 rounds
                </Text>
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <EnhancedButton
              title="View Results"
              onPress={handleDraftPress}
              variant="primary"
              style={completedStyles.button}
              textStyle={completedStyles.buttonText}
            />
            <TouchableOpacity onPress={handleDismiss} style={completedStyles.dismissButton}>
              <Text style={completedStyles.dismissText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // Full layout for active/upcoming drafts
  return (
    <EnhancedCard 
      title={`🎯 ${draft.season_name} Draft`}
      priority={draft.status === 'in_progress'}
      onPress={handleDraftPress}
    >
      <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}> 
        <StatusBadge 
          status={draft.status === 'setup' ? 'scheduled' : draft.status} 
          size="sm" 
        />
        <Text style={CommonStyles.caption}>
          {draft.team_count} Teams • Round {draft.current_round} of 6
        </Text>
      </View>

      {draft.draft_date && (
        <View style={{ marginBottom: Spacing.sm }}>
          <Text style={[CommonStyles.caption, { marginBottom: 4 }]}>🗓️ {formatDraftDate(draft.draft_date)}</Text>
          {countdown ? (
            <Text style={[CommonStyles.cardDetail, { fontWeight: '700', color: Colors.primary }]}>
              {draft.status === 'in_progress' ? 'Draft Started: ' : 'Starts In: '}
              {countdown}
            </Text>
          ) : null}
        </View>
      )}

      {playerInDraft && (
        <View style={[CommonStyles.infoRow, { marginBottom: Spacing.sm }]}> 
          <Text style={[CommonStyles.cardDetail, { fontWeight: '600' }]}> 
            {participationText}
          </Text>
        </View>
      )}

      {!playerInDraft && draft.status !== 'completed' && (
        <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: colors.textSecondary }]}>
          You're not participating in this draft
        </Text>
      )}

      {draft.status === 'in_progress' && (
        <View style={{ marginTop: Spacing.sm }}>
          {isPlayersTurn ? (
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
  banner: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  bannerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  button: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 80,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  dismissButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '700',
  },
});

export default DraftCard;
