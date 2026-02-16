import React, { useState, useEffect } from 'react';
import { View, Text, Alert } from 'react-native';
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
      navigation.navigate('DraftStatus', { 
        draftId: draftInfo.draft.id 
      });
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

  // Compact layout for completed drafts
  if (draft.status === 'completed') {
    if (hideWhenCompleted) {
      return null;
    }

    return (
      <View style={[CommonStyles.card, { padding: Spacing.md, marginBottom: Spacing.md }]}>
        <View style={[CommonStyles.row, CommonStyles.spaceBetween, { alignItems: 'center' }]}>
          <View style={[CommonStyles.row, { alignItems: 'center', flex: 1 }]}>
            <Text style={{ fontSize: 16, marginRight: Spacing.xs }}>🏆</Text>
            <View style={{ flex: 1 }}>
              <Text style={[CommonStyles.cardTitle, { fontSize: 14, marginBottom: 2 }]}>
                {draft.season_name} Draft Complete
              </Text>
              {playerInDraft && playerTeamName && (
                <Text style={[CommonStyles.caption, { color: Colors.textSecondary }]}>
                  You're on {playerTeamName}
                </Text>
              )}
            </View>
          </View>
          <EnhancedButton
            title="View Results"
            onPress={handleDraftPress}
            variant="outline"
            size="small"
            style={{ minWidth: 80 }}
          />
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

export default DraftCard;
