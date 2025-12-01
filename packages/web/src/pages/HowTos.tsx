import React from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  Button,
  Stack,
  Chip,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { MenuBook as MenuBookIcon } from '@mui/icons-material';

const resources = [
  {
    title: 'Player Quick Start Guide',
    description:
      'Step-by-step instructions for players on checking schedules, entering scores, and confirming matches.',
    to: '/how-tos/player-quick-start',
    chips: ['Players', 'Scorecard', 'Handicaps'],
  },
];

const HowTos: React.FC = () => {
  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 960, mx: 'auto' }}>
      <Stack spacing={1} sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1">
          How-To Library
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Helpful guides and walkthroughs for players, captains, and administrators using the SAPS Golf app.
        </Typography>
      </Stack>

      <Grid container spacing={3}>
        {resources.map((resource) => (
          <Grid item xs={12} key={resource.title}>
            <Paper elevation={2} sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack spacing={2}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <MenuBookIcon color="primary" />
                  <Typography variant="h6" component="h2">
                    {resource.title}
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {resource.description}
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap">
                  {resource.chips.map((chip) => (
                    <Chip key={chip} label={chip} size="small" color="primary" variant="outlined" />
                  ))}
                </Stack>
                <Box>
                  <Button component={RouterLink} to={resource.to} variant="contained">
                    View Guide
                  </Button>
                </Box>
              </Stack>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export default HowTos;
