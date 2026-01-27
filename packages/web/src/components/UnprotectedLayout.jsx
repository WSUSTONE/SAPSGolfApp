import React from 'react';
import { Box, Container } from '@mui/material';

/**
 * A minimal layout for pages that should be accessible without authentication
 * but still need some basic layout structure
 */
const UnprotectedLayout = ({ children, maxWidth = 'sm' }) => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        bgcolor: 'background.default',
      }}
    >
      <Container component="main" maxWidth={maxWidth} sx={{ mt: 8, mb: 4 }}>
        {children}
      </Container>
    </Box>
  );
};

export default UnprotectedLayout;
