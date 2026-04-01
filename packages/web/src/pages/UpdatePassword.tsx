import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Container,
  Link,
  Alert,
  CircularProgress,
  LinearProgress,
  InputAdornment,
  IconButton
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import SAPSLogo from '../components/SAPSLogo';
import { validatePassword, validatePasswordMatch } from '@saps-golf/core';

const UpdatePassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [hasValidSession, setHasValidSession] = useState(false);
  const navigate = useNavigate();
  const { updatePassword } = useAuth();
  const supabase = useSupabase();

  const passwordValidation = useMemo(() => validatePassword(password), [password]);
  const strengthColors: Record<string, string> = { weak: '#f44336', fair: '#ff9800', good: '#2196f3', strong: '#4caf50' };

  useEffect(() => {
    // Supabase v2 auto-processes recovery tokens via onAuthStateChange and clears the hash.
    // We check if the user has a valid session (established from the recovery token).
    const verifySession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const hash = window.location.hash || '';
      const hasTokenInUrl = hash.includes('access_token') || hash.includes('type=recovery');
      
      // Valid if: we have a session (token was auto-processed) OR token is still in URL
      if (session || hasTokenInUrl) {
        setHasValidSession(true);
      }
      // If neither, user will see "Verifying..." indefinitely - that's fine, rare case
    };
    
    verifySession();
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!password) {
      setError('Please enter a new password');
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
    
    try {
      setError('');
      setLoading(true);
      
      const { error } = await updatePassword(password);
      
      if (error) {
        throw error;
      }
      
      setSuccess(true);
      
      // Redirect to login after 3 seconds
      setTimeout(() => {
        navigate('/login');
      }, 3000);
      
    } catch (error: any) {
      setError(error.message || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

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
          <Typography component="h2" variant="h6" align="center" sx={{ mb: 3 }}>
            Update Password
          </Typography>
          
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          
          {success ? (
            <Box>
              <Alert severity="success" sx={{ mb: 2 }}>
                Password updated successfully! Redirecting to login...
              </Alert>
              <Button
                component={RouterLink}
                to="/login"
                fullWidth
                variant="contained"
                sx={{ mt: 2 }}
              >
                Go to Login
              </Button>
            </Box>
          ) : !hasValidSession && !error ? (
            <Box sx={{ textAlign: 'center', py: 2 }}>
              <CircularProgress size={32} sx={{ mb: 2 }} />
              <Typography variant="body2" color="text.secondary">
                Verifying reset link...
              </Typography>
            </Box>
          ) : hasValidSession ? (
            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Enter your new password below.
              </Typography>
              <TextField
                margin="normal"
                required
                fullWidth
                name="password"
                label="New Password"
                type={showPassword ? 'text' : 'password'}
                id="password"
                autoComplete="new-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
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
                label="Confirm New Password"
                type={showConfirmPassword ? 'text' : 'password'}
                id="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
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
                disabled={loading}
              >
                {loading ? <CircularProgress size={24} /> : 'Update Password'}
              </Button>
              <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                <Link component={RouterLink} to="/login" variant="body2">
                  Back to Login
                </Link>
              </Box>
            </Box>
          ) : null}
        </Paper>
      </Box>
    </Container>
  );
};

export default UpdatePassword;
