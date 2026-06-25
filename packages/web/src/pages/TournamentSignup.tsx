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
  TextField,
  Grid,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  EmojiEvents as TournamentIcon,
  ExitToApp as WithdrawIcon,
  ThumbDown as DeclineIcon,
  Refresh as UndeclineIcon,
  ArrowBack as ArrowBackIcon,
  CalendarMonth as CalendarIcon,
  Place as PlaceIcon,
  Group as GroupIcon,
} from '@mui/icons-material';
import { parseDateLocal } from '@saps-golf/core';
import { useAuth } from '../contexts/AuthContext';
import { useLeague } from '../contexts/LeagueContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import MainHero from '../components/common/MainHero';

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
  player_index: number | null;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
  notes: string | null;
}

interface TournamentDeclineRow {
  decline_id: string;
  player_id: string;
  player_name: string;
  declined_at: string;
  reason: string | null;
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

interface PlayerDecline {
  id: string;
  player_id: string;
  tournament_id: string;
  declined_at: string;
  reason: string | null;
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
  const [declinesList, setDeclinesList] = useState<TournamentDeclineRow[]>([]);
  const [playerSignup, setPlayerSignup] = useState<PlayerSignup | null>(null);
  const [playerDecline, setPlayerDecline] = useState<PlayerDecline | null>(null);
  const [loading, setLoading] = useState(true);
  const [signupsLoading, setSignupsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawConfirm, setWithdrawConfirm] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  // Per-tournament summary shown on the picker cards.
  const [myStatusByTournament, setMyStatusByTournament] = useState<Record<string, 'signed_up' | 'declined'>>({});
  const [signupCountByTournament, setSignupCountByTournament] = useState<Record<string, number>>({});

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId),
    [tournaments, selectedTournamentId]
  );

  const filteredSignups = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return signups;
    return signups.filter((s) => (s.player_name || '').toLowerCase().includes(q));
  }, [signups, rosterSearch]);

  const filteredDeclines = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return declinesList;
    return declinesList.filter((d) => (d.player_name || '').toLowerCase().includes(q));
  }, [declinesList, rosterSearch]);

  // Across-all-tournaments status + counts for the picker cards.
  // Refetches when the tournament list changes, when the player changes,
  // or whenever the detail view writes (we re-trigger by clearing/setting
  // selectedTournamentId — see the back link handler).
  useEffect(() => {
    if (tournaments.length === 0) {
      setMyStatusByTournament({});
      setSignupCountByTournament({});
      return;
    }
    const ids = tournaments.map((t) => t.id);
    let cancelled = false;
    const load = async () => {
      try {
        const signupsQuery = supabase
          .from('tournament_signups')
          .select('tournament_id, player_id')
          .in('tournament_id', ids);
        const declinesQuery = supabase
          .from('tournament_declines')
          .select('tournament_id, player_id')
          .in('tournament_id', ids);

        const [signupsRes, declinesRes] = await Promise.all([signupsQuery, declinesQuery]);

        if (cancelled) return;

        const counts: Record<string, number> = {};
        for (const id of ids) counts[id] = 0;
        for (const row of (signupsRes.data ?? []) as any[]) {
          counts[row.tournament_id] = (counts[row.tournament_id] ?? 0) + 1;
        }
        setSignupCountByTournament(counts);

        if (player?.id) {
          const status: Record<string, 'signed_up' | 'declined'> = {};
          for (const row of (signupsRes.data ?? []) as any[]) {
            if (row.player_id === player.id) status[row.tournament_id] = 'signed_up';
          }
          for (const row of (declinesRes.data ?? []) as any[]) {
            if (row.player_id === player.id) status[row.tournament_id] = 'declined';
          }
          setMyStatusByTournament(status);
        } else {
          setMyStatusByTournament({});
        }
      } catch (err) {
        log('Error fetching tournament summaries:', err);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [tournaments, player?.id, supabase, selectedTournamentId]);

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
        // No auto-select — the player picks a tournament card explicitly.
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

        // Get all signups + declines for this tournament
        const [
          { data: signupsData, error: signupsError },
          { data: declinesData, error: declinesError },
        ] = await Promise.all([
          rpc<TournamentSignup[]>('get_tournament_signups', {
            p_tournament_id: selectedTournamentId,
          }),
          rpc<TournamentDeclineRow[]>('get_tournament_declines', {
            p_tournament_id: selectedTournamentId,
          }),
        ]);

        if (signupsError) throw signupsError;
        setSignups(Array.isArray(signupsData) ? signupsData : []);
        if (declinesError) {
          log('Error fetching declines:', declinesError);
          setDeclinesList([]);
        } else {
          setDeclinesList(Array.isArray(declinesData) ? declinesData : []);
        }

        // Check if current player is signed up or has declined
        if (user && isLinked) {
          const [
            { data: playerSignupData, error: playerSignupError },
            { data: playerDeclineData, error: playerDeclineError },
          ] = await Promise.all([
            rpc<PlayerSignup>('get_player_tournament_signup', {
              p_tournament_id: selectedTournamentId,
            }),
            rpc<PlayerDecline>('get_player_tournament_decline', {
              p_tournament_id: selectedTournamentId,
            }),
          ]);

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

          if (playerDeclineError) {
            log('Error checking player decline:', playerDeclineError);
            setPlayerDecline(null);
          } else {
            const maybeDecline = playerDeclineData as any;
            const isValidDecline =
              !!maybeDecline &&
              typeof maybeDecline === 'object' &&
              maybeDecline.tournament_id === selectedTournamentId;
            setPlayerDecline(isValidDecline ? (maybeDecline as PlayerDecline) : null);
          }
        } else {
          setPlayerSignup(null);
          setPlayerDecline(null);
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

      // Signing up clears any prior decline server-side
      setPlayerDecline(null);

      // Refresh signups, declines, and registration status
      const [
        { data: refreshedSignups },
        { data: refreshedDeclines },
        { data: refreshedStatus },
      ] = await Promise.all([
        rpc<TournamentSignup[]>('get_tournament_signups', {
          p_tournament_id: selectedTournamentId,
        }),
        rpc<TournamentDeclineRow[]>('get_tournament_declines', {
          p_tournament_id: selectedTournamentId,
        }),
        rpc<RegistrationStatus>('get_tournament_registration_status', {
          p_tournament_id: selectedTournamentId,
        }),
      ]);

      if (refreshedSignups) {
        setSignups(Array.isArray(refreshedSignups) ? refreshedSignups : []);
      }
      if (refreshedDeclines) {
        setDeclinesList(Array.isArray(refreshedDeclines) ? refreshedDeclines : []);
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

  const handleDecline = useCallback(async () => {
    if (!selectedTournamentId) return;
    try {
      setDeclining(true);
      setError(null);

      const { data, error: declineError } = await rpc<{ id: string; declined_at: string }>(
        'decline_tournament',
        { p_tournament_id: selectedTournamentId, p_reason: null }
      );

      if (declineError) throw declineError;

      if (data && typeof data === 'object' && 'declined_at' in data) {
        setPlayerDecline({
          id: data.id,
          player_id: player?.id || '',
          tournament_id: selectedTournamentId,
          declined_at: data.declined_at,
          reason: null,
        });
      }
      // Declining clears any signup server-side; reflect that locally.
      setPlayerSignup(null);

      const [{ data: refreshedSignups }, { data: refreshedDeclines }] = await Promise.all([
        rpc<TournamentSignup[]>('get_tournament_signups', {
          p_tournament_id: selectedTournamentId,
        }),
        rpc<TournamentDeclineRow[]>('get_tournament_declines', {
          p_tournament_id: selectedTournamentId,
        }),
      ]);
      if (refreshedSignups) {
        setSignups(Array.isArray(refreshedSignups) ? refreshedSignups : []);
      }
      if (refreshedDeclines) {
        setDeclinesList(Array.isArray(refreshedDeclines) ? refreshedDeclines : []);
      }
    } catch (err: any) {
      log('Error declining:', err);
      setError(err.message || 'Failed to decline tournament');
    } finally {
      setDeclining(false);
    }
  }, [selectedTournamentId, player?.id, rpc, log]);

  const handleUndecline = useCallback(async () => {
    if (!selectedTournamentId) return;
    try {
      setDeclining(true);
      setError(null);

      const { error: undeclineError } = await rpc('undecline_tournament', {
        p_tournament_id: selectedTournamentId,
      });

      if (undeclineError) throw undeclineError;

      setPlayerDecline(null);

      const { data: refreshedDeclines } = await rpc<TournamentDeclineRow[]>(
        'get_tournament_declines',
        { p_tournament_id: selectedTournamentId }
      );
      if (refreshedDeclines) {
        setDeclinesList(Array.isArray(refreshedDeclines) ? refreshedDeclines : []);
      }
    } catch (err: any) {
      log('Error undeclining:', err);
      setError(err.message || 'Failed to undecline tournament');
    } finally {
      setDeclining(false);
    }
  }, [selectedTournamentId, rpc, log]);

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
      <MainHero title="Tournament Signup" subtitle="Sign up or decline upcoming tournaments" />

      {/* Picker view — show tournament cards when nothing's selected yet */}
      {!selectedTournamentId ? (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Tap a tournament below to sign up or decline. You'll see your current status on each card.
          </Typography>
          {tournaments.length === 0 ? (
            <Alert severity="info">No tournaments are open for signup right now.</Alert>
          ) : (
            <Grid container spacing={2}>
              {tournaments.map((t) => {
                const status = myStatusByTournament[t.id];
                const count = signupCountByTournament[t.id] ?? 0;
                const cap = t.max_participants;
                const daysLeft = t.registration_deadline
                  ? Math.ceil(
                      (new Date(t.registration_deadline).getTime() - Date.now()) /
                        (1000 * 60 * 60 * 24)
                    )
                  : null;
                return (
                  <Grid item xs={12} sm={6} md={4} key={t.id}>
                    <Paper
                      onClick={() => setSelectedTournamentId(t.id)}
                      sx={{
                        p: 2,
                        cursor: 'pointer',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                        transition: 'box-shadow 120ms, transform 120ms',
                        '&:hover': {
                          boxShadow: 6,
                          transform: 'translateY(-2px)',
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                        <Typography variant="h6" sx={{ flex: 1, lineHeight: 1.25 }}>
                          {t.name}
                        </Typography>
                        {status === 'signed_up' && (
                          <Chip
                            label="You're in"
                            color="success"
                            size="small"
                            icon={<CheckCircleIcon />}
                          />
                        )}
                        {status === 'declined' && (
                          <Chip label="You declined" size="small" variant="outlined" />
                        )}
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary' }}>
                        <CalendarIcon fontSize="small" />
                        <Typography variant="body2">
                          {formatDate(t.start_date)} – {formatDate(t.end_date)}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary' }}>
                        <GroupIcon fontSize="small" />
                        <Typography variant="body2">
                          {count} signed up{cap ? ` / ${cap}` : ''}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 'auto', pt: 1 }}>
                        {t.entry_fee !== null && t.entry_fee > 0 && (
                          <Chip
                            label={`${formatCurrency(t.entry_fee)} entry`}
                            size="small"
                            variant="outlined"
                          />
                        )}
                        {daysLeft !== null && (
                          <Chip
                            label={
                              daysLeft <= 0
                                ? 'Deadline today'
                                : daysLeft === 1
                                ? '1 day to sign up'
                                : `${daysLeft} days to sign up`
                            }
                            size="small"
                            color={daysLeft <= 3 ? 'warning' : 'default'}
                            variant="outlined"
                          />
                        )}
                      </Box>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Box>
      ) : (
        <>
          {/* Detail view header — back link + tournament info */}
          <Box sx={{ mb: { xs: 2, sm: 3 } }}>
            <Button
              startIcon={<ArrowBackIcon />}
              size="small"
              onClick={() => setSelectedTournamentId('')}
              sx={{ mb: 1 }}
            >
              All tournaments
            </Button>
            <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="h6">{selectedTournament?.name}</Typography>
              {selectedTournament?.description && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1 }}>
                  {selectedTournament.description}
                </Typography>
              )}
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
                {selectedTournament && (
                  <Chip
                    icon={<CalendarIcon />}
                    label={`${formatDate(selectedTournament.start_date)} – ${formatDate(selectedTournament.end_date)}`}
                    size="small"
                    variant="outlined"
                  />
                )}
                {selectedTournament?.entry_fee !== null && selectedTournament?.entry_fee !== undefined && (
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
            </Paper>
          </Box>
        </>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Detail-view content — only shown when a tournament is selected */}
      {selectedTournamentId && (<>

      {/* Signup Section */}
      {playerDecline ? (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" gutterBottom>
            <DeclineIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
            You declined {selectedTournament?.name || 'this tournament'}
          </Typography>
          <Alert severity="info">
            You declined on <strong>{new Date(playerDecline.declined_at).toLocaleDateString()}</strong>.
            Admins won't keep prompting you to sign up. Change your mind any time before the registration deadline.
          </Alert>
          <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<UndeclineIcon />}
              onClick={handleUndecline}
              disabled={declining}
            >
              {declining ? <CircularProgress size={18} color="inherit" /> : 'Change my mind'}
            </Button>
          </Box>
        </Paper>
      ) : playerSignup ? (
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

              <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSignUp}
                  disabled={!rulesAccepted || submitting || declining}
                  startIcon={<TournamentIcon />}
                >
                  {submitting ? (
                    <CircularProgress size={24} color="inherit" />
                  ) : (
                    `Sign Up for ${selectedTournament?.name || 'Tournament'}`
                  )}
                </Button>
                <Typography variant="body2" color="text.secondary" sx={{ mx: 1 }}>
                  or
                </Typography>
                <Button
                  variant="outlined"
                  color="inherit"
                  onClick={handleDecline}
                  disabled={submitting || declining}
                  startIcon={<DeclineIcon />}
                >
                  {declining ? <CircularProgress size={20} color="inherit" /> : 'Not this one'}
                </Button>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Declining stops the admin reminders for this tournament. You can change your mind any time.
              </Typography>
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
            Players
            <Chip
              label={`${filteredSignups.length} in${registrationStatus?.max_participants ? `/${registrationStatus.max_participants}` : ''}`}
              size="small"
              color="primary"
              sx={{ ml: 1 }}
            />
            {filteredDeclines.length > 0 && (
              <Chip
                label={`${filteredDeclines.length} declined`}
                size="small"
                variant="outlined"
                sx={{ ml: 1 }}
              />
            )}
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
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                In ({filteredSignups.length})
              </Typography>
              {filteredSignups.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {rosterSearch.trim()
                    ? 'No matches.'
                    : 'No one has signed up yet. Be the first!'}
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
            </Grid>

            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Declined ({filteredDeclines.length})
              </Typography>
              {filteredDeclines.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {rosterSearch.trim() ? 'No matches.' : 'No one has declined.'}
                </Typography>
              ) : (
                <List dense disablePadding>
                  {filteredDeclines.map((decline, index) => (
                    <ListItem
                      key={decline.decline_id}
                      sx={{
                        py: 1,
                        px: 0,
                        borderBottom:
                          index < filteredDeclines.length - 1 ? '1px solid' : 'none',
                        borderColor: 'divider',
                      }}
                    >
                      <ListItemText
                        primary={decline.player_name}
                        secondary={`Declined ${new Date(decline.declined_at).toLocaleDateString()}`}
                        primaryTypographyProps={{
                          fontWeight: player?.id === decline.player_id ? 'bold' : 'normal',
                          color: 'text.secondary',
                        }}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </Grid>
          </Grid>
        )}
      </Paper>

      </>)}
    </Box>
  );
};

export default TournamentSignup;
