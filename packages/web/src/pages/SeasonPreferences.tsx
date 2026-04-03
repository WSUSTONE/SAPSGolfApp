import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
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
  Chip,
  Divider,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  TextField,
  IconButton,
} from '@mui/material';
import {
  Casino as CasinoIcon,
  GolfCourse as GolfCourseIcon,
  CheckCircle as CheckCircleIcon,
  HourglassEmpty as PendingIcon,
  ArrowBack as ArrowBackIcon,
  AccessTime as AccessTimeIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useLeague } from '../contexts/LeagueContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { PlayerTeePreferences } from '../components/player/PlayerTeePreferences';

type TeeTimePreference = 'dont_care' | 'before_4pm' | 'after_4pm' | 'other' | null;

const SeasonPreferences = () => {
  const { features } = useLeague();
  const { user, player, isLinked } = useAuth();
  const supabase = useSupabase();
  const navigate = useNavigate();
  const log = useDebugLogger('core', 'SeasonPreferences');

  // Side games
  const [sideGames, setSideGames] = useState<{
    in_pot_game: boolean;
    in_kp_game: boolean;
    has_paid: boolean;
    amount_paid: number;
  } | null>(null);
  const [activeSeason, setActiveSeason] = useState<{
    id: string;
    name: string;
    pot_game_fee: number;
    kp_game_fee: number;
  } | null>(null);
  const [sideGamesLoading, setSideGamesLoading] = useState(false);
  const [sideGamesSaving, setSideGamesSaving] = useState(false);
  const [enrollConfirm, setEnrollConfirm] = useState<'pot' | 'kp' | null>(null);

  // Tee time preference
  const [teeTimePreference, setTeeTimePreference] = useState<TeeTimePreference>(null);
  const [teeTimePreferenceNote, setTeeTimePreferenceNote] = useState('');
  const [teeTimeSaving, setTeeTimeSaving] = useState(false);
  const [teeTimeLoading, setTeeTimeLoading] = useState(false);

  const [notification, setNotification] = useState({
    open: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning',
  });

  const loadData = useCallback(async () => {
    if (!isLinked || !player?.id) return;

    // Load tee time preference
    setTeeTimeLoading(true);
    try {
      const { data: p } = await (supabase as any)
        .from('players')
        .select('tee_time_preference, tee_time_preference_note')
        .eq('id', player.id)
        .single();
      if (p) {
        setTeeTimePreference(p.tee_time_preference ?? null);
        setTeeTimePreferenceNote(p.tee_time_preference_note ?? '');
      }
    } catch (e) {
      log('Error loading tee time preference', e);
    } finally {
      setTeeTimeLoading(false);
    }

    // Load side games
    if (!features.sideGames) return;
    setSideGamesLoading(true);
    try {
      const { data: season } = await (supabase as any)
        .from('seasons')
        .select('id, name, pot_game_fee, kp_game_fee')
        .eq('is_active', true)
        .single();
      if (season) {
        setActiveSeason({
          id: season.id,
          name: season.name,
          pot_game_fee: season.pot_game_fee ?? 0,
          kp_game_fee: season.kp_game_fee ?? 0,
        });
        const { data: sg } = await (supabase as any)
          .from('player_side_games')
          .select('in_pot_game, in_kp_game, has_paid, amount_paid')
          .eq('player_id', player.id)
          .eq('season_id', season.id)
          .maybeSingle();
        setSideGames(sg ?? { in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 });
      }
    } catch (e) {
      log('Error loading side games', e);
    } finally {
      setSideGamesLoading(false);
    }
  }, [isLinked, player?.id, supabase, features.sideGames]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleEnroll = async (game: 'pot' | 'kp') => {
    if (!player?.id || !activeSeason) return;
    setSideGamesSaving(true);
    try {
      const current = sideGames ?? { in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 };
      const { error } = await (supabase as any).rpc('set_player_side_games', {
        p_player_id: player.id,
        p_season_id: activeSeason.id,
        p_in_pot_game: game === 'pot' ? true : current.in_pot_game,
        p_in_kp_game: game === 'kp' ? true : current.in_kp_game,
        p_has_paid: current.has_paid,
        p_amount_paid: current.amount_paid,
      });
      if (error) throw error;
      setSideGames(prev => ({
        ...(prev ?? { in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 }),
        [game === 'pot' ? 'in_pot_game' : 'in_kp_game']: true,
      }));
      setNotification({
        open: true,
        message: `You're enrolled in the ${game === 'pot' ? 'Pot' : 'KP'} Game! Bring your payment to the next round.`,
        severity: 'success',
      });
    } catch (e: any) {
      setNotification({ open: true, message: e.message || 'Failed to enroll', severity: 'error' });
    } finally {
      setSideGamesSaving(false);
      setEnrollConfirm(null);
    }
  };

  const handleSaveTeeTime = async () => {
    if (!player?.id) return;
    setTeeTimeSaving(true);
    try {
      const { error } = await (supabase as any).rpc('update_own_profile', {
        p_name: null,
        p_phone: null,
        p_date_of_birth: null,
        p_year_joined: null,
        p_discord_handle: null,
        p_tee_time_preference: teeTimePreference,
        p_tee_time_preference_note: teeTimePreference === 'other' ? (teeTimePreferenceNote || null) : null,
      });
      if (error) throw error;
      setNotification({ open: true, message: 'Tee time preference saved.', severity: 'success' });
    } catch (e: any) {
      setNotification({ open: true, message: e.message || 'Failed to save preference', severity: 'error' });
    } finally {
      setTeeTimeSaving(false);
    }
  };

  if (!user || !isLinked || !player?.id) {
    return (
      <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
        <Alert severity="info">
          You need a linked player profile to manage season preferences.{' '}
          <Button size="small" onClick={() => navigate('/settings')}>Go to Settings</Button>
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
        <IconButton onClick={() => navigate('/settings')} size="small">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
          Season Preferences
        </Typography>
      </Box>

      {activeSeason && (
        <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 3, ml: 5 }}>
          {activeSeason.name}
        </Typography>
      )}

      {/* Tee Time Preference */}
      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <AccessTimeIcon color="action" />
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
            Tee Time Preference
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Let the scheduler know when you prefer to play. This helps when building the weekly schedule.
        </Typography>

        {teeTimeLoading ? (
          <CircularProgress size={24} />
        ) : (
          <>
            <FormControl component="fieldset">
              <FormLabel component="legend" sx={{ fontSize: '0.875rem' }}>When do you prefer to tee off?</FormLabel>
              <RadioGroup
                value={teeTimePreference ?? ''}
                onChange={(e) => setTeeTimePreference(e.target.value as TeeTimePreference)}
              >
                <FormControlLabel value="dont_care" control={<Radio />} label="No preference" />
                <FormControlLabel value="before_4pm" control={<Radio />} label="Before 4pm" />
                <FormControlLabel value="after_4pm" control={<Radio />} label="After 4pm" />
                <FormControlLabel value="other" control={<Radio />} label="Other (specify below)" />
              </RadioGroup>
            </FormControl>

            {teeTimePreference === 'other' && (
              <TextField
                fullWidth
                size="small"
                label="Specify your preference"
                value={teeTimePreferenceNote}
                onChange={(e) => setTeeTimePreferenceNote(e.target.value)}
                sx={{ mt: 1.5, maxWidth: 400 }}
                placeholder="e.g., Wednesdays only, not before 5pm"
              />
            )}

            <Box sx={{ mt: 2 }}>
              <Button
                variant="contained"
                size="small"
                startIcon={<SaveIcon />}
                onClick={handleSaveTeeTime}
                disabled={teeTimeSaving}
              >
                {teeTimeSaving ? 'Saving…' : 'Save Preference'}
              </Button>
            </Box>
          </>
        )}
      </Paper>

      {/* Tee Box Selector */}
      {activeSeason?.id && (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <PlayerTeePreferences
            playerId={player.id}
            seasonId={activeSeason.id}
            isAdminView={false}
          />
        </Paper>
      )}

      {/* Side Games Enrollment */}
      {features.sideGames && (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
            Side Games
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Join the pot game and/or KP (Closest to Pin) game for this season. Enrollment is a commitment to pay the fee — bring cash to your next round.
          </Typography>

          {sideGamesLoading ? (
            <CircularProgress size={24} />
          ) : !activeSeason ? (
            <Alert severity="info">No active season found.</Alert>
          ) : (
            <Grid container spacing={2}>
              {/* Pot Game */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ border: 1, borderColor: sideGames?.in_pot_game ? 'success.main' : 'divider', borderRadius: 2, p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <CasinoIcon color={sideGames?.in_pot_game ? 'success' : 'action'} />
                    <Typography variant="subtitle1" fontWeight={600}>Pot Game</Typography>
                    {activeSeason.pot_game_fee > 0 && (
                      <Chip label={`$${activeSeason.pot_game_fee.toFixed(0)}`} size="small" color="primary" variant="outlined" />
                    )}
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    Weekly low gross and low net payouts from the season pot.
                  </Typography>
                  {sideGames?.in_pot_game ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {sideGames.has_paid ? (
                        <Chip icon={<CheckCircleIcon />} label="Enrolled & Paid" color="success" size="small" />
                      ) : (
                        <Chip icon={<PendingIcon />} label="Enrolled — Payment Pending" color="warning" size="small" />
                      )}
                    </Box>
                  ) : (
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<CasinoIcon />}
                      onClick={() => setEnrollConfirm('pot')}
                      disabled={sideGamesSaving}
                    >
                      Join Pot Game
                    </Button>
                  )}
                </Box>
              </Grid>

              {/* KP Game */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ border: 1, borderColor: sideGames?.in_kp_game ? 'success.main' : 'divider', borderRadius: 2, p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <GolfCourseIcon color={sideGames?.in_kp_game ? 'success' : 'action'} />
                    <Typography variant="subtitle1" fontWeight={600}>KP Game</Typography>
                    {activeSeason.kp_game_fee > 0 && (
                      <Chip label={`$${activeSeason.kp_game_fee.toFixed(0)}`} size="small" color="secondary" variant="outlined" />
                    )}
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    Closest to the pin competition each week.
                  </Typography>
                  {sideGames?.in_kp_game ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {sideGames.has_paid ? (
                        <Chip icon={<CheckCircleIcon />} label="Enrolled & Paid" color="success" size="small" />
                      ) : (
                        <Chip icon={<PendingIcon />} label="Enrolled — Payment Pending" color="warning" size="small" />
                      )}
                    </Box>
                  ) : (
                    <Button
                      variant="contained"
                      color="secondary"
                      size="small"
                      startIcon={<GolfCourseIcon />}
                      onClick={() => setEnrollConfirm('kp')}
                      disabled={sideGamesSaving}
                    >
                      Join KP Game
                    </Button>
                  )}
                </Box>
              </Grid>
            </Grid>
          )}

          <Divider sx={{ mt: 2.5, mb: 1.5 }} />
          <Typography variant="caption" color="text.secondary">
            Contact the board if you need to change your enrollment. Payment is tracked by the admin — once you've paid, your status will update automatically.
          </Typography>
        </Paper>
      )}

      {/* Enroll Confirmation Dialog */}
      <Dialog open={enrollConfirm !== null} onClose={() => setEnrollConfirm(null)}>
        <DialogTitle>
          Join {enrollConfirm === 'pot' ? 'Pot Game' : 'KP Game'}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {enrollConfirm === 'pot'
              ? `You're committing to the Pot Game for ${activeSeason?.name ?? 'this season'}${activeSeason?.pot_game_fee ? ` — $${activeSeason.pot_game_fee.toFixed(0)} due at your next round` : ''}.`
              : `You're committing to the KP Game for ${activeSeason?.name ?? 'this season'}${activeSeason?.kp_game_fee ? ` — $${activeSeason.kp_game_fee.toFixed(0)} due at your next round` : ''}.`
            }
            {' '}Enrollment cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEnrollConfirm(null)} disabled={sideGamesSaving}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => enrollConfirm && handleEnroll(enrollConfirm)}
            disabled={sideGamesSaving}
          >
            {sideGamesSaving ? 'Enrolling…' : "Yes, I'm In"}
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

export default SeasonPreferences;
