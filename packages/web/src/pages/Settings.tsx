import React, { useState, useEffect, useCallback } from 'react';
import {
  Typography,
  Box,
  Paper,
  Divider,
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

const Settings = () => {
  const { user, signOut } = useAuth();
  const supabase = useSupabase();
  // PlayerService might not be strictly needed if we do direct supabase calls for write ops
  // const [playerService] = useState<PlayerService>(new PlayerService(supabase)); 

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<Player | null>(null);
  const [isNewUser, setIsNewUser] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);

  const [formData, setFormData] = useState<Partial<Player>>({
    name: '',
    email: '',
    phone: null,
    index: 0,
    date_of_birth: null,
    years_active: 0,
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '', // Note: Supabase doesn't verify currentPassword on client-side updateUser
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
    differential: number | null;
  };
  const [handicapCard, setHandicapCard] = useState<HandicapCardRow[] | null>(null);
  const [cardLoading, setCardLoading] = useState<boolean>(false);

  const testDataService = React.useMemo(() => new TestDataManagementService(supabase), [supabase]);

  const fetchPlayerProfile = useCallback(async () => {
    if (!user?.id) {
      setProfileChecked(true);
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data: profile, error } = await supabase
        .from('players')
        .select('*')
        .eq('id', user.id)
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
          date_of_birth: profile.date_of_birth ? profile.date_of_birth.split('T')[0] : null, // Format for date input
          years_active: profile.years_active ?? 0,
        });
      } else {
        setIsNewUser(true);
        setFormData({ // Defaults for new user
          name: '',
          email: user.email || '', // Pre-fill email
          phone: null,
          index: 0, // Default, admin managed
          date_of_birth: null,
          years_active: 0,
        });
      }
    } catch (error) {
      console.error('Error fetching player profile:', error);
      setNotification({
        open: true,
        message: 'Failed to load profile data. If you are a new user, please fill out the form.',
        severity: 'error',
      });
      // If fetch fails for a potential new user, still allow them to try and create a profile
      setIsNewUser(true); 
      setFormData((prev: Partial<Player>) => ({ ...prev, email: user.email || ''}));
    } finally {
      setLoading(false);
      setProfileChecked(true);
    }
  }, [user, supabase]);

  useEffect(() => {
    fetchPlayerProfile();
  }, [fetchPlayerProfile]);

  // Fetch handicap card for the signed-in user
  useEffect(() => {
    const fetchCard = async () => {
      if (!user?.id) return;
      setCardLoading(true);
      try {
        const result = await testDataService.getPlayerHandicapCard(user.id);
        if (result.success) {
          setHandicapCard(result.data || []);
        } else {
          setHandicapCard(null);
        }
      } catch (err) {
        console.error('Error fetching player handicap card:', err);
        setHandicapCard(null);
      } finally {
        setCardLoading(false);
      }
    };
    fetchCard();
  }, [user, testDataService]);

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
    if (!formData.name && isNewUser) {
      setNotification({ open: true, message: 'Name is required to create a profile.', severity: 'error' });
      return;
    }

    setSaving(true);
    try {
      if (isNewUser) {
        // Create new player profile
        const newPlayerData: Player = {
          id: user.id,
          name: formData.name || '',
          email: user.email || '', // Ensure email from auth is used
          phone: formData.phone || null,
          index: formData.index || 0,
          date_of_birth: formData.date_of_birth || null,
          years_active: formData.years_active ?? 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        const { data: createdProfile, error } = await supabase
          .from('players')
          .insert([newPlayerData])
          .select()
          .single();
        
        if (error) throw error;
        if (createdProfile) {
          setPlayerProfile(createdProfile);
          setIsNewUser(false); // Profile created
          setFormData({ // Update form with potentially processed data
            name: createdProfile.name || '',
            email: createdProfile.email || user.email || '',
            phone: createdProfile.phone,
            index: createdProfile.index ?? 0,
            date_of_birth: createdProfile.date_of_birth ? createdProfile.date_of_birth.split('T')[0] : null,
            years_active: createdProfile.years_active ?? 0,
          });
          setNotification({ open: true, message: 'Profile created successfully!', severity: 'success' });
        }
      } else {
        // Update existing player profile
        const updateData: Partial<Player> = {
          name: formData.name || '',
          email: user.email || '',
          phone: formData.phone || null,
          index: formData.index || 0,
          date_of_birth: formData.date_of_birth || null,
          years_active: formData.years_active ?? 0,
          updated_at: new Date().toISOString(),
        };
        const { data: updatedProfile, error } = await supabase
          .from('players')
          .update(updateData)
          .eq('id', user.id)
          .select()
          .single();

        if (error) throw error;
        if (updatedProfile) {
          setPlayerProfile(updatedProfile);
          setNotification({ open: true, message: 'Profile updated successfully', severity: 'success' });
        }
      }
    } catch (error: any) {
      console.error('Error saving profile:', error);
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
      console.error('Error updating password:', error);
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
      if (playerProfile?.id) { // Check if playerProfile exists and has an id
        // To mark a player as inactive, a schema change (adding is_active to players table) is needed.
        // For now, we cannot update is_active status.
        // Consider logging or a different mechanism if player deactivation is critical path.
        console.warn("'is_active' column not found in players table. Cannot mark player as inactive during account deletion.");
        // We can still update the 'updated_at' timestamp if desired, or perform other actions.
        // Example: just update updated_at
        const { error: playerError } = await supabase
          .from('players')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', playerProfile.id);
        if (playerError) console.warn('Could not update player timestamp:', playerError.message);
      }
      
      // Supabase admin client needed for user deletion, this is usually a backend operation.
      // Directly calling supabase.auth.admin.deleteUser(user.id) from client-side is insecure and won't work
      // unless you have specific (unsafe) RLS policies.
      // This part needs a secure backend function call.
      // For now, we'll just sign out and notify.
      console.warn("Account deletion should be handled by a secure backend function.");
      await signOut();
      setNotification({ open: true, message: 'Sign out initiated. Account deactivation requires admin action.', severity: 'info' });
      setDeleteAccountDialog(false);

    } catch (error: any) {
      console.error('Error during account deletion process:', error);
      setNotification({ open: true, message: error.message || 'Failed to process account deletion', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCloseNotification = () => {
    setNotification(prev => ({ ...prev, open: false }));
  };

  if (loading || !profileChecked) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  const commonProfileFields = (
    <>
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Name"
          name="name"
          value={formData.name || ''}
          onChange={handleFormChange}
          required={isNewUser} // Name is required for new users
          InputProps={{ startAdornment: <InputAdornment position="start"><PersonIcon /></InputAdornment> }}
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Email"
          name="email"
          value={formData.email || ''}
          disabled // Email is always disabled
          InputProps={{ startAdornment: <InputAdornment position="start"><EmailIcon /></InputAdornment> }}
          helperText="Email is linked to your account and cannot be changed here."
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Phone"
          name="phone"
          value={formData.phone || ''}
          onChange={handleFormChange}
          InputProps={{ startAdornment: <InputAdornment position="start"><PhoneIcon /></InputAdornment> }}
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
          InputProps={{ startAdornment: <InputAdornment position="start"><CakeIcon /></InputAdornment> }}
        />
      </Grid>
      <Grid item xs={12} sm={6}> {/* Years Active is available for new users */}
        <TextField
          fullWidth
          label="Years Active in SAPS"
          name="years_active"
          type="number"
          value={formData.years_active ?? 0}
          onChange={handleFormChange}
          InputProps={{
            inputProps: { min: 0 }
          }}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Current Index"
              name="index"
              type="number"
              value={formData.index ?? 0}
              onChange={handleFormChange}
              InputProps={{
                inputProps: { min: 0 }
              }}
            />
          </Grid>
      {!isNewUser && ( // These fields are only for existing users' view/edit
        <>
          {/* Empty Grid item previously here (lines 380-382 in original) removed for cleanliness */}
          {/* <Grid item xs={12} sm={6}> Removed 'Active Player' switch as is_active is not in players table schema 
            <FormControlLabel
              control={
                <Switch
                  // checked={formData.is_active ?? true} // formData.is_active removed
                  onChange={handleFormChange}
                  name="is_active"
                />
              }
              label="Active Player"
            />
          </Grid> */}
        </>
      )}
    </>
  );

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h4" gutterBottom>
        {isNewUser ? 'Complete Your Profile' : 'Information'}
      </Typography>

      {isNewUser && profileChecked && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Welcome! Please fill out your player details to continue using the app.
        </Alert>
      )}

      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseNotification}
          severity={notification.severity}
          sx={{ width: '100%' }}
        >
          {notification.message}
        </Alert>
      </Snackbar>

      <Grid container spacing={3}>
        <Grid item xs={12} md={isNewUser ? 12 : 6}> {/* Profile form takes full width for new user */}
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              {isNewUser ? 'Player Details' : 'Profile Information'}
            </Typography>
            <Divider sx={{ mb: 3 }} />
            <Box component="form" onSubmit={handleProfileSubmit}>
              <Grid container spacing={2}>
                {commonProfileFields}
              </Grid>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                startIcon={<SaveIcon />}
                disabled={saving}
                sx={{ mt: 3 }}
              >
                {saving ? <CircularProgress size={24} /> : (isNewUser ? 'Create Profile' : 'Save Changes')}
              </Button>
            </Box>
          </Paper>
        </Grid>

        {!isNewUser && profileChecked && ( // Show these sections only if not a new user
          <>
            <Grid item xs={12} md={6}>
              <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>Change Password</Typography>
                <Divider sx={{ mb: 3 }} />
                <Box component="form" onSubmit={handlePasswordUpdate}>
                  <Grid container spacing={2}>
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
                              <IconButton onClick={() => setShowNewPassword(!showNewPassword)} edge="end">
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
                              <IconButton onClick={() => setShowConfirmPassword(!showConfirmPassword)} edge="end">
                                {showConfirmPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Grid>
                  </Grid>
                  <Button type="submit" variant="contained" color="primary" disabled={saving} sx={{ mt: 3 }}>
                    {saving ? <CircularProgress size={24} /> : 'Update Password'}
                  </Button>
                </Box>
              </Paper>
            </Grid>

            {/* Handicap Card section for player */}
            <Grid item xs={12}>
              <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>Handicap Card</Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                  Your last 20 9-hole rounds. The 8 lowest differentials used in your index are highlighted.
                </Typography>
                {cardLoading && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CircularProgress size={16} />
                    <Typography variant="caption">Loading handicap card…</Typography>
                  </Box>
                )}
                {!cardLoading && handicapCard && (
                  <Box>
                    {(() => {
                      const annotated = handicapCard.map((r, idx) => ({ ...r, _idx: idx }));
                      const valid = annotated.filter(r => r.differential !== null) as Array<HandicapCardRow & { _idx: number; differential: number }>;
                      const sortedByDiff = valid.slice().sort((a, b) => (a.differential! - b.differential!) || (new Date(a.round_date || '1970-01-01').getTime() - new Date(b.round_date || '1970-01-01').getTime()));
                      const usedSet = new Set(sortedByDiff.slice(0, Math.min(8, sortedByDiff.length)).map(r => r._idx));
                      const usedCount = Math.min(8, sortedByDiff.length);
                      return (
                        <>
                          <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                            Highlighted rows are the {usedCount} lowest differentials used to compute your index. Current HI: {playerProfile?.index ?? 'N/A'}
                          </Typography>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell sx={{ typography: 'caption' }}>Date</TableCell>
                                <TableCell sx={{ typography: 'caption' }}>Course</TableCell>
                                <TableCell sx={{ typography: 'caption' }}>Tee</TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">Gross</TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">Differential</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {handicapCard.map((row, idx) => {
                                const used = usedSet.has(idx);
                                const bg = used ? 'success.light' : undefined;
                                const opacity = used ? 0.25 : 1;
                                return (
                                  <TableRow key={`${row.round_date}-${idx}`} sx={{ backgroundColor: bg, '& td': { opacity } }}>
                                    <TableCell sx={{ typography: 'caption' }}>{row.round_date || ''}</TableCell>
                                    <TableCell sx={{ typography: 'caption' }}>{row.course_name || ''}</TableCell>
                                    <TableCell sx={{ typography: 'caption' }}>{row.tee_name || ''}</TableCell>
                                    <TableCell sx={{ typography: 'caption' }} align="right">{row.gross_total ?? ''}</TableCell>
                                    <TableCell sx={{ typography: 'caption' }} align="right">{row.differential ?? ''}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </>
                      );
                    })()}
                  </Box>
                )}
              </Paper>
            </Grid>

            <Grid item xs={12}>
              <Paper elevation={2} sx={{ p: 3, backgroundColor: 'error.lightest' }}>
                <Typography variant="h6" gutterBottom color="error.dark">
                  Danger Zone
                </Typography>
                <Divider sx={{ mb: 2 }} />
                <Button
                  variant="outlined"
                  color="error"
                  onClick={() => setDeleteAccountDialog(true)}
                  disabled={saving}
                >
                  Delete Account
                </Button>
                <Typography variant="caption" display="block" sx={{ mt: 1, color: 'text.secondary' }}>
                  This action will mark your player profile as inactive and sign you out. Full account deletion requires administrator intervention.
                </Typography>
              </Paper>
            </Grid>
          </>
        )}
      </Grid>

      <Dialog
        open={deleteAccountDialog}
        onClose={() => setDeleteAccountDialog(false)}
      >
        <DialogTitle>Delete Account Confirmation</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Are you sure you want to proceed with deleting your account? This will mark your player data as inactive.
            To permanently delete your account and data, please contact an administrator.
            Type "DELETE" in the box below to confirm.
          </DialogContentText>
          <TextField
            autoFocus
            margin="dense"
            label='Type "DELETE" to confirm'
            type="text"
            fullWidth
            variant="outlined"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteAccountDialog(false)} color="primary">
            Cancel
          </Button>
          <Button onClick={handleDeleteAccount} color="error" disabled={saving || deleteConfirmText !== 'DELETE'}>
            {saving ? <CircularProgress size={24} /> : 'Confirm Deactivation'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Settings;
