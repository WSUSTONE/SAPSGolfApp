import React, { useState, useEffect } from 'react';
import { View, Text, Alert, StyleSheet } from 'react-native';
import { CommonStyles, Colors, Spacing } from '../styles/CommonStyles';
import EnhancedCard from './ui/EnhancedCard';
import EnhancedButton from './ui/EnhancedButton';
import StatusBadge from './ui/StatusBadge';

const DraftCard = ({ navigation, hideWhenCompleted = false }) => {
  const [draftInfo, setDraftInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDraftInfo();
  }, []);

  const loadDraftInfo = async () => {
    try {
      const { serviceFactory } = await import('../config/supabase');
      
      // Check if there's an active team-based season (only team-based seasons have drafts)
      const { supabase } = await import('../config/supabase');
      const { data: teamBasedSeason } = await supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .eq('season_type', 'team_based')
        .limit(1);

      // Only load draft for team-based seasons
      if (teamBasedSeason && teamBasedSeason.length > 0) {
        const draftService = serviceFactory.getDraftService();
        const result = await draftService.getActiveSeasonDraft();
        if (result.success && result.data?.draft) {
          setDraftInfo(result.data);
        }
      }
      // For individual/tournament seasons, don't show draft card at all
    } catch (error) {
      console.error('Error loading draft:', error);
    } finally {
      setLoading(false);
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

  const { draft, playerInDraft, playerTeamName } = draftInfo;

  // Summary layout for completed drafts
  if (draft.status === 'completed') {
    if (hideWhenCompleted) {
      return null;
    }

    return (
      <View style={[completedStyles.banner, { marginBottom: Spacing.md }]}>
        <View style={completedStyles.bannerHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 22 }}>🏆</Text>
            <View>
              <Text style={completedStyles.bannerTitle}>
                {draft.season_name} Draft Complete
              </Text>
              <Text style={completedStyles.bannerSub}>
                {draft.team_count} teams • 6 rounds
              </Text>
            </View>
          </View>
        </View>

        {playerInDraft && playerTeamName && (
          <View style={completedStyles.teamBox}>
            <Text style={completedStyles.teamBoxText}>
              🏌️ You were drafted to {playerTeamName}
            </Text>
          </View>
        )}

        <EnhancedButton
          title="View Draft Results"
          onPress={handleDraftPress}
          variant="outline"
          style={completedStyles.button}
        />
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

      {playerInDraft && playerTeamName && (
        <View style={[CommonStyles.infoRow, { marginBottom: Spacing.sm }]}>
          <Text style={[CommonStyles.cardDetail, { fontWeight: '600' }]}>
            🏆 You're on {playerTeamName}!
          </Text>
        </View>
      )}

      {!playerInDraft && draft.status !== 'completed' && (
        <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: Colors.textSecondary }]}>
          You're not participating in this draft
        </Text>
      )}

      {draft.status === 'in_progress' && (
        <View style={{ marginTop: Spacing.sm }}>
          <Text style={[CommonStyles.caption, { fontWeight: 'bold', color: Colors.primary }]}>
            🔥 Draft is live! Tap to view progress
          </Text>
        </View>
      )}
    </EnhancedCard>
  );
};

const completedStyles = StyleSheet.create({
  banner: {
    backgroundColor: '#2e7d32',
    borderRadius: 12,
    padding: Spacing.md,
  },
  bannerHeader: {
    marginBottom: Spacing.sm,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  bannerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  teamBox: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 8,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  teamBoxText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  button: {
    borderColor: 'rgba(255,255,255,0.7)',
  },
});

export default DraftCard;
