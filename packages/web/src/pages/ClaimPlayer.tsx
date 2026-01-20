import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Container,
  Alert,
  CircularProgress,
} from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import SAPSLogo from '../components/SAPSLogo';
import { useAuth } from '../contexts/AuthContext';

interface LocationState {
  email?: string;
  password?: string;
  playerId?: string;
  playerName?: string;
}

const ClaimPlayer = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { signUp } = useAuth();
  
  const locationState = (location.state as LocationState) || {};
  const { email: stateEmail, password: statePassword, playerId, playerName } = locationState;
  
  const [email] = useState(stateEmail || '');
  const [password, setPassword] = useState(statePassword || '');
  const [confirmPassword, setConfirmPassword] = useState(statePassword || '');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [playerInfo] = useState<{ id: string; name: string; email: string } | null>(
    playerId && playerName ? { id: playerId, name: playerName, email: stateEmail || '' } : null
  );

  // If we don't have player info from state, redirect back
  useEffect(() => {
    if (!playerId || !playerName) {
      navigate('/register');
    }
  }, [playerId, playerName, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!password || !confirmPassword) {
      setError('Please enter and confirm your password');
      return;
    }
    
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    if (!playerInfo) {
      setError('Player information is missing. Please try again.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');

      // Use signUp which will detect the existing player and link to it
      const { error: signUpError } = await signUp(email, password, {
        name: playerInfo.name,
      });

      if (signUpError) {
        throw signUpError;
      }

      // Success - redirect to login with message
      navigate('/login', {
        state: {
          message: `Successfully claimed profile for "${playerInfo.name}". Your account is pending admin approval.`,
          type: 'success'
        }
      });
    } catch (err: any) {
      console.error('Error claiming player:', err);
      setError(err.message || 'Failed to claim player profile. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!playerInfo) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container component="main" maxWidth="xs">
      <Box
        sx={{
          marginTop: 8,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <Paper elevation={3} sx={{ p: 4, width: '100%' }}>
          <Box sx={{ mb: 3, display: 'flex', justifyContent: 'center' }}>
            <SAPSLogo size="medium" />
          </Box>
          <Typography component="h2" variant="h6" align="center" sx={{ mb: 2 }}>
            Claim Your Player Profile
          </Typography>
          
          <Alert severity="info" sx={{ mb: 3 }}>
            <Typography variant="body2">
              We found an existing player profile for <strong>{playerInfo.name}</strong>.
              Create a password to claim this account.
            </Typography>
          </Alert>
          
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <TextField
              margin="normal"
              required
              fullWidth
              id="email"
              label="Email Address"
              name="email"
              autoComplete="email"
              value={email}
              disabled
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="password"
              label="Password"
              type="password"
              id="password"
              autoComplete="new-password"
              autoFocus={!statePassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="confirmPassword"
              label="Confirm Password"
              type="password"
              id="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isSubmitting}
            />
            <Button
              type="submit"
              fullWidth
              variant="contained"
              sx={{ mt: 3, mb: 2 }}
              disabled={isSubmitting}
            >
              {isSubmitting ? <CircularProgress size={24} /> : 'Claim This Profile'}
            </Button>
            <Button
              fullWidth
              variant="text"
              onClick={() => navigate('/register', { state: { email } })}
              disabled={isSubmitting}
            >
              Create New Profile Instead
            </Button>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
};

export default ClaimPlayer;
