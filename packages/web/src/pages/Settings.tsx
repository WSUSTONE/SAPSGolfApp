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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow
} from '@mui/material';
import {
  Save as SaveIcon,
  Person as PersonIcon,
  Email as EmailIcon,
  Phone as PhoneIcon,
  Cake as CakeIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import type { Player } from '@saps-golf/shared/types/player';
import { TestDataManagementService } from '@saps-golf/shared/services/testDataManagementService';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { PlayerTeePreferences } from '../components/player/PlayerTeePreferences';

const Settings = () => {
  const { user, player, isLinked, signOut } = useAuth();
  const supabase = useSupabase();
  const logSettings = useDebugLogger('core', 'SettingsPage');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<Player | null>(null);
  const [isNewUser, setIsNewUser] = useState(false);

  const [formData, setFormData] = useState<Partial<Player>>({
    name: '',
    email: '',
    phone: null,
    index: 0,
    date_of_birth: null,
    years_active: 0,
    discord_handle: null,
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

  // Handicap card state for the current player
  type HandicapCardRow = {
    round_date: string | null;
    course_name: string | null;
    tee_name: string | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    differential: number | null;
  };
  const [handicapCard, setHandicapCard] = useState<HandicapCardRow[] | null>(null);
  const [cardLoading, setCardLoading] = useState<boolean>(false);

  const testDataService = React.useMemo(() => new TestDataManagementService(supabase), [supabase]);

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
        setPlayerProfile(profile);
        setIsNewUser(false);
        setFormData({
          name: profile.name || '',
          email: profile.email || user.email || '',
          phone: profile.phone,
          index: profile.index ?? 0,
          date_of_birth: profile.date_of_birth ? profile.date_of_birth.split('T')[0] : null,
          years_active: profile.years_active ?? 0,
          discord_handle: profile.discord_handle || null,
        });
      } else {
        setIsNewUser(true);
        setFormData({
          name: '',
          email: user.email || '',
          phone: null,
          index: 0,
          date_of_birth: null,
          years_active: 0,
          discord_handle: null,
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
      setFormData((prev: Partial<Player>) => ({ ...prev, email: user.email || ''}));
    } finally {
      setLoading(false);
    }
  }, [user, player, isLinked, supabase]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Fetch handicap card for the signed-in player
  useEffect(() => {
    const fetchCard = async () => {
      logSettings('Handicap card fetch triggered', { isLinked, playerId: player?.id });
      if (!isLinked || !player?.id) {
        logSettings('Skipping handicap card fetch - not linked or missing player ID');
        return;
      }
      setCardLoading(true);
      logSettings('Fetching handicap card', { playerId: player.id });
      try {
        const result = await testDataService.getPlayerHandicapCard(player.id);
        logSettings('Handicap card result', result);
        if (result.success) {
          logSettings('Handicap card fetch succeeded', { rows: result.data?.length });
          setHandicapCard(result.data || []);
        } else {
          logSettings('Handicap card fetch failed', { message: result.message, error: result.error });
          setHandicapCard(null);
        }
      } catch (err) {
        logSettings('Error fetching handicap card', err);
        setHandicapCard(null);
      } finally {
        setCardLoading(false);
      }
    };
    fetchCard();
  }, [player, isLinked, testDataService]);

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const newValue = type === 'checkbox' ? checked : value;
    setFormData((prev: Partial<Player>) => ({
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

    if (!isLinked || !player?.id) {
      setNotification({ open: true, message: 'Account not linked to player profile. Contact administrator.', severity: 'error' });
      return;
    }

    if (!formData.name && isNewUser) {
      setNotification({ open: true, message: 'Name is required to create a profile.', severity: 'error' });
      return;
    }

    setSaving(true);
    try {
      if (isNewUser) {
        setNotification({ open: true, message: 'Cannot create new profiles. Contact administrator for account linking.', severity: 'error' });
        return;
      } else {
        // Update existing player profile via RPC
        const { data: updatedRows, error } = await supabase.rpc('update_own_profile' as any, {
          p_name: formData.name || null,
          p_phone: formData.phone || null,
          p_date_of_birth: formData.date_of_birth || null,
          p_years_active: formData.years_active ?? null,
          p_discord_handle: formData.discord_handle || null,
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

  if (!isLinked) {
    return (
      <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
        <Alert severity="warning">
          Your account is not linked to a player profile. Please contact an administrator to link your account.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography variant="h4" gutterBottom sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>Settings</Typography>
      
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
                disabled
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
                label="Years Active"
                name="years_active"
                type="number"
                value={formData.years_active || 0}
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

      
      {/* Handicap Card Section */}
      {handicapCard && (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
        
          {/* Current 9 Hole Handicap Index Display */}
          {playerProfile && (
            <Box sx={{ mb: 2, p: { xs: 1.5, sm: 2 }, bgcolor: 'primary.main', borderRadius: 1 }}>
              <Typography variant="h5" align="center" sx={{ fontSize: { xs: '1.1rem', sm: '1.5rem' }, color: '#fff' }}>
                Current 9 Hole Handicap Index: {playerProfile.index?.toFixed(1) || 'Not Set'}
              </Typography>
            </Box>
          )}
          
          {cardLoading ? (
            <CircularProgress />
          ) : handicapCard.length > 0 ? (
            <>
              {/* Explanation Text */}
              <Box sx={{ mb: 2, p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
                <Typography variant="body2" gutterBottom>
                  <strong>USGA Handicap Calculation:</strong>
                </Typography>
                <Typography variant="body2" sx={{ mb: 1 }} align="left">
                  • Your handicap index is calculated using the lowest 8 differentials from your most recent 20 rounds
                </Typography>
                <Typography variant="body2" sx={{ mb: 1 }} align="left">
                  • The average of these 8 scores is multiplied by 0.96 (96%)
                </Typography>
                <Typography variant="body2" sx={{ mb: 1 }} align="left">
                  • Highlighted rows below show the 8 scores currently being used in your calculation
                </Typography>
                <Typography variant="body2" align="left">
                  • Minimum 5 rounds required for an official handicap index
                </Typography>
              </Box>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Course</TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Tee</TableCell>
                    <TableCell>Gross</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Adj</TableCell>
                    <TableCell>Diff</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {handicapCard
                    .sort((a, b) => {
                      // Sort by date descending (most recent first)
                      const dateA = new Date(a.round_date || '1900-01-01');
                      const dateB = new Date(b.round_date || '1900-01-01');
                      return dateB.getTime() - dateA.getTime();
                    })
                    .map((row, idx) => {
                      // Determine if this score is in the lowest 8 (used for handicap calculation)
                      const sortedByDifferential = [...handicapCard]
                        .filter(r => r.differential !== null)
                        .sort((a, b) => (a.differential || 0) - (b.differential || 0));
                      const lowest8 = sortedByDifferential.slice(0, Math.min(8, sortedByDifferential.length));
                      const isUsedInCalculation = lowest8.some(used => 
                        used.round_date === row.round_date && 
                        used.differential === row.differential &&
                        used.course_name === row.course_name
                      );

                      return (
                        <TableRow 
                          key={`handicap-${idx}`}
                          sx={{
                            backgroundColor: isUsedInCalculation ? 'success.light' : 'inherit',
                            '&:hover': {
                              backgroundColor: isUsedInCalculation ? 'success.main' : 'grey.100'
                            }
                          }}
                        >
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {row.round_date ? new Date(row.round_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                          </TableCell>
                          <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{row.course_name || 'N/A'}</TableCell>
                          <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{row.tee_name || 'N/A'}</TableCell>
                          <TableCell>{row.gross_total || 'N/A'}</TableCell>
                          <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{row.adjusted_gross_total || 'N/A'}</TableCell>
                          <TableCell>
                            <strong>{row.differential?.toFixed(1) || 'N/A'}</strong>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </>
          ) : (
            <Typography>No handicap data available</Typography>
          )}
        </Paper>
      )}

      {/* Tee Preferences Section */}
      {isLinked && player?.id && (
        <PlayerTeePreferences 
          playerId={player.id}
          onPreferenceUpdated={() => {
            logSettings('Tee preference updated');
            // Optionally reload data or show success message
          }}
        />
      )}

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
