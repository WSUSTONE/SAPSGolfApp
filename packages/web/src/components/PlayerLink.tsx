import React from 'react';
import { Box, Link, Typography, TypographyProps } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { styled } from '@mui/material/styles';
import { RookieChip } from './RookieChip';
import { useAuth } from '../contexts/AuthContext';

interface PlayerLinkProps {
  playerId: string;
  playerName: string;
  variant?: TypographyProps['variant'];
  color?: TypographyProps['color'];
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  isRookie?: boolean;
  /** Render as plain text when playerId matches the signed-in player. Default true. */
  suppressSelfLink?: boolean;
}

const StyledPlayerLink = styled(Link)(({ theme }) => ({
  textDecoration: 'none',
  cursor: 'pointer',
  '&:hover': {
    textDecoration: 'underline',
    color: theme.palette.primary.main,
  },
  '&.disabled': {
    cursor: 'default',
    color: theme.palette.text.secondary,
    '&:hover': {
      textDecoration: 'none',
      color: theme.palette.text.secondary,
    },
  },
}));

/**
 * Universal PlayerLink component for consistent player name navigation
 * Use this component anywhere you want to display a clickable player name
 * that navigates to the player's profile page
 */
export const PlayerLink: React.FC<PlayerLinkProps> = ({
  playerId,
  playerName,
  variant = 'body2',
  color = 'primary',
  className,
  onClick,
  disabled = false,
  isRookie = false,
  suppressSelfLink = true,
}) => {
  const navigate = useNavigate();
  const { player } = useAuth();
  const isSelf = suppressSelfLink && player?.id === playerId;

  const handleClick = (event: React.MouseEvent) => {
    if (disabled) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    
    // Call custom onClick if provided
    if (onClick) {
      onClick();
    }
    
    // Navigate to player profile
    navigate(`/players/${playerId}`);
  };

  if (disabled || isSelf) {
    return (
      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
        <Typography
          variant={variant}
          color={disabled ? 'textSecondary' : color}
          className={className}
        >
          {playerName}
        </Typography>
        {isRookie && <RookieChip />}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <StyledPlayerLink
        onClick={handleClick}
        className={className}
        sx={{
          border: 'none',
          background: 'none',
          padding: 0,
          font: 'inherit',
          display: 'inline-block',
        }}
      >
        <Typography variant={variant} color={color}>
          {playerName}
        </Typography>
      </StyledPlayerLink>
      {isRookie && <RookieChip />}
    </Box>
  );
};

export default PlayerLink;
