import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Stack,
  Card,
  CardContent
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import SAPSLogo from '../components/SAPSLogo';

interface ExistingPlayer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  index: number;
  date_of_birth: string | null;
  year_joined?: number | null;
}

const PlayerSetup: React.FC = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const supabase = useSupabase();
  
  const [form, setForm] = useState({
    name: user?.user_metadata?.full_name || '',
    email: user?.email || '',
    phone: '',
    index: 0,
    dateOfBirth: '',
    yearJoined: new Date().getFullYear(),
    discordHandle: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [existingPlayer, setExistingPlayer] = useState<ExistingPlayer | null>(null);
  const [showClaimOption, setShowClaimOption] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  
  // Check for existing player profile on mount
  useEffect(() => {
    const checkPlayerProfile = async () => {
      if (!user?.email) {
        setIsChecking(false);
        return;
      }

      try {
        const normalizedEmail = user.email.toLowerCase().trim();
        
        // Check if player profile exists for this email
        const { data: emailStatus, error: statusError } = await supabase.rpc('check_email_auth_status' as any, {
          p_email: normalizedEmail
        }) as { data: any; error: any };

        if (statusError) {
          console.error('Failed to check email status:', statusError);
          setError('Unable to check player profile. Please try again.');
          setIsChecking(false);
          return;
        }

        if (emailStatus?.player_exists && emailStatus.player_id) {
          // Player profile exists - check if already claimed
          if (emailStatus.is_claimed) {
            // Already linked - refresh auth and redirect to dashboard
            await refreshUser();
            navigate('/', { replace: true });
            return;
          }
          
          // Unclaimed player - fetch full details and offer to claim
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('id', emailStatus.player_id)
            .single();

          if (playerError) {
            console.error('Failed to fetch player details:', playerError);
            setShowCreateForm(true);
          } else {
            const playerRecord = playerData as any;
            setExistingPlayer(playerRecord as ExistingPlayer);
            setShowClaimOption(true);
            setForm({
              name: playerRecord.name || '',
              email: playerRecord.email || user.email,
              phone: playerRecord.phone || '',
              index: playerRecord.index || 0,
              dateOfBirth: playerRecord.date_of_birth ? playerRecord.date_of_birth.split('T')[0] : '',
              yearJoined:
                playerRecord.year_joined
                ?? (playerRecord.years_active != null
                  ? new Date().getFullYear() - Number(playerRecord.years_active)
                  : new Date().getFullYear()),
              discordHandle: playerRecord.discord_handle || ''
            });
          }
        } else {
          // No player profile exists - show create form
          setShowCreateForm(true);
          setForm(prev => ({ ...prev, email: user.email || '' }));
        }
      } catch (err) {
        console.error('Error checking player profile:', err);
        setError('An error occurred. Please try again.');
      } finally {
        setIsChecking(false);
      }
    };

    checkPlayerProfile();
  }, [user, supabase, navigate, refreshUser]);

  // Helper function to safely handle null values from form fields
  const getNullableString = (value: string): string | null => {
    return value.trim() || null;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // Helper: fetch player by ID or email and switch UI to the claim flow
  const redirectToClaimForEmail = async (email: string, playerId?: string) => {
    try {
      let playerRecord: ExistingPlayer | null = null;

      if (playerId) {
        const { data } = await supabase.from('players').select('*').eq('id', playerId).single();
        playerRecord = data as ExistingPlayer | null;
      }

      if (!playerRecord) {
        const { data } = await supabase
          .from('players')
          .select('*')
          .eq('email', email)
          .single();
        playerRecord = data as ExistingPlayer | null;
      }

      if (playerRecord) {
        setExistingPlayer(playerRecord);
        setForm(prev => ({
          ...prev,
          name: playerRecord!.name || '',
          email: playerRecord!.email || email,
          phone: playerRecord!.phone || '',
          index: playerRecord!.index || 0,
          dateOfBirth: playerRecord!.date_of_birth ? playerRecord!.date_of_birth.split('T')[0] : '',
          yearJoined:
            playerRecord!.year_joined
            ?? new Date().getFullYear(),
        }));
        setShowCreateForm(false);
        setShowClaimOption(true);
        setError(
          'A player profile already exists for this email address. You can claim it below.'
        );
      } else {
        setError(
          'A profile with this email already exists but could not be retrieved. Please contact an administrator.'
        );
      }
    } catch (err) {
      console.error('Error fetching existing player for claim redirect:', err);
      setError(
        'A profile with this email already exists. Please contact an administrator or try claiming your profile.'
      );
    }
  };

  const handleClaimProfile = async () => {
    if (!existingPlayer || !user) return;

    setIsSubmitting(true);
    setError(null);

    try {
      // Link existing player to auth account
      const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
        p_player_id: existingPlayer.id,
        p_auth_user_id: user.id,
        p_email: user.email,
        p_notes: 'Self-service signup - claimed existing profile'
      });

      if (linkError) {
        // If already linked to this user, treat it as success
        const msg = linkError.message?.toLowerCase() ?? '';
        const isAlreadyLinked =
          linkError.code === '23505' ||
          msg.includes('duplicate') ||
          msg.includes('already') ||
          msg.includes('unique');

        if (isAlreadyLinked) {
          // Verify it's actually linked to THIS user before treating as success
          const { data: mapping } = await supabase
            .from('player_auth_mapping' as any)
            .select('player_id')
            .eq('auth_user_id', user.id)
            .eq('player_id', existingPlayer.id)
            .maybeSingle();

          if (!mapping) {
            throw new Error(
              'This profile is already linked to a different account. Please contact an administrator.'
            );
          }
          // Falls through to refreshUser / navigate below
        } else {
          throw new Error(linkError.message || 'Failed to link player profile');
        }
      }

      // Refresh auth context to get player data
      await refreshUser();
      
      // Redirect to dashboard
      navigate('/', { 
        replace: true,
        state: { 
          message: 'Profile claimed successfully! Welcome back.',
          type: 'success' 
        } 
      });
    } catch (err: any) {
      setError(err.message || 'Failed to claim player profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateNewProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    
    try {
      if (!user) {
        throw new Error('You must be logged in to create a profile');
      }

      // Validate required fields
      if (!form.name || !form.email) {
        throw new Error('Name and email are required');
      }
      
      // Create new player using RPC
      const { data: newPlayer, error: createError } = await supabase.rpc('create_player_for_signup' as any, {
        p_name: form.name.trim(),
        p_email: form.email.trim().toLowerCase(),
        p_phone: getNullableString(form.phone),
        p_index: Number(form.index) || 0,
        p_date_of_birth: getNullableString(form.dateOfBirth),
        p_year_joined: Number(form.yearJoined) || new Date().getFullYear()
      }) as { data: { id: string; already_exists?: boolean } | null; error: any };

      if (createError) {
        const msg = createError.message?.toLowerCase() ?? '';
        const isDuplicate =
          createError.code === '23505' ||
          msg.includes('duplicate') ||
          msg.includes('players_email_key') ||
          msg.includes('already exists');

        if (isDuplicate) {
          await redirectToClaimForEmail(form.email.trim().toLowerCase());
          return;
        }
        throw new Error(createError.message || 'Failed to create player profile');
      }

      if (!newPlayer) {
        throw new Error('Failed to create player profile');
      }

      // already_exists flag: server detected a duplicate during the RPC
      if (newPlayer.already_exists) {
        await redirectToClaimForEmail(
          form.email.trim().toLowerCase(),
          newPlayer.id
        );
        return;
      }

      // Update discord_handle if provided — non-fatal
      if (form.discordHandle.trim()) {
        const { error: discordError } = await supabase
          .from('players')
          .update({ discord_handle: form.discordHandle.trim() })
          .eq('id', newPlayer.id);
        if (discordError) {
          console.warn('Failed to save Discord handle:', discordError);
        }
      }

      // Link new player to auth account
      const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
        p_player_id: newPlayer.id,
        p_auth_user_id: user.id,
        p_email: user.email,
        p_notes: 'Self-service signup - new player'
      });

      if (linkError) {
        throw new Error(
          'Your profile was created but could not be linked to your account. Please contact an administrator or try signing in again.'
        );
      }

      // Refresh auth context
      await refreshUser();
      
      // Redirect to dashboard
      navigate('/', { 
        replace: true,
        state: { 
          message: 'Profile created successfully! Your account is pending admin approval.',
          type: 'success' 
        } 
      });
    } catch (err: any) {
      setError(err.message || 'Failed to create player profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show loading state only while checking for existing profile
  if (isChecking) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
        <Typography sx={{ ml: 2 }}>
          Checking for existing profile...
        </Typography>
      </Box>
    );
  }

  // If no user, redirect to login
  if (!user) {
    navigate('/login', { replace: true });
    return null;
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh" sx={{ p: 2 }}>
      <Paper sx={{ p: 4, maxWidth: 600, width: '100%' }} elevation={3}>
        <Box sx={{ mb: 3, display: 'flex', justifyContent: 'center' }}>
          <SAPSLogo size="medium" />
        </Box>
        <Typography variant="h5" component="h1" gutterBottom align="center">
          Complete Your Player Profile
        </Typography>
        
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        
        {/* Show claim option if existing player found */}
        {showClaimOption && existingPlayer && (
          <Box>
            <Alert severity="info" sx={{ mb: 3 }}>
              We found an existing player profile for <strong>{existingPlayer.name}</strong> with your email address.
            </Alert>
            
            <Card variant="outlined" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Existing Profile</Typography>
                <Stack spacing={1}>
                  <Typography><strong>Name:</strong> {existingPlayer.name}</Typography>
                  <Typography><strong>Email:</strong> {existingPlayer.email}</Typography>
                  {existingPlayer.phone && <Typography><strong>Phone:</strong> {existingPlayer.phone}</Typography>}
                  <Typography><strong>Handicap Index:</strong> {existingPlayer.index?.toFixed(1) || 'Not set'}</Typography>
                  <Typography><strong>Year Joined:</strong> {existingPlayer.year_joined || 'Not set'}</Typography>
                </Stack>
              </CardContent>
            </Card>
            
            <Stack spacing={2}>
              <Button
                variant="contained"
                color="primary"
                onClick={handleClaimProfile}
                disabled={isSubmitting}
                fullWidth
              >
                Claim This Profile
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setShowClaimOption(false);
                  setShowCreateForm(true);
                  setForm({
                    name: '',
                    email: user?.email || '',
                    phone: '',
                    index: 0,
                    dateOfBirth: '',
                    yearJoined: new Date().getFullYear(),
                    discordHandle: ''
                  });
                }}
                disabled={isSubmitting}
                fullWidth
              >
                Create New Profile Instead
              </Button>
            </Stack>
          </Box>
        )}
        
        {/* Show create form if no existing player or user chose to create new */}
        {showCreateForm && (
          <Box>
            <Typography variant="body1" color="text.secondary" gutterBottom sx={{ mb: 3 }}>
              Please complete your player details. Your account will be reviewed by an administrator.
            </Typography>
            
            <form onSubmit={handleCreateNewProfile}>
              <Stack spacing={2}>
                <TextField
                  label="Name"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  fullWidth
                />
                <TextField
                  label="Email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  fullWidth
                  disabled
                />
                <TextField
                  label="Phone"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  fullWidth
                />
                <TextField
                  label="Handicap Index"
                  name="index"
                  type="number"
                  value={form.index}
                  onChange={handleChange}
                  fullWidth
                  helperText="Optional - can be set by admin later"
                />
                <TextField
                  label="Date of Birth"
                  name="dateOfBirth"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={handleChange}
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  label="Year Joined"
                  name="yearJoined"
                  type="number"
                  value={form.yearJoined}
                  onChange={handleChange}
                  fullWidth
                />
                <TextField
                  label="Discord Handle"
                  name="discordHandle"
                  value={form.discordHandle}
                  onChange={handleChange}
                  fullWidth
                  helperText="Optional - your Discord username for league notifications"
                  placeholder="e.g., johnsmith"
                />
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={isSubmitting}
                  fullWidth
                >
                  Create Player Profile
                </Button>
                
                {showClaimOption && (
                  <Button
                    variant="text"
                    onClick={() => {
                      setShowCreateForm(false);
                      setShowClaimOption(true);
                    }}
                    disabled={isSubmitting}
                    fullWidth
                  >
                    Back to Claim Profile
                  </Button>
                )}
              </Stack>
            </form>
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default PlayerSetup;
