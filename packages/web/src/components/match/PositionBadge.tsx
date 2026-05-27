import React from 'react';
import { Box } from '@mui/material';

interface PositionBadgeProps {
  position: number | null | undefined;
  size?: 'small' | 'medium';
}

/**
 * Position badge — circular chip showing a player's lineup position (1–6).
 * Same visual model as TeeBadge so the two read as a matched set.
 */
const PositionBadge: React.FC<PositionBadgeProps> = ({ position, size = 'small' }) => {
  if (position == null) return null;

  const dimensions = size === 'medium'
    ? { width: 28, height: 28, fontSize: '0.85rem' }
    : { width: 22, height: 22, fontSize: '0.75rem' };

  return (
    <Box
      component="span"
      sx={(theme) => ({
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: dimensions.width,
        height: dimensions.height,
        borderRadius: '50%',
        backgroundColor: theme.palette.mode === 'dark' ? '#3b82f6' : '#1e3a8a',
        color: '#ffffff',
        fontSize: dimensions.fontSize,
        fontWeight: 700,
        boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
        flexShrink: 0,
      })}
      title={`Position ${position}`}
    >
      {position}
    </Box>
  );
};

export { PositionBadge };
export default PositionBadge;
