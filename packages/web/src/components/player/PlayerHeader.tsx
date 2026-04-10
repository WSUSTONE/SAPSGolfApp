import React from 'react';
import { 
  Typography, 
  Box, 
  Avatar, 
  Button,
  Chip
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import CustomGrid from '../CustomGrid';
import { Player } from '@saps-golf/core';

type PlayerWithJoinYear = Omit<Player, 'years_active' | 'year_joined'> & {
  year_joined?: number | null;
  years_active?: number | null;
  skipped_years?: number[] | null;
};

interface PlayerHeaderProps {
  playerData: PlayerWithJoinYear;
  isCurrentUser: boolean;
  isLoading: boolean;
  onEditProfile?: () => void;
}

/**
 * PlayerHeader component displays the player's avatar, name, and basic info
 */
const PlayerHeader: React.FC<PlayerHeaderProps> = ({ 
  playerData, 
  isCurrentUser, 
  isLoading,
  onEditProfile 
}) => {
  const joinYear =
    playerData.year_joined
    ?? (playerData.years_active != null
      ? new Date().getFullYear() - Number(playerData.years_active)
      : null);
  const yearsInLeague = joinYear != null
    ? (() => {
        const currentYear = new Date().getFullYear();
        const rawYears = Math.max(0, currentYear - Number(joinYear) + 1);
        const skippedYears = Array.isArray(playerData.skipped_years)
          ? playerData.skipped_years.filter((year) => Number.isFinite(Number(year)) && Number(year) >= Number(joinYear) && Number(year) <= currentYear)
          : [];

        return Math.max(0, rawYears - skippedYears.length);
      })()
    : null;

  // Calculate season stats for display
  const seasonStats = {
    wins: 12,
    losses: 5,
    ties: 2,
    points: 45
  };

  if (isLoading) {
    return (
      <CustomGrid container justifyContent="center">
        <Typography>Loading player data...</Typography>
      </CustomGrid>
    );
  }

  return (
    <CustomGrid container spacing={3}>
      <CustomGrid item xs={12} md={2} sx={{ display: 'flex', justifyContent: 'center' }}>
        <Avatar 
          sx={{ 
            width: 100, 
            height: 100,
            bgcolor: 'primary.main'
          }}
        >
          <PersonIcon sx={{ fontSize: 60 }} />
        </Avatar>
      </CustomGrid>
      
      <CustomGrid item xs={12} md={5}>
        <Typography variant="h5">{playerData.name}</Typography>
        <Typography variant="body2" color="text.secondary">
          Index: {playerData.index}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Year Joined: {joinYear ?? 'N/A'}
        </Typography>
        {isCurrentUser && onEditProfile && (
          <Button variant="outlined" size="small" sx={{ mt: 1 }} onClick={onEditProfile}>
            Edit Profile
          </Button>
        )}
      </CustomGrid>
      
      <CustomGrid item xs={12} md={5}>
        <Box>
          <Typography variant="h6">Season Record</Typography>
          <Box display="flex" gap={2} mt={1}>
            <Box>
              <Typography variant="body2" color="text.secondary">Wins</Typography>
              <Typography variant="h6">{seasonStats.wins}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">Losses</Typography>
              <Typography variant="h6">{seasonStats.losses}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">Ties</Typography>
              <Typography variant="h6">{seasonStats.ties}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">Points</Typography>
              <Typography variant="h6">{seasonStats.points}</Typography>
            </Box>
          </Box>
          
          {yearsInLeague != null && (
            <Box mt={2}>
              <Typography variant="body2" color="text.secondary">
                Years in SAPS
              </Typography>
              <Chip 
                label={`${yearsInLeague} year${yearsInLeague === 1 ? '' : 's'}`} 
                size="small" 
                color="primary" 
                sx={{ mt: 0.5 }}
              />
            </Box>
          )}
        </Box>
      </CustomGrid>
    </CustomGrid>
  );
};

export default PlayerHeader;
