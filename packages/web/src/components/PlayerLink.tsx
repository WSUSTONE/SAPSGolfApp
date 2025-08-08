import React from 'react';
import { Link, Typography, TypographyProps } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { styled } from '@mui/material/styles';

interface PlayerLinkProps {
  playerId: string;
  playerName: string;
  variant?: TypographyProps['variant'];
  color?: TypographyProps['color'];
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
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
}) => {
  const navigate = useNavigate();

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

  if (disabled) {
    return (
      <Typography 
        variant={variant} 
        color="textSecondary"
        className={className}
      >
        {playerName}
      </Typography>
    );
  }

  return (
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
  );
};

export default PlayerLink;
