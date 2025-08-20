import React from 'react';
import { Box, Typography } from '@mui/material';
import policyMarkdown from '../../../mobile/docs/privacy-policy.md?raw';

export default function Privacy() {
  return (
    <Box sx={{ maxWidth: 800, mx: 'auto', my: 4, px: 2 }}>
      <Typography variant="h4" gutterBottom>
        Privacy Policy
      </Typography>
      <Box
        component="pre"
        sx={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '1rem', lineHeight: 1.6 }}
      >
        {policyMarkdown}
      </Box>
    </Box>
  );
}
