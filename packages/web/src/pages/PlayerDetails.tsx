import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { useAuth } from '../contexts/AuthContext';
import { PlayerProfile } from '@saps-golf/core';
import { ContactInfo } from '../components/ContactInfo';
import {
  Box,
  Typography,
  CircularProgress,
  Paper,
  Avatar,
  Grid,
  Button,
  Divider,
  Alert,
  Chip,
  Stack,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  InputAdornment,
  IconButton,
  Snackbar,
} from '@mui/material';
import {
  PersonOutline as PersonIcon,
  KeyboardArrowLeft as BackIcon,
  Save as SaveIcon,
  Tune as TuneIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';

const PlayerDetails: React.FC = () => {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();
  const { player, isAdmin } = useAuth();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const log = useDebugLogger('core', 'PlayerDetails');
  const playerService = useMemo(() => serviceFactory.getPlayerService(), [serviceFactory]);

  const getYearsInLeague = (yearJoined?: number | null) => {
    if (!yearJoined) return null;
    return Math.max(0, new Date().getFullYear() - yearJoined + 1);
  };

  const resolveJoinYear = (record: any): number | null => {
    if (!record) return null;
    if (record.year_joined != null) return Number(record.year_joined);
    if (record.years_active != null) return new Date().getFullYear() - Number(record.years_active);
    return null;
  };

  type IndexBreakdown = {
    match_index: number | null;
    tournament_index: number | null;
    tournament_source: 'real' | 'historical' | 'none';
    tournament_count: number;
    match_weight: number;
    tournament_weight: number;
    combined_raw: number | null;
    stored_index: number | null;
    season_id: string | null;
    season_name: string | null;
  };
  type TournamentCardRow = {
    row_id: string;
    source: 'real' | 'historical';
    tournament_name: string;
    round_date: string | null;
    course_nickname: string;
    gross_score: number;
    rating: number;
    slope: number;
    differential_9h: number;
    is_used: boolean;
  };

  type MatchPlayCardRow = {
    differential: number | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    tee_name: string | null;
    round_date: string | null;
  };
  
  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [indexBreakdown, setIndexBreakdown] = useState<IndexBreakdown | null>(null);
  const [tournamentCard, setTournamentCard] = useState<TournamentCardRow[]>([]);
  const [matchPlayCard, setMatchPlayCard] = useState<MatchPlayCardRow[]>([]);
  const [matchPlayExpanded, setMatchPlayExpanded] = useState(false);
  const [tournamentExpanded, setTournamentExpanded] = useState(false);
  
  const [contactForm, setContactForm] = useState({ phone: '', email: '', date_of_birth: '', discord_handle: '' });
  const [editingContact, setEditingContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactAlert, setContactAlert] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);

  // Password change state
  const [passwordData, setPasswordData] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete account state
  const [deleteAccountDialog, setDeleteAccountDialog] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Notification state
  const [notification, setNotification] = useState({
    open: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning',
  });

  const isOwnProfile = player?.id === playerId;

  // Load player data
  useEffect(() => {
    const loadPlayerData = async () => {
      if (!playerId) {
        setError('Player ID is required');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // First get the active season
        const activeSeasonRes = await supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .limit(1)
          .single();

        // Then fetch player data using available PlayerRepository methods
        // Note: PlayerRepository is returned by getPlayerService() until PlayerService is implemented
        const [playerProfile, breakdownResult, tournamentResult, matchPlayResult] = await Promise.all([
          playerService.getPlayerById(playerId),
          supabase.rpc('get_player_index_breakdown' as any, { p_player_id: playerId }),
          supabase.rpc('get_player_tournament_handicap_card' as any, { p_player_id: playerId, p_season_id: activeSeasonRes.data?.id }),
          supabase.rpc('get_player_handicap_card' as any, { p_player_id: playerId }),
        ]);
        
        if (!playerProfile) throw new Error('Player not found');
        setProfile(playerProfile);
        setContactForm({
          phone: playerProfile.phone ?? '',
          email: playerProfile.email ?? '',
          date_of_birth: (playerProfile as any)?.date_of_birth
            ? (playerProfile as any).date_of_birth.split('T')[0]
            : '',
          discord_handle: (playerProfile as any)?.discord_handle ?? '',
        });

        if (!breakdownResult.error && breakdownResult.data) {
          setIndexBreakdown(breakdownResult.data as unknown as IndexBreakdown);
        } else {
          setIndexBreakdown(null);
        }

        if (tournamentResult.error) {
          console.error('Tournament card RPC error:', tournamentResult.error);
          setTournamentCard([]);
        } else {
          setTournamentCard(Array.isArray(tournamentResult.data) ? tournamentResult.data as unknown as TournamentCardRow[] : []);
        }

        if (!matchPlayResult.error && matchPlayResult.data) {
          setMatchPlayCard(Array.isArray(matchPlayResult.data) ? matchPlayResult.data : []);
        } else {
          setMatchPlayCard([]);
        }
      } catch (error: any) {
        log('Error loading player data:', error);
        setError(error.message || 'Failed to load player data');
      } finally {
        setLoading(false);
      }
    };

    loadPlayerData();
  }, [playerId, playerService]);

  // Handle back navigation
  const handleBack = () => {
    navigate(-1);
  };

  const handleContactSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setContactAlert(null);
    try {
      const { error } = await supabase.rpc('update_own_profile' as any, {
        p_name: null,
        p_phone: contactForm.phone || null,
        p_date_of_birth: contactForm.date_of_birth || null,
        p_year_joined: null,
        p_discord_handle: contactForm.discord_handle || null,
        p_tee_time_preference: null,
        p_tee_time_preference_note: null,
        p_email: contactForm.email || null,
      });
      if (error) throw error;
      setProfile((prev: PlayerProfile | null) => prev ? { ...prev, phone: contactForm.phone || null, email: contactForm.email, date_of_birth: contactForm.date_of_birth || null, discord_handle: contactForm.discord_handle || null } : prev);
      setContactAlert({ severity: 'success', message: 'Profile updated.' });
    } catch (err: any) {
      setContactAlert({ severity: 'error', message: err.message || 'Failed to save.' });
    } finally {
      setSavingContact(false);
    }
  };

  // Password change handlers
  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setPasswordData(prev => ({ ...prev, [name]: value }));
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
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordData.newPassword });
      if (error) throw error;
      setPasswordData({ newPassword: '', confirmPassword: '' });
      setNotification({ open: true, message: 'Password updated successfully', severity: 'success' });
    } catch (error: any) {
      setNotification({ open: true, message: error.message || 'Failed to update password', severity: 'error' });
    } finally {
      setSavingPassword(false);
    }
  };

  // Delete account handlers
  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      setNotification({ open: true, message: 'Please type DELETE to confirm', severity: 'error' });
      return;
    }
    setDeletingAccount(true);
    try {
      setNotification({ open: true, message: 'Account deletion initiated. You will be signed out.', severity: 'info' });
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (error: any) {
      setNotification({ open: true, message: error.message || 'Failed to delete account', severity: 'error' });
    } finally {
      setDeletingAccount(false);
      setDeleteAccountDialog(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !profile) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">
          {error || 'Player not found'}
        </Alert>
        <Box sx={{ mt: 2 }}>
          <Button 
            startIcon={<BackIcon />} 
            variant="outlined" 
            onClick={handleBack}
          >
            Go Back
          </Button>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Header with Back Button */}
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 },
        mb: { xs: 2, sm: 3 } 
      }}>
        <Button 
          startIcon={<BackIcon />} 
          variant="outlined" 
          onClick={handleBack}
          size="small"
        >
          Back
        </Button>
        <Typography variant="h5" component="h1" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
          {isOwnProfile ? 'My Profile' : 'Player Details'}
        </Typography>
      </Box>

      {/* Player Profile Card */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2, gap: { xs: 1, sm: 0 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
            <Avatar sx={{ width: { xs: 48, sm: 64 }, height: { xs: 48, sm: 64 }, mr: 2, bgcolor: 'primary.main' }}>
              <PersonIcon sx={{ fontSize: { xs: 28, sm: 36 } }} />
            </Avatar>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h5" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>{profile.name}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <ContactInfo 
                  email={profile.email}
                  phone={profile.phone}
                  variant="body2"
                  showIcons={true}
                  direction="column"
                  spacing={0.25}
                />
              </Box>
            </Box>
            <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
              <Chip 
                label={profile.is_active ? 'Active' : 'Inactive'} 
                color={profile.is_active ? 'success' : 'default'} 
                size="small"
              />
            </Box>
          </Box>
          <Box sx={{ ml: 'auto', display: { xs: 'none', sm: 'block' } }}>
            <Chip 
              label={profile.is_active ? 'Active' : 'Inactive'} 
              color={profile.is_active ? 'success' : 'default'} 
              size="small"
            />
          </Box>
        </Box>
        
        <Divider sx={{ my: 2 }} />
        
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Index</Typography>
            <Typography variant="body1">{profile.index?.toFixed(1) || 'N/A'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Years in League</Typography>
            <Typography variant="body1">{getYearsInLeague(resolveJoinYear(profile as any)) ?? 'N/A'}</Typography>
          </Grid>
          {profile.date_of_birth && (
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Date of Birth</Typography>
              <Typography variant="body1">
                {format(parseDateLocal(profile.date_of_birth)!, 'MMMM d, yyyy')}
              </Typography>
            </Grid>
          )}
        </Grid>
      </Paper>
      {/* Edit Contact Info */}
      {(isAdmin || player?.id === profile.id) && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle1">Profile</Typography>
            {!editingContact && (
              <Button size="small" variant="outlined" onClick={() => setEditingContact(true)}>
                Edit
              </Button>
            )}
          </Box>
          {editingContact && (
            <Box component="form" onSubmit={async (e) => { await handleContactSave(e); setEditingContact(false); }} sx={{ mt: 1.5 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Phone"
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Email"
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Date of Birth"
                    type="date"
                    value={contactForm.date_of_birth}
                    onChange={(e) => setContactForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Discord Handle"
                    value={contactForm.discord_handle}
                    onChange={(e) => setContactForm((f) => ({ ...f, discord_handle: e.target.value }))}
                    placeholder="e.g., johnsmith"
                    helperText="Optional — used for league notifications"
                  />
                </Grid>
              </Grid>
              {contactAlert && (
                <Alert severity={contactAlert.severity} sx={{ mt: 1.5 }}>{contactAlert.message}</Alert>
              )}
              <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                <Button type="submit" variant="contained" startIcon={<SaveIcon />} disabled={savingContact}>
                  {savingContact ? 'Saving...' : 'Save'}
                </Button>
                <Button variant="outlined" onClick={() => setEditingContact(false)} disabled={savingContact}>
                  Cancel
                </Button>
              </Box>
            </Box>
          )}
        </Paper>
      )}

      {/* Season Preferences link — own profile only */}
      {isOwnProfile && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="subtitle1">Season Preferences</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Tee time preference, tee box selection, and side game enrollment for the current season.
            </Typography>
          </Box>
          <Button variant="outlined" endIcon={<TuneIcon />} onClick={() => navigate('/season-preferences')}>
            Season Preferences
          </Button>
        </Paper>
      )}

      {/* Index Breakdown */}
      {(indexBreakdown || matchPlayCard.length > 0 || tournamentCard.length > 0) && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>Index Breakdown</Typography>
          {indexBreakdown && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 3 }} flexWrap="wrap" useFlexGap>
              <Box>
                <Typography variant="caption" color="text.secondary">Match Index</Typography>
                <Typography variant="body2" fontWeight="bold">
                  {indexBreakdown.match_index != null ? indexBreakdown.match_index.toFixed(1) : 'N/A'}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {' × '}{indexBreakdown.tournament_index != null ? `${(indexBreakdown.match_weight * 100).toFixed(0)}%` : '100%'}
                  </Typography>
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Tournament Index
                  {indexBreakdown.tournament_source !== 'none' && (
                    <Chip
                      label={indexBreakdown.tournament_source === 'historical' ? 'Historical' : 'Live'}
                      size="small"
                      color={indexBreakdown.tournament_source === 'historical' ? 'warning' : 'success'}
                      sx={{ ml: 0.5, height: 16, fontSize: '0.65rem' }}
                    />
                  )}
                </Typography>
                <Typography variant="body2" fontWeight="bold">
                  {indexBreakdown.tournament_index != null ? indexBreakdown.tournament_index.toFixed(1) : 'N/A'}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {indexBreakdown.tournament_index != null
                      ? ` × ${(indexBreakdown.tournament_weight * 100).toFixed(0)}% (${indexBreakdown.tournament_count} rounds)`
                      : ' (no data)'}
                  </Typography>
                </Typography>
              </Box>
              <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
              <Box>
                <Typography variant="caption" color="text.secondary">Combined Index</Typography>
                <Typography variant="body2" fontWeight="bold" color="primary">
                  {indexBreakdown.stored_index != null ? indexBreakdown.stored_index.toFixed(1) : 'N/A'}
                </Typography>
              </Box>
            </Stack>
          )}

          {/* Match Play Rounds (collapsible) */}
          {matchPlayCard.length > 0 && (
            <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
              <Box
                onClick={() => setMatchPlayExpanded(!matchPlayExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: matchPlayExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Match Play Rounds
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {matchPlayExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!matchPlayExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {matchPlayCard.length} round{matchPlayCard.length !== 1 ? 's' : ''} · Click to expand
                </Typography>
              )}

              {matchPlayExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    Best 8 differentials highlighted. Orange border = adjusted score.
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {matchPlayCard.slice(0, 20).concat(Array.from({ length: Math.max(0, 20 - matchPlayCard.length) }, () => ({ differential: null, gross_total: null, adjusted_gross_total: null, tee_name: null, round_date: null }))).map((row, idx) => {
                      const isEmpty = row.differential == null;
                      const diffs = matchPlayCard
                        .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
                        .sort((a, b) => a.d - b.d)
                        .slice(0, 8)
                        .map((x) => x.i);
                      const isUsed = !isEmpty && diffs.includes(idx);
                      const wasAdjusted = !isEmpty && row.gross_total != null && row.adjusted_gross_total != null && row.gross_total !== row.adjusted_gross_total;

                      return (
                        <Box
                          key={idx}
                          sx={{
                            border: '1px solid',
                            borderColor: wasAdjusted ? 'warning.main' : 'divider',
                            borderRadius: 1,
                            p: 0.75,
                            textAlign: 'center',
                            backgroundColor: isEmpty ? 'grey.100' : isUsed ? 'success.light' : 'background.paper',
                            minHeight: 80,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                          }}
                        >
                          {isEmpty ? (
                            <Typography variant="caption" color="text.disabled">—</Typography>
                          ) : (
                            <>
                              <Typography variant="body2" fontWeight="bold" color={isUsed ? 'success.dark' : 'text.primary'}>
                                {row.differential?.toFixed(1)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {row.gross_total ? `G${row.gross_total}` : ''}
                              </Typography>
                              {wasAdjusted && (
                                <Typography variant="caption" color="warning.main" noWrap>
                                  A{row.adjusted_gross_total}
                                </Typography>
                              )}
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {row.tee_name || ''}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                                {row.round_date ? format(parseDateLocal(row.round_date)!, 'M/d/yy') : ''}
                              </Typography>
                            </>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
            </Box>
          )}

          {/* Tournament Rounds Table (collapsible) */}
          <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
            {tournamentCard.length === 0 ? (
              <Typography variant="caption" color="text.secondary">No tournament rounds recorded</Typography>
            ) : (
            <Box>
              <Box
                onClick={() => setTournamentExpanded(!tournamentExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: tournamentExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Tournament Rounds
                  {indexBreakdown?.tournament_source === 'historical' && (
                    <Chip label="Historical" size="small" color="warning" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                  )}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {tournamentExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!tournamentExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {tournamentCard.filter(r => r.is_used).length} of {tournamentCard.length} round{tournamentCard.length !== 1 ? 's' : ''} used in index · Click to expand
                </Typography>
              )}

              {tournamentExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    {tournamentCard.filter(r => r.is_used).length} of {tournamentCard.length} rounds used in index (best highlighted).{' '}
                    {indexBreakdown?.tournament_source === 'historical' ? 'Historical rounds shown in chronological order.' : ''}
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {tournamentCard.map((row, idx) => (
                      <Box
                        key={`t-${row.row_id}-${idx}`}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          p: 0.75,
                          textAlign: 'center',
                          backgroundColor: row.is_used ? 'success.light' : 'background.paper',
                          minHeight: 80,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        <Typography variant="body2" fontWeight="bold" color={row.is_used ? 'success.dark' : 'text.primary'}>
                          {row.differential_9h?.toFixed(1)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          G{row.gross_score}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {row.rating}/{row.slope}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                          {row.source === 'historical' ? row.course_nickname : row.tournament_name?.substring(0, 10)}
                        </Typography>
                        {row.round_date && row.source !== 'historical' && (
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                            {format(new Date(row.round_date), 'M/d/yy')}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          )}
          </Box>
        </Paper>
      )}

      {/* Password Change — own profile only */}
      {isOwnProfile && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom>Change Password</Typography>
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
            <Box sx={{ mt: 2 }}>
              <Button type="submit" variant="contained" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </Box>
          </Box>
        </Paper>
      )}

      {/* Delete Account — own profile only */}
      {isOwnProfile && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom color="error">Danger Zone</Typography>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Deleting your account will remove your authentication but preserve your player data.
          </Typography>
          <Button variant="outlined" color="error" onClick={() => setDeleteAccountDialog(true)}>
            Delete Account
          </Button>
        </Paper>
      )}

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
          <Button onClick={handleDeleteAccount} color="error" disabled={deletingAccount}>
            {deletingAccount ? 'Deleting...' : 'Delete Account'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={() => setNotification({ ...notification, open: false })}
      >
        <Alert onClose={() => setNotification({ ...notification, open: false })} severity={notification.severity} sx={{ width: '100%' }}>
          {notification.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default PlayerDetails;
