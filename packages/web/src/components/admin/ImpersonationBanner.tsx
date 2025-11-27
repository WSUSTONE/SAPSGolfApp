import React from 'react';
import { Box, Typography, Button, Chip } from '@mui/material';
import { PersonOff as StopIcon, Person as PersonIcon } from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';

/**
 * Banner that displays when an admin is impersonating another player.
 * Shows the impersonated player's name and provides a button to stop impersonating.
 */
export const ImpersonationBanner: React.FC = () => {
  const { isImpersonating, impersonatedPlayer, originalPlayer, stopImpersonating } = useAuth();

  if (!isImpersonating || !impersonatedPlayer) {
    return null;
  }

  return (
    <Box
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        bgcolor: 'warning.main',
        color: 'warning.contrastText',
        py: 1,
        px: 2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        boxShadow: 3,
      }}
    >
      <PersonIcon />
      <Typography variant="body2" fontWeight="bold">
        Viewing as: {impersonatedPlayer.name}
      </Typography>
      {originalPlayer && (
        <Chip
          label={`(You: ${originalPlayer.name})`}
          size="small"
          sx={{ 
            bgcolor: 'rgba(255,255,255,0.2)', 
            color: 'inherit',
            fontSize: '0.75rem',
          }}
        />
      )}
      <Button
        variant="contained"
        size="small"
        startIcon={<StopIcon />}
        onClick={stopImpersonating}
        sx={{
          bgcolor: 'warning.dark',
          '&:hover': { bgcolor: 'warning.dark', opacity: 0.9 },
          ml: 2,
        }}
      >
        Stop Impersonating
      </Button>
    </Box>
  );
};

export default ImpersonationBanner;
