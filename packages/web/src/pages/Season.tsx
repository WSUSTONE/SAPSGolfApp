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
import { CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useLeague } from '../contexts/LeagueContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean | null;
}

interface SeasonSignup {
  signup_id: string;
  player_id: string;
  player_name: string;
  signed_up_at: string;
  paid_in_full: boolean;
}

interface PlayerSignup {
  id: string;
  player_id: string;
  season_id: string;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
}

const Season = () => {
  const { user, player, isLinked } = useAuth();
  const { pages } = useLeague();
  const supabase = useSupabase();
  const log = useDebugLogger('seasons', 'SeasonPage');
  const rpc = useCallback(
    <T,>(fn: string, params?: Record<string, unknown>) =>
      (supabase as unknown as { rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: T | null; error: unknown }> }).rpc(
        fn,
        params ?? {}
      ),
    [supabase]
  );

  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [signups, setSignups] = useState<SeasonSignup[]>([]);
  const [playerSignup, setPlayerSignup] = useState<PlayerSignup | null>(null);
  const [loading, setLoading] = useState(true);
  const [signupsLoading, setSignupsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');

  const selectedSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId),
    [seasons, selectedSeasonId]
  );

  const filteredSignups = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return signups;
    return signups.filter((s) => (s.player_name || '').toLowerCase().includes(q));
  }, [signups, rosterSearch]);

  // Fetch seasons on mount
  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        setLoading(true);
        const currentDate = new Date().toISOString().split('T')[0];

        const { data, error: fetchError } = await supabase
          .from('seasons')
          .select('id, name, start_date, end_date, is_active')
          .eq('is_active', true)
          .gte('start_date', currentDate)
          .order('start_date', { ascending: true });

        if (fetchError) throw fetchError;

        setSeasons(data || []);

        // Default to active season or first in list
        if (data && data.length > 0) {
          setSelectedSeasonId(data[0].id);
        }
      } catch (err: any) {
        log('Error fetching seasons:', err);
        setError(err.message || 'Failed to load seasons');
      } finally {
        setLoading(false);
      }
    };

    fetchSeasons();
  }, [supabase]);

  // Fetch signups when season changes
  useEffect(() => {
    if (!selectedSeasonId) return;

    const fetchSignups = async () => {
      try {
        setSignupsLoading(true);
        setError(null);
        setPlayerSignup(null);

        // Get all signups for this season
        const { data: signupsData, error: signupsError } = await rpc<SeasonSignup[]>('get_season_signups', {
          p_season_id: selectedSeasonId,
        });

        if (signupsError) {
          throw signupsError;
        }
        setSignups(Array.isArray(signupsData) ? signupsData : []);

        // Check if current player is signed up
        if (user && isLinked) {
          const { data: playerSignupData, error: playerSignupError } = await rpc<PlayerSignup>(
            'get_player_season_signup',
            {
              p_season_id: selectedSeasonId,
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
              maybeSignup.season_id === selectedSeasonId &&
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
  }, [selectedSeasonId, supabase, user, isLinked]);

  const handleSignUp = useCallback(async () => {
    if (!selectedSeasonId || !rulesAccepted) return;

    try {
      setSubmitting(true);
      setError(null);

      const { data, error: signupError } = await rpc<PlayerSignup>('sign_up_for_season', { p_season_id: selectedSeasonId });

      if (signupError) throw signupError;

      const playerSignupEntry =
        data && typeof data === 'object' && 'season_id' in data ? (data as PlayerSignup) : null;
      setPlayerSignup(playerSignupEntry);
      setRulesAccepted(false);

      // Refresh signups list
      const { data: refreshedSignups } = await rpc<SeasonSignup[]>('get_season_signups', {
        p_season_id: selectedSeasonId,
      });
      const refreshedList = Array.isArray(refreshedSignups) ? (refreshedSignups as SeasonSignup[]) : [];
      setSignups(refreshedList);
    } catch (err: any) {
      log('Error signing up:', err);
      setError(err.message || 'Failed to sign up for season');
    } finally {
      setSubmitting(false);
    }
  }, [selectedSeasonId, rulesAccepted, supabase]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  if (seasons.length === 0) {
    return (
      <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
        <Typography
          variant="h4"
          gutterBottom
          sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
        >
          Season Signup
        </Typography>
        <Alert severity="info">
          No active seasons are currently available for signup. Please check back later.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography
        variant="h4"
        gutterBottom
        sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
      >
        Season Signup
      </Typography>

      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <FormControl fullWidth size="small">
          <InputLabel id="season-select-label">Season</InputLabel>
          <Select
            labelId="season-select-label"
            value={selectedSeasonId}
            label="Season"
            onChange={(e) => setSelectedSeasonId(e.target.value)}
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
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
            You’re all set for {selectedSeason?.name || 'this season'}
          </Typography>
          <Alert severity="success" icon={<CheckCircleIcon />}>
            You signed up on{' '}
            <strong>{new Date(playerSignup.signed_up_at).toLocaleDateString()}</strong>.
            We’ll keep you posted with any next steps.
          </Alert>
        </Paper>
      ) : (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" gutterBottom>
            Sign Up for {selectedSeason?.name || 'Season'}
          </Typography>

          {user && isLinked ? (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                By signing up, you agree to follow the league rules and guidelines for the
                upcoming season.{pages.rulesAndBylaws && (<>{' '}Please review the{' '}
                <a href="/rulesandbylaws" target="_blank" rel="noopener noreferrer">
                  Rules & Bylaws
                </a>{' '}
                and{' '}
                <a href="/code-of-conduct" target="_blank" rel="noopener noreferrer">
                  Code of Conduct
                </a>{' '}
                before proceeding.</>)}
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
                >
                  {submitting ? (
                    <CircularProgress size={24} color="inherit" />
                  ) : (
                    `Sign Up for ${selectedSeason?.name || 'Season'}`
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
              to sign up for this season.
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
          }}
        >
          <Typography variant="h6">
            Players Signed Up
            <Chip
              label={filteredSignups.length}
              size="small"
              color="primary"
              sx={{ ml: 1 }}
            />
          </Typography>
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
                  secondary={`Signed up ${new Date(
                    signup.signed_up_at
                  ).toLocaleDateString()}`}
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

export default Season;
