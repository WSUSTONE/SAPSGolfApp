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
  CircularProgress,
  InputAdornment,
  IconButton
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { Link as RouterLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import SAPSLogo from '../components/SAPSLogo';
import { EmailAuthStatus, validateEmail } from '@saps-golf/shared';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreateAccountPrompt, setShowCreateAccountPrompt] = useState(false);
  const [unclaimedPlayer, setUnclaimedPlayer] = useState<{ id: string; name: string } | null>(null);
  const { signIn } = useAuth();
  const supabase = useSupabase();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Get success message from navigation state
  const locationState = location.state as { message?: string; type?: string } || {};
  const { message: successMessage, type: messageType } = locationState;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }
    
    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }
    
    try {
      setError('');
      setLoading(true);
      const { error } = await signIn(email, password);
      
      if (error) {
        // Check if this is an "Invalid login credentials" error
        if (error.message?.includes('Invalid login credentials')) {
          // Check email status to provide better guidance
          const { data: emailStatus } = await supabase.rpc('check_email_auth_status' as any, {
            p_email: email.trim().toLowerCase()
          }) as { data: EmailAuthStatus | null };
          
          if (emailStatus) {
            if (emailStatus.status === 'no_record') {
              // No auth account and no player record - offer to create account
              setShowCreateAccountPrompt(true);
              setError('No account found for this email.');
              return;
            } else if (emailStatus.status === 'unclaimed_player') {
              // Player exists but no auth account - offer to claim
              setUnclaimedPlayer({ id: emailStatus.player_id!, name: emailStatus.player_name! });
              setError('No account found, but we found a player profile you can claim.');
              return;
            }
            // auth_exists but wrong password - show normal error
          }
        }
        throw error;
      }
      
      navigate('/');
    } catch (error: any) {
      setError(error.message || 'Failed to sign in');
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
            Sign In
          </Typography>
          
          {successMessage && (
            <Alert severity={messageType === 'success' ? 'success' : 'info'} sx={{ mb: 2 }}>
              {successMessage}
            </Alert>
          )}
          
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
              disabled={loading}
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                      size="small"
                      tabIndex={-1}
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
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
              {loading ? <CircularProgress size={24} /> : 'Sign In'}
            </Button>
            {showCreateAccountPrompt && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  Would you like to create a new account?
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  sx={{ mt: 1 }}
                  onClick={() => navigate('/register', { state: { email } })}
                >
                  Create Account
                </Button>
              </Alert>
            )}
            {unclaimedPlayer && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  We found a player profile for <strong>{unclaimedPlayer.name}</strong>. Would you like to claim this account?
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  sx={{ mt: 1 }}
                  onClick={() => navigate('/claim-player', { 
                    state: { 
                      email, 
                      playerId: unclaimedPlayer.id, 
                      playerName: unclaimedPlayer.name 
                    } 
                  })}
                >
                  Claim This Profile
                </Button>
              </Alert>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Link component={RouterLink} to="/reset-password" variant="body2">
                Forgot password?
              </Link>
              <Link component={RouterLink} to="/register" variant="body2">
                {"Don't have an account? Sign Up"}
              </Link>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
};

export default Login;
