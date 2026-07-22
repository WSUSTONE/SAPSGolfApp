import React from 'react';
import { Box, Typography, Divider } from '@mui/material';
import PlayoffBracket from '../components/playoff/PlayoffBracket';
import BestBallMatchups from '../components/playoff/BestBallMatchups';

// Season playoffs. Admins get the seed editor + best-ball scheduler inline
// (identity-aware components); everyone else sees read-only views.
export const Playoffs: React.FC = () => (
  <Box sx={{ p: 3 }}>
    <Typography variant="h4" sx={{ mb: 2 }}>Playoffs</Typography>
    <PlayoffBracket />

    <Divider sx={{ my: 4 }} />

    <Typography variant="h5" sx={{ mb: 2 }}>Best Ball (non-playoff teams)</Typography>
    <BestBallMatchups />
  </Box>
);

export default Playoffs;
