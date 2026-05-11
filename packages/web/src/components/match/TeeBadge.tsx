import React from 'react';
import { Box } from '@mui/material';

interface TeeBadgeProps {
  teeName: string | null | undefined;
  size?: 'small' | 'medium';
}

/**
 * Tee badge component - shows abbreviated tee name with color derived from name
 * B = Blue, LB = Light Blue, G = Grey, W = White, R = Red, etc.
 */
const TeeBadge: React.FC<TeeBadgeProps> = ({ teeName, size = 'small' }) => {
  if (!teeName) return null;

  // Get abbreviated code
  const getCode = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return 'LB';
    if (lower.includes('burgundy')) return 'Bu';
    if (lower.includes('blue')) return 'B';
    if (lower.includes('grey') || lower.includes('gray')) return 'G';
    if (lower.includes('white')) return 'W';
    if (lower.includes('red')) return 'R';
    if (lower.includes('gold')) return 'Gd';
    if (lower.includes('black')) return 'Bk';
    if (lower.includes('green')) return 'Gr';
    return name.substring(0, 2).toUpperCase();
  };

  // Get color from tee name
  const getColor = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return '#60a5fa'; // Light blue
    if (lower.includes('burgundy')) return '#7f1d1d'; // Burgundy (dark red)
    if (lower.includes('blue')) return '#1e40af'; // Dark blue
    if (lower.includes('grey') || lower.includes('gray')) return '#6b7280'; // Grey
    if (lower.includes('white')) return '#e5e7eb'; // White-ish
    if (lower.includes('red')) return '#dc2626'; // Red
    if (lower.includes('gold')) return '#d97706'; // Gold
    if (lower.includes('black')) return '#111827'; // Black
    if (lower.includes('green')) return '#166534'; // Green
    return '#4b5563'; // Default gray
  };

  const code = getCode(teeName);
  const color = getColor(teeName);
  const isLightBg = color.toLowerCase().includes('e5e7eb') || color.toLowerCase().includes('f3f4f6') || color.toLowerCase().includes('white');

  const dimensions = size === 'medium' ? { width: 28, height: 28, fontSize: '0.75rem' } : { width: 22, height: 22, fontSize: '0.65rem' };

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: dimensions.width,
        height: dimensions.height,
        borderRadius: '4px',
        backgroundColor: color,
        color: isLightBg ? '#374151' : '#ffffff',
        fontSize: dimensions.fontSize,
        fontWeight: 700,
        border: `2px solid ${color}`,
        boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
        flexShrink: 0,
      }}
      title={`Tee: ${teeName}`}
    >
      {code}
    </Box>
  );
};

export { TeeBadge };
export default TeeBadge;
