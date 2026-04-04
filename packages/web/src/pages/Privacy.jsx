import React from 'react';
import { Box, Paper } from '@mui/material';
import policyMarkdown from '../../../mobile/docs/privacy-policy.md?raw';
import MainHero from '../components/common/MainHero';

export default function Privacy() {
  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 }, width: '100%' }}>
      <MainHero
        title="Privacy Policy"
      />
      <Paper elevation={2} sx={{ p: 3, width: '100%' }}>
        <Box
          component="pre"
          sx={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '1rem', lineHeight: 1.6, color: 'text.primary', m: 0 }}
        >
          {policyMarkdown}
        </Box>
      </Paper>
    </Box>
  );
}
