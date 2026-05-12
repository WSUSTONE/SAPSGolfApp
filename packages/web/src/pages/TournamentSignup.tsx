import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Alert,
  List,
  ListItem,
  ListItemText,
  Checkbox,
  FormControlLabel,
  Divider,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  EmojiEvents as TournamentIcon,
  ExitToApp as WithdrawIcon,
} from '@mui/icons-material';
import { parseDateLocal } from '@saps-golf/core';
import { useAuth } from '../contexts/AuthContext';
import { useLeague } from '../contexts/LeagueContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

interface Tournament {
  id: string;
  name: string;
  description: string | null;
  start_date: string;
  end_date: string;
  is_registration_open: boolean;
  max_participants: number | null;
  entry_fee: number | null;
  registration_deadline: string | null;
  format_subtype: string;
  course_id: string | null;
}

interface TournamentSignup {
  signup_id: string;
  player_id: string;
  player_name: string;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
}

interface PlayerSignup {
  id: string;
  player_id: string;
  tournament_id: string;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
  payment_method: string | null;
}

interface RegistrationStatus {
  is_registration_open: boolean;
  max_participants: number | null;
  current_signups: number;
  spots_remaining: number | null;
  registration_deadline: string | null;
  is_deadline_passed: boolean;
  entry_fee: number | null;
  days_until_deadline: number | null;
}

const TournamentSignup = () => {
  const { user, player, isLinked } = useAuth();
  const { pages } = useLeague();
  const supabase = useSupabase();
  const log = useDebugLogger('tournaments', 'TournamentSignupPage');
  const rpc = useCallback(
    <T,>(fn: string, params?: Record<string, unknown>) =>
      (supabase as unknown as { rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: T | null; error: unknown }> }).rpc(
        fn,
        params ?? {}
      ),
    [supabase]
  );

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null);
  const [signups, setSignups] = useState<TournamentSignup[]>([]);
  const [playerSignup, setPlayerSignup] = useState<PlayerSignup | null>(null);
  const [loading, setLoading] = useState(true);
  const [signupsLoading, setSignupsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawConfirm, setWithdrawConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId),
    [tournaments, selectedTournamentId]
  );

  const filteredSignups = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return signups;
    return signups.filter((s) => (s.player_name || '').toLowerCase().includes(q));
  }, [signups, rosterSearch]);

  // Fetch tournaments on mount
  useEffect(() => {
    const fetchTournaments = async () => {
      try {
        setLoading(true);
        const currentDate = new Date().toISOString().split('T')[0];

        const { data, error: fetchError } = await supabase
          .from('tournaments')
          .select('id, name, description, start_date, end_date, is_registration_open, max_participants, entry_fee, registration_deadline, format_subtype, course_id')
          .eq('is_registration_open', true)
          .or(`registration_deadline.is.null,registration_deadline.gte.${currentDate}`)
          .order('start_date', { ascending: true });

        if (fetchError) throw fetchError;

        setTournaments(data || []);
        if (data && data.length > 0) {
          setSelectedTournamentId(data[0].id);
        }
      } catch (err: any) {
        log('Error fetching tournaments:', err);
        setError(err.message || 'Failed to load tournaments');
      } finally {
        setLoading(false);
      }
    };

    fetchTournaments();
  }, [supabase]);

  // Fetch signups and registration status when tournament changes
  useEffect(() => {
    if (!selectedTournamentId) return;

    const fetchSignups = async () => {
      try {
        setSignupsLoading(true);
        setError(null);
        setPlayerSignup(null);
        setRegistrationStatus(null);

        // Get registration status
        const { data: statusData, error: statusError } = await rpc<RegistrationStatus>(
          'get_tournament_registration_status',
          { p_tournament_id: selectedTournamentId }
        );

        if (statusError) throw statusError;
        if (statusData) {
          setRegistrationStatus(statusData);
        }

        // Get all signups for this tournament
        const { data: signupsData, error: signupsError } = await rpc<TournamentSignup[]>('get_tournament_signups', {
          p_tournament_id: selectedTournamentId,
        });

        if (signupsError) throw signupsError;
        setSignups(Array.isArray(signupsData) ? signupsData : []);

        // Check if current player is signed up
        if (user && isLinked) {
          const { data: playerSignupData, error: playerSignupError } = await rpc<PlayerSignup>(
            'get_player_tournament_signup',
            {
              p_tournament_id: selectedTournamentId,
            }
          );

          if (playerSignupError) {
            log('Error checking player signup:', playerSignupError);
            setPlayerSignup(null);
          } else {
            const maybeSignup = playerSignupData as any;
            const isValidSignup =
              !!maybeSignup &&
              typeof maybeSignup === 'object' &&
              maybeSignup.tournament_id === selectedTournamentId &&
              !!maybeSignup.signed_up_at;

            setPlayerSignup(isValidSignup ? (maybeSignup as PlayerSignup) : null);
          }
        } else {
          setPlayerSignup(null);
        }
      } catch (err: any) {
        log('Error fetching signups:', err);
        setError(err.message || 'Failed to load signups');
      } finally {
        setSignupsLoading(false);
      }
    };

    fetchSignups();
  }, [selectedTournamentId, supabase, user, isLinked]);

  const handleSignUp = useCallback(async () => {
    if (!selectedTournamentId || !rulesAccepted) return;

    try {
      setSubmitting(true);
      setError(null);

      const { data, error: signupError } = await rpc<{ id: string; signed_up_at: string }>(
        'sign_up_for_tournament',
        { p_tournament_id: selectedTournamentId }
      );

      if (signupError) throw signupError;

      if (data && typeof data === 'object' && 'signed_up_at' in data) {
        setPlayerSignup({
          id: data.id,
          player_id: player?.id || '',
          tournament_id: selectedTournamentId,
          signed_up_at: data.signed_up_at,
          paid_in_full: false,
          amount_paid: 0,
          payment_method: null,
        });
      }
      setRulesAccepted(false);

      // Refresh signups list and registration status
      const [{ data: refreshedSignups }, { data: refreshedStatus }] = await Promise.all([
        rpc<TournamentSignup[]>('get_tournament_signups', {
          p_tournament_id: selectedTournamentId,
        }),
        rpc<RegistrationStatus>('get_tournament_registration_status', {
          p_tournament_id: selectedTournamentId,
        }),
      ]);

      if (refreshedSignups) {
        setSignups(Array.isArray(refreshedSignups) ? refreshedSignups : []);
      }
      if (refreshedStatus) {
        setRegistrationStatus(refreshedStatus);
      }
    } catch (err: any) {
      log('Error signing up:', err);
      setError(err.message || 'Failed to sign up for tournament');
    } finally {
      setSubmitting(false);
    }
  }, [selectedTournamentId, rulesAccepted, supabase, player?.id]);

  const handleWithdraw = useCallback(async () => {
    if (!selectedTournamentId) return;

    try {
      setWithdrawing(true);
      setError(null);

      const { error: withdrawError } = await rpc('withdraw_from_tournament', {
        p_tournament_id: selectedTournamentId,
      });

      if (withdrawError) throw withdrawError;

      setPlayerSignup(null);
      setWithdrawConfirm(false);

      // Refresh the public signups list and registration status
      const [{ data: refreshedSignups }, { data: refreshedStatus }] = await Promise.all([
        rpc<TournamentSignup[]>('get_tournament_signups', {
          p_tournament_id: selectedTournamentId,
        }),
        rpc<RegistrationStatus>('get_tournament_registration_status', {
          p_tournament_id: selectedTournamentId,
        }),
      ]);

      if (refreshedSignups) setSignups(Array.isArray(refreshedSignups) ? refreshedSignups : []);
      if (refreshedStatus) setRegistrationStatus(refreshedStatus);
    } catch (err: any) {
      log('Error withdrawing:', err);
      setError(err.message || 'Failed to withdraw from tournament');
    } finally {
      setWithdrawing(false);
    }
  }, [selectedTournamentId, rpc]);

  const formatCurrency = (amount: number | null) => {
    if (amount === null) return null;
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return null;
    const d = parseDateLocal(dateStr);
    if (!d) return null;
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  if (tournaments.length === 0) {
    return (
      <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
        <Typography
          variant="h4"
          gutterBottom
          sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
        >
          Tournament Signup
        </Typography>
        <Alert severity="info">
          No tournaments are currently open for registration. Please check back later.
        </Alert>
      </Box>
    );
  }

  const isAtCapacity = registrationStatus?.spots_remaining === 0;
  const isDeadlinePassed = registrationStatus?.is_deadline_passed;
  const canSignUp = !isAtCapacity && !isDeadlinePassed && selectedTournament?.is_registration_open;

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography
        variant="h4"
        gutterBottom
        sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
      >
        Tournament Signup
      </Typography>

      {/* Tournament Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <FormControl fullWidth size="small">
          <InputLabel id="tournament-select-label">Tournament</InputLabel>
          <Select
            labelId="tournament-select-label"
            value={selectedTournamentId}
            label="Tournament"
            onChange={(e) => setSelectedTournamentId(e.target.value)}
          >
            {tournaments.map((tournament) => (
              <MenuItem key={tournament.id} value={tournament.id}>
                {tournament.name} ({formatDate(tournament.start_date)} - {formatDate(tournament.end_date)})
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {selectedTournament && (
          <Box sx={{ mt: 2 }}>
            {selectedTournament.description && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {selectedTournament.description}
              </Typography>
            )}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {selectedTournament.entry_fee !== null && (
                <Chip 
                  label={`Entry Fee: ${formatCurrency(selectedTournament.entry_fee)}`} 
                  size="small" 
                  color="primary" 
                  variant="outlined"
                />
              )}
              {registrationStatus && registrationStatus.spots_remaining !== null && (
                <Chip 
                  label={`${registrationStatus.spots_remaining} spots remaining`}
                  size="small" 
                  color={registrationStatus.spots_remaining === 0 ? 'error' : 'success'}
                  variant="outlined"
                />
              )}
              {registrationStatus && registrationStatus.days_until_deadline !== null && (
                <Chip 
                  label={`${registrationStatus.days_until_deadline} days left to register`}
                  size="small" 
                  color={registrationStatus.days_until_deadline <= 3 ? 'warning' : 'default'}
                  variant="outlined"
                />
              )}
            </Box>
          </Box>
        )}
      </Paper>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Signup Section */}
      {playerSignup ? (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" gutterBottom>
            <TournamentIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
            You're all set for {selectedTournament?.name || 'this tournament'}
          </Typography>
          <Alert severity="success" icon={<CheckCircleIcon />}>
            You signed up on{' '}
            <strong>{new Date(playerSignup.signed_up_at).toLocaleDateString()}</strong>.
            {playerSignup.paid_in_full ? (
              <>
                {' '}Your entry fee is <strong>paid in full</strong>.
              </>
            ) : selectedTournament?.entry_fee ? (
              <>
                {' '}Your payment status: <strong>${playerSignup.amount_paid} of {formatCurrency(selectedTournament.entry_fee)}</strong>.
                {' '}Please complete payment before the tournament begins.
              </>
            ) : (
              <> We'll keep you posted with any next steps.</>
            )}
          </Alert>

          <Box sx={{ mt: 2 }}>
            {withdrawConfirm ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="body2" color="text.secondary">
                  Are you sure you want to withdraw your registration?
                </Typography>
                <Button
                  variant="contained"
                  color="error"
                  size="small"
                  onClick={handleWithdraw}
                  disabled={withdrawing}
                >
                  {withdrawing ? <CircularProgress size={18} color="inherit" /> : 'Yes, withdraw'}
                </Button>
                <Button
                  variant="text"
                  size="small"
                  onClick={() => setWithdrawConfirm(false)}
                  disabled={withdrawing}
                >
                  Cancel
                </Button>
              </Box>
            ) : (
              <Button
                variant="text"
                color="error"
                size="small"
                startIcon={<WithdrawIcon />}
                onClick={() => setWithdrawConfirm(true)}
              >
                Withdraw registration
              </Button>
            )}
          </Box>
        </Paper>
      ) : (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" gutterBottom>
            Sign Up for {selectedTournament?.name || 'Tournament'}
          </Typography>

          {!canSignUp ? (
            <Alert severity="warning">
              {isAtCapacity
                ? 'This tournament is at capacity. No more registrations are being accepted.'
                : isDeadlinePassed
                ? 'The registration deadline has passed for this tournament.'
                : 'Registration is currently closed for this tournament.'}
            </Alert>
          ) : user && isLinked ? (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                By signing up, you agree to follow the league rules and guidelines for this tournament.
                {pages.rulesAndBylaws && (
                  <>
                    {' '}Please review the{' '}
                    <a href="/rulesandbylaws" target="_blank" rel="noopener noreferrer">
                      Rules & Bylaws
                    </a>{' '}
                    and{' '}
                    <a href="/code-of-conduct" target="_blank" rel="noopener noreferrer">
                      Code of Conduct
                    </a>{' '}
                    before proceeding.
                  </>
                )}
              </Typography>

              <FormControlLabel
                control={
                  <Checkbox
                    checked={rulesAccepted}
                    onChange={(e) => setRulesAccepted(e.target.checked)}
                    disabled={submitting}
                  />
                }
                label="I have read and agree to the SAPS rules, bylaws, and code of conduct"
              />

              <Box sx={{ mt: 2 }}>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSignUp}
                  disabled={!rulesAccepted || submitting}
                  startIcon={<TournamentIcon />}
                >
                  {submitting ? (
                    <CircularProgress size={24} color="inherit" />
                  ) : (
                    `Sign Up for ${selectedTournament?.name || 'Tournament'}`
                  )}
                </Button>
              </Box>
            </Box>
          ) : (
            <Alert severity="info">
              Please{' '}
              <a href="/login" style={{ fontWeight: 'bold' }}>
                log in
              </a>{' '}
              to sign up for this tournament.
            </Alert>
          )}
        </Paper>
      )}

      {/* Signups List */}
      <Paper sx={{ p: { xs: 2, sm: 3 } }}>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            mb: 2,
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Typography variant="h6">
            Players Signed Up
            <Chip
              label={`${filteredSignups.length}${registrationStatus?.max_participants ? `/${registrationStatus.max_participants}` : ''}`}
              size="small"
              color="primary"
              sx={{ ml: 1 }}
            />
          </Typography>
          {selectedTournament?.registration_deadline && (
            <Chip
              label={`Signup deadline: ${formatDate(selectedTournament.registration_deadline)}`}
              size="small"
              color="info"
              variant="outlined"
            />
          )}
        </Box>

        <TextField
          value={rosterSearch}
          onChange={(e) => setRosterSearch(e.target.value)}
          placeholder="Search players"
          size="small"
          fullWidth
          sx={{ mb: 2 }}
        />

        <Divider sx={{ mb: 2 }} />

        {signupsLoading ? (
          <Box display="flex" justifyContent="center" p={3}>
            <CircularProgress size={32} />
          </Box>
        ) : filteredSignups.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {rosterSearch.trim()
              ? 'No players match your search.'
              : 'No players have signed up yet. Be the first!'}
          </Typography>
        ) : (
          <List dense disablePadding>
            {filteredSignups.map((signup, index) => (
              <ListItem
                key={signup.signup_id}
                sx={{
                  py: 1,
                  px: 0,
                  borderBottom:
                    index < filteredSignups.length - 1 ? '1px solid' : 'none',
                  borderColor: 'divider',
                }}
              >
                <ListItemText
                  primary={signup.player_name}
                  secondary={`Signed up ${new Date(signup.signed_up_at).toLocaleDateString()}`}
                  primaryTypographyProps={{
                    fontWeight: player?.id === signup.player_id ? 'bold' : 'normal',
                  }}
                />
                {signup.paid_in_full && (
                  <Chip label="Paid" size="small" color="success" />
                )}
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
    </Box>
  );
};

export default TournamentSignup;
