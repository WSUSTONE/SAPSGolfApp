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
import { PlayerData } from './types';

interface PlayerHeaderProps {
  playerData: PlayerData;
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
        <Typography variant="body1" color="text.secondary">
          Current Index: {playerData.index}
        </Typography>
        {playerData.team_name && (
          <Typography variant="body1" color="text.secondary">
            Team: {playerData.team_name}
          </Typography>
        )}
        {playerData.rank && (
          <Typography variant="body1" color="text.secondary">
            Rank: {playerData.rank}
          </Typography>
        )}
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
          
          {playerData.years_active && (
            <Box mt={2}>
              <Typography variant="body2" color="text.secondary">
                Years Active in SAPS
              </Typography>
              <Chip 
                label={`${playerData.years_active} years`} 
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
