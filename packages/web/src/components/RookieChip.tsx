import React from 'react';
import { Box } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

interface RookieChipProps {
  size?: 'small' | 'medium';
}

/**
 * Consistent first-year / rookie indicator chip.
 * Use this everywhere a player name appears to signal they are in their first season.
 */
export const RookieChip: React.FC<RookieChipProps> = ({ size = 'small' }) => {
  const dim = size === 'small' ? 20 : 26;
  const iconSize = size === 'small' ? 12 : 16;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: dim,
        height: dim,
        borderRadius: '50%',
        border: '1px solid',
        borderColor: 'error.main',
        color: 'error.main',
        flexShrink: 0,
      }}
    >
      <AutoAwesomeIcon sx={{ fontSize: iconSize }} />
    </Box>
  );
};

export default RookieChip;
