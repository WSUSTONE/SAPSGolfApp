import React, { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DraftCardView from './DraftCardView';

// League (regular season) draft adapter: self-loads the active season draft,
// normalizes it to the shared DraftCardView shape, and owns navigation + the
// completed-draft dismiss behavior.
const DraftCard = ({ navigation, hideWhenCompleted = false }) => {
  const [draftInfo, setDraftInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => { loadDraftInfo(); }, []);

  const loadDraftInfo = async () => {
    try {
      const { serviceFactory } = await import('../config/supabase');
      const draftService = serviceFactory.getDraftService();
      const result = await draftService.getActiveSeasonDraft();
      if (result.success && result.data?.draft) {
        setDraftInfo(result.data);
        if (result.data.draft.status === 'completed') {
          const raw = await AsyncStorage.getItem('dismissedDrafts');
          const list = raw ? JSON.parse(raw) : [];
          if (list.includes(result.data.draft.id)) setDismissed(true);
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

  const handlePress = () => {
    if (!draftInfo?.draft) {
      Alert.alert('Draft', 'No active draft found for this season');
      return;
    }
    if (draftInfo.draft.status === 'completed') {
      navigation.navigate('DraftResults', { draftId: draftInfo.draft.id });
    } else {
      navigation.navigate('DraftStatus', { draftId: draftInfo.draft.id });
    }
  };

  if (loading || !draftInfo?.draft) return null;

  const { draft, playerInDraft, playerTeamName, playerPositionBucket, isPlayersTurn } = draftInfo;

  const data = {
    kind: 'league',
    id: draft.id,
    name: draft.season_name,
    draftDate: draft.draft_date,
    status: draft.status, // already setup/scheduled/in_progress/completed
    detailLine: `${draft.team_count} Teams • Round ${draft.current_round} of 6`,
    playerInDraft,
    isPlayersTurn,
    participationText: playerPositionBucket === 1
      ? "You're drafting!"
      : playerPositionBucket
        ? `You're in position ${playerPositionBucket}, waiting your turn to get picked.`
        : "You're participating in this draft",
    completedParticipationText: playerTeamName
      ? `You're on ${playerTeamName}`
      : playerPositionBucket
        ? `Position ${playerPositionBucket}`
        : 'You participated in this draft',
  };

  return (
    <DraftCardView
      data={data}
      onPress={handlePress}
      onDismiss={handleDismiss}
      hideWhenCompleted={hideWhenCompleted}
      dismissed={dismissed}
    />
  );
};

export default DraftCard;
