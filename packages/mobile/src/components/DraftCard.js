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
      const draftService = serviceFactory.getDraftService();
      const result = await draftService.getActiveSeasonDraft();
      if (result.success && result.data?.draft) {
        setDraftInfo(result.data);
      }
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
              {playerInDraft && playerTeamName ? (
                <Text style={completedStyles.bannerSub} numberOfLines={2}>
                  You're on {playerTeamName}
                </Text>
              ) : (
                <Text style={completedStyles.bannerSub}>
                  {draft.team_count} teams • 6 rounds
                </Text>
              )}
            </View>
          </View>
          <EnhancedButton
            title="Results"
            onPress={handleDraftPress}
            variant="primary"
            style={completedStyles.button}
            textStyle={completedStyles.buttonText}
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

const completedStyles = StyleSheet.create({
  banner: {
    backgroundColor: '#2e7d32',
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
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  button: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 80,
  },
  buttonText: {
    color: '#2e7d32',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default DraftCard;
