import React, { useState, useMemo } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Container,
  Link,
  Alert,
  LinearProgress,
  InputAdornment,
  IconButton
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { Link as RouterLink, useNavigate, useLocation } from 'react-router-dom';
import SAPSLogo from '../components/SAPSLogo';
import { useSupabase } from '../contexts/SupabaseContext';
import { EmailAuthStatus, validatePassword, validatePasswordMatch, validateEmail } from '@saps-golf/shared';

const Register = () => {
  const location = useLocation();
  const locationState = location.state as { email?: string } || {};
  const [email, setEmail] = useState(locationState.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const navigate = useNavigate();
  const supabase = useSupabase();

  const passwordValidation = useMemo(() => validatePassword(password), [password]);
  const strengthColors: Record<string, string> = { weak: '#f44336', fair: '#ff9800', good: '#2196f3', strong: '#4caf50' };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password || !confirmPassword) {
      setError('Please fill in all fields');
      return;
    }

    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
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

    const normalizedEmail = email.trim().toLowerCase();

    try {
      setIsChecking(true);
      setError('');

      // Check if email already has an auth account
      const { data: emailStatus, error: rpcError } = await supabase.rpc('check_email_auth_status' as any, {
        p_email: normalizedEmail
      }) as { data: EmailAuthStatus | null; error: any };

      if (rpcError) {
        console.error('Failed to check email status:', rpcError);
        setError('Unable to verify email at the moment. Please try again later.');
        return;
      }

      if (emailStatus?.status === 'auth_exists') {
        // Email already has an auth account
        setError('An account with this email already exists. Please sign in instead.');
        return;
      }

      // Create auth account only - player profile will be created after email confirmation
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/player-setup`,
        }
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data?.user) {
        // Show success message and redirect to login
        navigate('/login', {
          state: {
            message: 'Registration successful! Please check your email to confirm your account, then you can complete your player profile.',
            type: 'success',
            email: normalizedEmail
          }
        });
      }
    } catch (err: any) {
      console.error('Error during registration:', err);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsChecking(false);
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
            Create Account
          </Typography>
          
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
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
              After registration, you'll be asked to complete your player profile.
            </Typography>
            <Button
              type="submit"
              fullWidth
              variant="contained"
              sx={{ mt: 3, mb: 2 }}
              disabled={isChecking}
            >
              {isChecking ? 'Creating account...' : 'Create Account'}
            </Button>
            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <Link component={RouterLink} to="/login" variant="body2">
                Already have an account? Sign in
              </Link>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
};

export default Register;
