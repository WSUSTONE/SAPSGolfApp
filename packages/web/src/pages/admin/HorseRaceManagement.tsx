import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Paper,
  Typography,
  Button,
  Tabs,
  Tab,
  CircularProgress,
  Alert,
  IconButton,
  Grid,
  Card,
  CardContent,
  CardActions,
  Chip,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import GroupIcon from '@mui/icons-material/Group';
import { useSupabase } from '../../contexts/SupabaseContext';
import { Tournament, TournamentPlayer, TournamentTeam, TournamentRound } from '@saps-golf/core';

import HorseRaceTeamsTab from './horse-race/HorseRaceTeamsTab';
import HorseRaceRoundsTab from './horse-race/HorseRaceRoundsTab';
import HorseRaceScoringTab from './horse-race/HorseRaceScoringTab';
import TournamentSignupsTab from '../../components/tournament/TournamentSignupsTab';

interface TabPanelProps {
  children?: React.ReactNode;
  value: number;
  index: number;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => (
  <div role="tabpanel" hidden={value !== index} style={{ paddingTop: 16 }}>
    {value === index && children}
  </div>
);

const HorseRaceManagement: React.FC = () => {
  const { id: tournamentId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [rounds, setRounds] = useState<TournamentRound[]>([]);
  const [roundTeams, setRoundTeams] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [tabValue, setTabValue] = useState(0);

  const fetchAll = useCallback(async () => {
    if (!tournamentId) return;
    setLoading(true);
    setError(null);
    try {
      const [tRes, pRes, teamRes, rRes] = await Promise.all([
        supabase.from('tournaments').select('*').eq('id', tournamentId).single(),
        supabase
          .from('tournament_players')
          .select('*, player:players(*)')
          .eq('tournament_id', tournamentId),
        supabase.from('tournament_teams').select('*').eq('tournament_id', tournamentId),
        supabase
          .from('tournament_rounds')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('session_number', { ascending: true, nullsFirst: false })
          .order('round_number', { ascending: true }),
      ]);

      if (tRes.error) throw tRes.error;
      if (pRes.error) throw pRes.error;
      if (teamRes.error) throw teamRes.error;
      if (rRes.error) throw rRes.error;

      const loadedRounds = (rRes.data || []) as TournamentRound[];
      setTournament(tRes.data as Tournament);
      setPlayers((pRes.data || []) as TournamentPlayer[]);
      setTeams((teamRes.data || []) as TournamentTeam[]);
      setRounds(loadedRounds);

      const roundIds = loadedRounds.map(r => r.id);
      if (roundIds.length > 0) {
        const [rtRes, sRes] = await Promise.all([
          supabase.from('tournament_round_teams').select('*').in('round_id', roundIds),
          supabase.from('horse_race_scores').select('*').in('round_id', roundIds),
        ]);
        if (rtRes.error) throw rtRes.error;
        if (sRes.error) throw sRes.error;
        setRoundTeams(rtRes.data || []);
        setScores(sRes.data || []);
      } else {
        setRoundTeams([]);
        setScores([]);
      }
    } catch (err: unknown) {
      console.error('HorseRaceManagement load failed', err);
      setError(err instanceof Error ? err.message : 'Failed to load horse race data');
    } finally {
      setLoading(false);
    }
  }, [tournamentId, supabase]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, textAlign: 'center' }}>
        <CircularProgress />
      </Container>
    );
  }

  if (error || !tournament) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">{error || 'Tournament not found'}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate(-1)}>
          Back
        </Button>
      </Container>
    );
  }

  if (tournament.format_subtype !== 'horse_race') {
    return (
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="warning">
          This tournament is not a Horse Race ({tournament.format_subtype}). Use the standard tournament
          admin pages instead.
        </Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate(`/admin/tournaments/${tournamentId}`)}>
          Back to Tournament Admin
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 3, mb: 6 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton onClick={() => navigate(`/admin/tournaments/${tournamentId}`)}>
          <ArrowBackIcon />
        </IconButton>
        <Box>
          <Typography variant="h5">{tournament.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            Horse Race Management
          </Typography>
        </Box>
      </Box>

      <Paper>
        <Tabs
          value={tabValue}
          onChange={(_e, v) => setTabValue(v)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Signups" />
          <Tab label="Roster" />
          <Tab label={`Teams (${teams.length})`} />
          <Tab label={`Rounds (${rounds.length})`} />
          <Tab label="Live Scoring" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          <TournamentSignupsTab
            tournamentId={tournament.id}
            entryFee={(tournament as any).entry_fee ?? null}
            isRegistrationOpen={(tournament as any).is_registration_open ?? false}
            maxParticipants={(tournament as any).max_participants ?? null}
          />
        </TabPanel>
        <TabPanel value={tabValue} index={1}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <GroupIcon color="primary" />
                    <Typography variant="h6">Roster</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Add and remove tournament players, set handicap index overrides,
                    and assign players to teams.
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Chip label={`${players.length} players`} size="small" color="primary" />
                    <Chip label={`${teams.length} teams`} size="small" />
                  </Box>
                </CardContent>
                <CardActions>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => navigate(`/admin/tournaments/${tournament.id}/teams`)}
                  >
                    Manage Roster & Teams
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>
        <TabPanel value={tabValue} index={2}>
          <HorseRaceTeamsTab
            tournament={tournament}
            players={players}
            teams={teams}
            onChange={fetchAll}
          />
        </TabPanel>
        <TabPanel value={tabValue} index={3}>
          <HorseRaceRoundsTab
            tournament={tournament}
            teams={teams}
            players={players}
            rounds={rounds}
            roundTeams={roundTeams}
            onChange={fetchAll}
          />
        </TabPanel>
        <TabPanel value={tabValue} index={4}>
          <HorseRaceScoringTab
            tournament={tournament}
            teams={teams}
            players={players}
            rounds={rounds}
            roundTeams={roundTeams}
            scores={scores}
            onChange={fetchAll}
          />
        </TabPanel>
      </Paper>
    </Container>
  );
};

export default HorseRaceManagement;
