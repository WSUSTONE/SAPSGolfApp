import React from 'react';
import { Avatar } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';

interface PlayerAvatarProps {
  /** Player's full name — used for initials fallback and alt text. */
  name: string | null | undefined;
  /** Profile photo URL. When present and it loads, the image is shown; otherwise initials. */
  photoUrl?: string | null;
  /** Diameter in pixels (width = height). Defaults to 32. */
  size?: number;
  /** Extra styles merged onto the Avatar. */
  sx?: SxProps<Theme>;
}

const getPlayerInitials = (name: string | null | undefined) => {
  if (!name) return '?';
  return name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

/**
 * Consistent player avatar. Shows the player's profile photo when available and
 * falls back to their initials on a colored circle otherwise (including when the
 * image fails to load). Use this everywhere a player avatar appears.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  name,
  photoUrl,
  size = 32,
  sx,
}) => {
  return (
    <Avatar
      src={photoUrl || undefined}
      alt={name || undefined}
      sx={{
        bgcolor: 'primary.main',
        width: size,
        height: size,
        fontSize: size * 0.4,
        ...sx,
      }}
    >
      {getPlayerInitials(name)}
    </Avatar>
  );
};

export default PlayerAvatar;
