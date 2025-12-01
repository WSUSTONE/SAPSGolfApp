import React from 'react';
import { Box, Typography } from '@mui/material';
import sapsLogo from '../assets/saps_512.png';

interface SAPSLogoProps {
  size?: 'small' | 'medium' | 'large';
  variant?: 'horizontal' | 'stacked';
}

const SAPSLogo: React.FC<SAPSLogoProps> = ({ 
  size = 'medium', 
  variant = 'stacked' 
}) => {
  const getSizes = () => {
    switch (size) {
      case 'small':
        return { logoSize: 40, subtitleSize: 'caption' };
      case 'large':
        return { logoSize: 80, subtitleSize: 'h6' };
      default:
        return { logoSize: 60, subtitleSize: 'subtitle1' };
    }
  };

  const { logoSize, subtitleSize } = getSizes();

  if (variant === 'horizontal') {
    return (
      <Box 
        display="flex" 
        alignItems="center" 
        gap={2}
        sx={{ 
          color: 'primary.main',
          textAlign: 'center'
        }}
      >
        <img 
          src={sapsLogo} 
          alt="SAPS Golf League" 
          style={{ 
            width: logoSize, 
            height: logoSize,
            objectFit: 'contain'
          }} 
        />
        <Typography 
          variant={subtitleSize as any} 
          component="span" 
          sx={{ 
            color: 'text.secondary',
            fontWeight: 500
          }}
        >
          Golf League
        </Typography>
      </Box>
    );
  }

  return (
    <Box 
      display="flex" 
      flexDirection="column" 
      alignItems="center" 
      gap={1}
      sx={{ 
        color: 'primary.main',
        textAlign: 'center'
      }}
    >
      <img 
        src={sapsLogo} 
        alt="SAPS Golf League" 
        style={{ 
          width: logoSize, 
          height: logoSize,
          objectFit: 'contain'
        }} 
      />
      <Typography 
        variant={subtitleSize as any} 
        component="div" 
        sx={{ 
          color: 'text.secondary',
          fontWeight: 500,
          lineHeight: 1
        }}
      >
        Golf League
      </Typography>
    </Box>
  );
};

export default SAPSLogo;
