import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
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
    <Box sx={{ p: 3 }}>
      <Button startIcon={<BackIcon />} onClick={() => navigate('/')} sx={{ mb: 2 }}>
        Back to Dashboard
      </Button>
      <Typography variant="h4" sx={{ mb: 2 }}>Tournament Draft</Typography>
      <TournamentDraftPanel tournamentId={tournamentId} />
    </Box>
  );
};

export default TournamentDraftView;
