import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Button } from '@mui/material';
import MainHero from '../components/common/MainHero';
import TournamentDraftPanel from '../components/tournament/TournamentDraftPanel';

// Player-facing tournament (Calcutta) draft. Mirrors the league draft's
// /draft/:draftId route: captains pick live, everyone else observes. The panel
// is identity-aware, so admin controls stay hidden for non-admins here.
export const TournamentDraftView: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();

  if (!tournamentId) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Tournament not found</Typography>
        <Button onClick={() => navigate('/')} sx={{ mt: 2 }}>Back to Dashboard</Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Tournament Draft"
        subtitle="Calcutta draft — captains pick live, everyone else observes"
        showBackButton
        backHref="/tournaments"
        backButtonText="Back to Tournaments"
      />
      <TournamentDraftPanel tournamentId={tournamentId} />
    </Box>
  );
};

export default TournamentDraftView;
