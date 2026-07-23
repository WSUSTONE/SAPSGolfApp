import React from 'react';
import { Box, Typography, Divider } from '@mui/material';
import MainHero from '../components/common/MainHero';
import PlayoffBracket from '../components/playoff/PlayoffBracket';
import BestBallMatchups from '../components/playoff/BestBallMatchups';
import BestBallResults from '../components/playoff/BestBallResults';
import BestBallLeaderboardPanel from '../components/playoff/BestBallLeaderboardPanel';

// Season playoffs. Admins get the seed editor + best-ball scheduler inline
// (identity-aware components); everyone else sees read-only views.
export const Playoffs: React.FC = () => (
  <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
    <MainHero
      title="Playoffs"
      subtitle="Championship bracket and best-ball matchups for non-playoff teams"
    />
    <PlayoffBracket />

    <Divider sx={{ my: 4 }} />

    <Typography variant="h5" sx={{ mb: 2 }}>Best Ball (non-playoff teams)</Typography>
    <BestBallMatchups />

    <Divider sx={{ my: 4 }} />

    <Typography variant="h5" sx={{ mb: 2 }}>Best Ball — Results</Typography>
    <BestBallResults />

    <Divider sx={{ my: 4 }} />

    <Typography variant="h5" sx={{ mb: 2 }}>Best Ball — Money Leaderboard (2 weeks)</Typography>
    <BestBallLeaderboardPanel />
  </Box>
);

export default Playoffs;
