import React, { useState, useEffect } from 'react';
import { supabase } from '../config/supabase';
import DraftCardView from './DraftCardView';

// Tournament (Calcutta) draft adapter: self-loads the active tournament draft
// the player is in and renders the shared DraftCardView, mirroring the league
// DraftCard. Navigation opens the live tournament draft board.
const TournamentDraftCard = ({ navigation }) => {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.rpc('get_player_active_tournament_draft');
        if (active && data?.exists) setInfo(data);
      } catch (error) {
        console.error('Error loading tournament draft:', error);
      }
    })();
    return () => { active = false; };
  }, []);

  if (!info?.exists) return null;

  const status = info.status === 'active'
    ? 'in_progress'
    : info.status === 'complete'
      ? 'completed'
      : 'setup';

  const data = {
    kind: 'tournament',
    id: info.draft_id,
    name: info.tournament_name,
    status,
    detailLine: `${info.team_count} teams of 4 • buckets A/B/C`,
    playerInDraft: !!info.player_in_draft,
    isPlayersTurn: !!info.is_players_turn,
    participationText: info.is_players_turn
      ? "You're on the clock!"
      : info.player_in_draft
        ? "You're in this draft"
        : "You're signed up for this tournament",
    completedParticipationText: info.player_in_draft ? 'You were in this draft' : null,
  };

  const handlePress = () => {
    navigation.navigate('TournamentDraft', {
      tournamentId: info.tournament_id,
      tournamentName: info.tournament_name,
    });
  };

  return <DraftCardView data={data} onPress={handlePress} hideWhenCompleted />;
};

export default TournamentDraftCard;
