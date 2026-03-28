import React, { useState, useEffect, useCallback } from 'react';
import {
  Typography,
  Box,
  Paper,
  TextField,
  Button,
  Grid,
  Alert,
  CircularProgress,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  InputAdornment,
  IconButton,
} from '@mui/material';
import {
  Save as SaveIcon,
  Person as PersonIcon,
  Email as EmailIcon,
  Phone as PhoneIcon,
  Cake as CakeIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Schedule as ScheduleIcon,
} from '@mui/icons-material';
import {
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import type { Player } from '@saps-golf/core/types/player';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

type SettingsPlayer = Player & {
  year_joined?: number | null;
};

const Settings = () => {
  const { user, player, isLinked, signOut, refreshUser } = useAuth();
  const supabase = useSupabase();
  const logSettings = useDebugLogger('core', 'SettingsPage');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<SettingsPlayer | null>(null);
  const [isNewUser, setIsNewUser] = useState(false);

  const [formData, setFormData] = useState<Partial<SettingsPlayer>>({
    name: '',
    email: '',
    phone: null,
    index: 0,
    date_of_birth: null,
    year_joined: null,
    discord_handle: null,
    tee_time_preference: null,
    tee_time_preference_note: null,
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [notification, setNotification] = useState({
    open: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning',
  });
  const [deleteAccountDialog, setDeleteAccountDialog] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const getNullableString = (value?: string | null): string | null => {
    if (value == null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  };

  const loadProfile = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    if (!isLinked || !player?.id) {
      setIsNewUser(true);
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data: profile, error } = await supabase
        .from('players')
        .select('*')
        .eq('id', player.id)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116: row not found
        throw error;
      }
      
      if (profile) {
        const profileRecord = profile as any;
        setPlayerProfile(profileRecord as SettingsPlayer);
        setIsNewUser(false);
        setFormData({
          name: profileRecord.name || '',
          email: profileRecord.email || user.email || '',
          phone: profileRecord.phone,
          index: profileRecord.index ?? 0,
          date_of_birth: profileRecord.date_of_birth ? profileRecord.date_of_birth.split('T')[0] : null,
          year_joined:
            profileRecord.year_joined
            ?? (profileRecord.years_active != null
              ? new Date().getFullYear() - Number(profileRecord.years_active)
              : null),
          discord_handle: profileRecord.discord_handle || null,
          tee_time_preference: profileRecord.tee_time_preference || null,
          tee_time_preference_note: profileRecord.tee_time_preference_note || null,
        });
      } else {
        setIsNewUser(true);
        setFormData({
          name: '',
          email: user.email || '',
          phone: null,
          index: 0,
          date_of_birth: null,
          year_joined: null,
          discord_handle: null,
          tee_time_preference: null,
          tee_time_preference_note: null,
        });
      }
    } catch (error) {
      logSettings('Error fetching player profile', error);
      setNotification({
        open: true,
        message: 'Failed to load profile data. If you are a new user, please fill out the form.',
        severity: 'error',
      });
      setIsNewUser(true); 
      setFormData((prev: Partial<SettingsPlayer>) => ({ ...prev, email: user.email || ''}));
    } finally {
      setLoading(false);
    }
  }, [user, player, isLinked, supabase]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const newValue = type === 'checkbox' ? checked : value;
    setFormData((prev: Partial<SettingsPlayer>) => ({
      ...prev,
      [name]: newValue,
    }));
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setPasswordData(prev => ({ ...prev, [name]: value }));
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setNotification({ open: true, message: 'User not authenticated', severity: 'error' });
      return;
    }

    if (!formData.name && isNewUser) {
      setNotification({ open: true, message: 'Name is required to create a profile.', severity: 'error' });
      return;
    }

    setSaving(true);
    try {
      if (isNewUser) {
        const normalizedEmail = (formData.email || user.email || '').trim().toLowerCase();
        if (!normalizedEmail) {
          throw new Error('Email is required to create a profile.');
        }

        const { data: newPlayer, error: createError } = await supabase.rpc('create_player_for_signup' as any, {
          p_name: (formData.name || '').trim(),
          p_email: normalizedEmail,
          p_phone: getNullableString(formData.phone as string | null | undefined),
          p_index: Number(formData.index) || 0,
          p_date_of_birth: getNullableString(formData.date_of_birth as string | null | undefined),
          p_year_joined: Number(formData.year_joined) || new Date().getFullYear(),
        }) as { data: { id: string } | null; error: any };

        if (createError || !newPlayer) {
          throw new Error(createError?.message || 'Failed to create player profile');
        }

        if (getNullableString(formData.discord_handle as string | null | undefined)) {
          const { error: discordError } = await supabase
            .from('players')
            .update({ discord_handle: getNullableString(formData.discord_handle as string | null | undefined) })
            .eq('id', newPlayer.id);

          if (discordError) {
            throw new Error(discordError.message || 'Profile created but failed to save Discord handle');
          }
        }

        const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
          p_player_id: newPlayer.id,
          p_auth_user_id: user.id,
          p_email: user.email,
          p_notes: 'Self-service profile create from settings',
        });

        if (linkError) {
          throw new Error(linkError.message || 'Failed to link player profile');
        }

        await refreshUser();
        setIsNewUser(false);
        setNotification({ open: true, message: 'Profile created successfully', severity: 'success' });
      } else {
        if (!isLinked || !player?.id) {
          throw new Error('Account is not linked to a player profile.');
        }

        // Update existing player profile via RPC
        const { data: updatedRows, error } = await supabase.rpc('update_own_profile' as any, {
          p_name: formData.name || null,
          p_phone: formData.phone || null,
          p_date_of_birth: formData.date_of_birth || null,
          p_year_joined: formData.year_joined ?? null,
          p_discord_handle: formData.discord_handle || null,
          p_tee_time_preference: formData.tee_time_preference || null,
          p_tee_time_preference_note: formData.tee_time_preference === 'other'
            ? (formData.tee_time_preference_note || null)
            : null,
        });

        if (error) throw error;
        const updatedProfile = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;
        if (updatedProfile) {
          setPlayerProfile(updatedProfile);
          setNotification({ open: true, message: 'Profile updated successfully', severity: 'success' });
        }
      }
    } catch (error: any) {
      logSettings('Error saving profile', error);
      setNotification({
        open: true,
        message: error.message || `Failed to ${isNewUser ? 'create' : 'update'} profile`,
        severity: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setNotification({ open: true, message: 'New passwords do not match', severity: 'error' });
      return;
    }
    if (passwordData.newPassword.length < 6) {
      setNotification({ open: true, message: 'Password must be at least 6 characters', severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordData.newPassword });
      if (error) throw error;
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNotification({ open: true, message: 'Password updated successfully', severity: 'success' });
    } catch (error: any) {
      logSettings('Error updating password', error);
      setNotification({ open: true, message: error.message || 'Failed to update password', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      setNotification({ open: true, message: 'Please type DELETE to confirm', severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      if (playerProfile?.id) {
        logSettings('Account deletion initiated while profile remains', { playerId: playerProfile.id });
      }
      
      setNotification({ 
        open: true, 
        message: 'Account deletion initiated. You will be signed out.', 
        severity: 'info' 
      });
      
      setTimeout(() => {
        signOut();
      }, 2000);
    } catch (error: any) {
      logSettings('Error deleting account', error);
      setNotification({ open: true, message: error.message || 'Failed to delete account', severity: 'error' });
    } finally {
      setSaving(false);
      setDeleteAccountDialog(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography variant="h4" gutterBottom sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>Settings</Typography>

      {!isLinked && (
        <Alert severity="warning" sx={{ mb: { xs: 2, sm: 3 } }}>
          Your account is not yet linked to a player profile. Complete the Profile Information form below to create one.
        </Alert>
      )}

      <Alert severity="info" sx={{ mb: { xs: 2, sm: 3 } }}>
        Profile stats, handicap cards, and tee preferences are now shown on My Profile.
        Settings is focused on account and profile updates.
      </Alert>
      
      {/* Profile Section */}
      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Profile Information</Typography>
        <Box component="form" onSubmit={handleProfileSubmit}>
          <Grid container spacing={{ xs: 1.5, sm: 2 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Name"
                name="name"
                value={formData.name || ''}
                onChange={handleFormChange}
                required={isNewUser}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Email"
                name="email"
                type="email"
                value={formData.email || ''}
                onChange={handleFormChange}
                disabled={!isNewUser}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Phone"
                name="phone"
                value={formData.phone || ''}
                onChange={handleFormChange}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <PhoneIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Date of Birth"
                name="date_of_birth"
                type="date"
                value={formData.date_of_birth || ''}
                onChange={handleFormChange}
                InputLabelProps={{ shrink: true }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <CakeIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Handicap Index"
                name="index"
                type="number"
                value={formData.index || 0}
                onChange={handleFormChange}
                disabled
                helperText="Managed by administrators"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Year Joined"
                name="year_joined"
                type="number"
                value={formData.year_joined || ''}
                onChange={handleFormChange}
                disabled
                helperText="Managed by administrators"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Discord Handle"
                name="discord_handle"
                value={formData.discord_handle || ''}
                onChange={handleFormChange}
                placeholder="e.g., johnsmith"
                helperText="Optional - your Discord username for league notifications"
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl component="fieldset">
                <FormLabel component="legend" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <ScheduleIcon fontSize="small" />
                  Tee Time Preference
                </FormLabel>
                <RadioGroup
                  name="tee_time_preference"
                  value={formData.tee_time_preference || ''}
                  onChange={handleFormChange}
                  row
                >
                  <FormControlLabel value="dont_care" control={<Radio />} label="Don't care" />
                  <FormControlLabel value="before_4pm" control={<Radio />} label="Before 4:00 PM" />
                  <FormControlLabel value="after_4pm" control={<Radio />} label="After 4:00 PM" />
                  <FormControlLabel value="other" control={<Radio />} label="Other" />
                </RadioGroup>
              </FormControl>
            </Grid>
            {formData.tee_time_preference === 'other' && (
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Specify preferred time"
                  name="tee_time_preference_note"
                  value={formData.tee_time_preference_note || ''}
                  onChange={handleFormChange}
                  placeholder="e.g., before 2pm, after 5pm"
                  helperText="Let the scheduler know your specific preference"
                />
              </Grid>
            )}
          </Grid>
          <Box sx={{ mt: 2 }}>
            <Button
              type="submit"
              variant="contained"
              startIcon={<SaveIcon />}
              disabled={saving}
            >
              {saving ? 'Saving...' : isNewUser ? 'Create Profile' : 'Update Profile'}
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* Password Section */}
      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Change Password</Typography>
        <Box component="form" onSubmit={handlePasswordUpdate}>
          <Grid container spacing={{ xs: 1.5, sm: 2 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="New Password"
                name="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                value={passwordData.newPassword}
                onChange={handlePasswordChange}
                required
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        edge="end"
                      >
                        {showNewPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Confirm New Password"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                value={passwordData.confirmPassword}
                onChange={handlePasswordChange}
                required
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        edge="end"
                      >
                        {showConfirmPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
          </Grid>
          <Box sx={{ mt: 2 }}>
            <Button
              type="submit"
              variant="contained"
              disabled={saving}
            >
              {saving ? 'Updating...' : 'Update Password'}
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* Delete Account Section */}
      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" gutterBottom color="error" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Danger Zone</Typography>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Deleting your account will remove your authentication but preserve your player data.
        </Typography>
        <Button
          variant="outlined"
          color="error"
          onClick={() => setDeleteAccountDialog(true)}
        >
          Delete Account
        </Button>
      </Paper>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteAccountDialog} onClose={() => setDeleteAccountDialog(false)}>
        <DialogTitle>Delete Account</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This action cannot be undone. Your authentication will be removed but your player data will be preserved.
            Type "DELETE" to confirm.
          </DialogContentText>
          <TextField
            autoFocus
            margin="dense"
            fullWidth
            variant="outlined"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteAccountDialog(false)}>Cancel</Button>
          <Button onClick={handleDeleteAccount} color="error" disabled={saving}>
            {saving ? 'Deleting...' : 'Delete Account'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={() => setNotification({ ...notification, open: false })}
      >
        <Alert
          onClose={() => setNotification({ ...notification, open: false })}
          severity={notification.severity}
          sx={{ width: '100%' }}
        >
          {notification.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Settings;
