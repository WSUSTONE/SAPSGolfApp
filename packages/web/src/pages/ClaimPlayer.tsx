import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Container,
  Alert,
  CircularProgress,
  LinearProgress,
  InputAdornment,
  IconButton
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import SAPSLogo from '../components/SAPSLogo';
import { useAuth } from '../contexts/AuthContext';
import { validatePassword, validatePasswordMatch } from '@saps-golf/shared';

interface LocationState {
  email?: string;
  playerId?: string;
  playerName?: string;
}

const ClaimPlayer = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { signUp } = useAuth();
  
  const locationState = (location.state as LocationState) || {};
  const { email: stateEmail, playerId, playerName } = locationState;
  
  const [email] = useState(stateEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordValidation = useMemo(() => validatePassword(password), [password]);
  const strengthColors: Record<string, string> = { weak: '#f44336', fair: '#ff9800', good: '#2196f3', strong: '#4caf50' };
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
    
    if (!passwordValidation.isValid) {
      setError(passwordValidation.errors[0]);
      return;
    }

    const matchError = validatePasswordMatch(password, confirmPassword);
    if (matchError) {
      setError(matchError);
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
              type={showPassword ? 'text' : 'password'}
              id="password"
              autoComplete="new-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small" tabIndex={-1}>
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            {password && (
              <Box sx={{ mt: 0.5 }}>
                <LinearProgress
                  variant="determinate"
                  value={(passwordValidation.score / 4) * 100}
                  sx={{ height: 6, borderRadius: 3, bgcolor: 'grey.200',
                    '& .MuiLinearProgress-bar': { bgcolor: strengthColors[passwordValidation.strength] }
                  }}
                />
                <Typography variant="caption" sx={{ color: strengthColors[passwordValidation.strength] }}>
                  Password strength: {passwordValidation.strength}
                </Typography>
              </Box>
            )}
            <TextField
              margin="normal"
              required
              fullWidth
              name="confirmPassword"
              label="Confirm Password"
              type={showConfirmPassword ? 'text' : 'password'}
              id="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isSubmitting}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowConfirmPassword(!showConfirmPassword)} edge="end" size="small" tabIndex={-1}>
                      {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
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
