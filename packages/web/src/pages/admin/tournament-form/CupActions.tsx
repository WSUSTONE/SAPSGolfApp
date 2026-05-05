import React from 'react';
import { Box, Button, Stack } from '@mui/material';
import { TournamentFormatCategory, Tournament } from '@saps-golf/core';

interface CupActionsProps {
  tournamentId: string;
  formatCategory: TournamentFormatCategory;
  scoringType: Tournament['scoring_type'] | undefined;
  loading: boolean;
  onManageRounds: () => void;
  onImportSeasonTeams: () => void;
  onGenerateCupMatches: () => void;
  onRecordCupPoints: () => void;
}

const CupActions: React.FC<CupActionsProps> = ({
  tournamentId,
  formatCategory,
  scoringType,
  loading,
  onManageRounds,
  onImportSeasonTeams,
  onGenerateCupMatches,
  onRecordCupPoints,
}) => {
  if (!tournamentId) return null;

  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2 }}>
      <Stack direction="row" spacing={1}>
        {formatCategory !== 'team' && (
          <Button variant="outlined" disabled={loading} onClick={onManageRounds}>
            Manage Rounds
          </Button>
        )}
        {scoringType === 'scramble_6' && (
          <Button variant="outlined" disabled={loading} onClick={onImportSeasonTeams}>
            Import Season Teams
          </Button>
        )}
        {formatCategory === 'team' && (
          <>
            <Button variant="outlined" disabled={loading} onClick={onGenerateCupMatches}>
              Generate Cup Matches
            </Button>
            <Button variant="outlined" disabled={loading} onClick={onRecordCupPoints}>
              Record Points
            </Button>
          </>
        )}
      </Stack>
    </Box>
  );
};

export default CupActions;
