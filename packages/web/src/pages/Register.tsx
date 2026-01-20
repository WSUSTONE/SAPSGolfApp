import React, { useState } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Container,
  Link,
  Alert,
} from '@mui/material';
import { Link as RouterLink, useNavigate, useLocation } from 'react-router-dom';
import SAPSLogo from '../components/SAPSLogo';
import { useSupabase } from '../contexts/SupabaseContext';

interface EmailAuthStatus {
  auth_exists: boolean;
  status: 'auth_exists' | 'unclaimed_player' | 'no_record';
}

const Register = () => {
  const location = useLocation();
  const locationState = location.state as { email?: string } || {};
  const [email, setEmail] = useState(locationState.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const navigate = useNavigate();
  const supabase = useSupabase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password || !confirmPassword) {
      setError('Please fill in all fields');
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
              type="password"
              id="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              {isChecking ? 'Checking player record...' : 'Continue to Profile Setup'}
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
