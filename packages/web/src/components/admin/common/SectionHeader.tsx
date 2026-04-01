import React from 'react';
import {
  Box,
  Typography,
  Divider,
  SxProps,
  Theme,
} from '@mui/material';
import { getAdminThemeColors } from './adminThemeColors';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  sx?: SxProps<Theme>;
  showDivider?: boolean;
  groupWithContent?: boolean; // New prop to group with content below
  theme?: 'green' | 'purple' | 'orange'; // Theme selector
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actions,
  sx = {},
  showDivider = true,
  groupWithContent = false,
  theme = 'green',
}) => {
  const colors = getAdminThemeColors(theme);
  
  return (
    <Box sx={{ mb: groupWithContent ? 0 : 3, ...sx }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: subtitle ? 1 : 0.5,
          gap: 2,
          flexWrap: 'wrap',
          py: 2,
          px: 2,
          backgroundColor: colors.heroBackground, // Use theme hero background
          borderRadius: groupWithContent ? '8px 8px 0 0' : 1, // Flat bottom when grouped
          border: `1px solid ${colors.shadowColor}`, // Use theme shadow color
          borderBottom: groupWithContent ? 'none' : `1px solid ${colors.shadowColor}`, // No bottom border when grouped
        }}
      >
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Typography
            variant="h5"
            component="h2"
            sx={{
              fontWeight: 600,
              color: colors.buttonText, // Use theme button text (light green)
              fontSize: '1.25rem',
              lineHeight: 1.2,
            }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography
              variant="body2"
              color={colors.accentLight} // Use theme accent light
              sx={{
                mt: 0.5,
                lineHeight: 1.4,
              }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
        {actions && (
          <Box sx={{ flexShrink: 0 }}>
            {actions}
          </Box>
        )}
      </Box>
      {!groupWithContent && showDivider && ( // Only show divider when not grouped
        <Divider
          sx={{
            borderColor: colors.shadowColor, // Use theme shadow color
            mb: 2,
          }}
        />
      )}
    </Box>
  );
};

export default SectionHeader;
