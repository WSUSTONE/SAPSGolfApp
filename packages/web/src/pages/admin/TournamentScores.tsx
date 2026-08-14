import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Button,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Snackbar,
  Alert,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  CircularProgress,
  InputAdornment
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Calculate as CalculateIcon,
  Print as PrintIcon,
  Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { IconButton, Tooltip } from '@mui/material';
  import { useSupabase } from '../../contexts/SupabaseContext';
import {
  Tournament,
  TournamentRound,
  TournamentPlayer,
  TournamentTeam,
  TEAM_SCORING_TYPES,
  ScoringTypeRequiresTeams,
  PlayerScore,
} from '@saps-golf/core/types';

// Local implementation of effectiveScoringType to avoid import issues
const effectiveScoringType = (
  round: TournamentRound | null | undefined,
  tournamentScoringType: string | null | undefined,
): string => {
  const override = (round as any)?.scoring_type;
  return (override && String(override).trim() !== '' ? override : tournamentScoringType) ?? 'net';
};

import {
  calculateGrossScore,
  calculateTournamentNetScore,
  calculateSessionHandicaps,
  getScramblePercentages,
  PlayerIndexInput,
  CourseHole,
  TournamentRepository,
  parseDateLocal,
} from '@saps-golf/core';

const TournamentScores = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [maxHandicapCap, setMaxHandicapCap] = useState<number | null>(null);
  const [round, setRound] = useState<TournamentRound | null>(null);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  // Full course handicap per player for an individual round (doubled profile
  // index + slope/rating), from get_round_field_scores — the same value used by
  // the scorecards and standings, so net here matches everywhere else.
  const [courseHcpByPlayer, setCourseHcpByPlayer] = useState<Record<string, number>>({});
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [scores, setScores] = useState<PlayerScore[]>([]);

  const [tabValue, setTabValue] = useState(0);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [confirmCalculateOpen, setConfirmCalculateOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  const supabase = useSupabase();

  // Initialize the tournament repository
  const tournamentRepo = useMemo(() => {
    return new TournamentRepository(supabase);
  }, [supabase]);

  // Resolve the round's effective scoring type (round override, falling back
  // to the tournament's) so an individual round inside a team tournament
  // renders/saves as individual rather than inheriting the team format.
  const effScoringType = effectiveScoringType(round, tournament?.scoring_type);
  const isScramble6 = effScoringType === 'scramble_6';
  const isScrambleTeam = effScoringType === 'scramble_2'
    || effScoringType === 'scramble_4'
    || effScoringType === 'scramble_6';
  const isTeamBased = ScoringTypeRequiresTeams(effScoringType);
  const [scramblePercentages, setScramblePercentages] = useState<number[] | null>(null);
  const displayedHoles = useMemo(() => {
    const totalHoles = round?.num_holes ?? 18;
    if (totalHoles === 9) {
      const roundName = (round?.name || '').toLowerCase();
      const isBackNine = roundName.includes('back');
      return isBackNine ? courseHoles.slice(9, 18) : courseHoles.slice(0, 9);
    }
    return courseHoles.slice(0, totalHoles);
  }, [courseHoles, round?.num_holes, round?.name]);

  const scoresByPlayerId = useMemo(() => {
    const map: Record<string, PlayerScore> = {};
    scores.forEach(s => { map[s.player_id] = s; });
    return map;
  }, [scores]);

  const playersByTeamId = useMemo(() => {
    const map: Record<string, TournamentPlayer[]> = {};
    tournamentPlayers.forEach(p => {
      const teamId = p.team_id ?? '';
      if (!map[teamId]) map[teamId] = [];
      map[teamId].push(p);
    });
    return map;
  }, [tournamentPlayers]);

  // Group players by team for scramble scoring
  const teamGroups = useMemo(() => {
    if (!isScrambleTeam || !teams.length || !tournamentPlayers.length) return [];
    return teams.map(team => {
      const members = playersByTeamId[team.id] ?? [];
      // Sort by handicap index (low to high) for USGA scramble formula
      const sorted = [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
      const representative = sorted[0]; // lowest handicap = "A" player
      // SAPS indexes are 9-hole; double to 18-hole for scramble calculation.
      const playerInputs: PlayerIndexInput[] = sorted.map(p => ({
        playerId: p.player_id,
        name: p.player?.name ?? 'Unknown',
        index: (p.index_override ?? 0) * 2,
      }));
      const handicapResult = calculateSessionHandicaps(playerInputs, {
        format: 'scramble',
        scramblePercentages: scramblePercentages ?? getScramblePercentages(sorted.length),
      });
      return {
        team,
        members: sorted,
        representative,
        teamHandicap: handicapResult.teamHandicap ?? 0,
        playerHandicaps: handicapResult.players,
      };
    });
  }, [isScrambleTeam, teams, tournamentPlayers, scramblePercentages]);
  
  useEffect(() => {
    const fetchTournamentData = async () => {
      if (!tournamentId || !roundId) return;
      
      setLoading(true);
      try {
        // ── Phase 1: tournament + round + config (parallel) ──────────────────
        // These are needed to resolve the round's effective scoring type before
        // deciding what else to fetch.
        const [tournamentData, roundData, indCfgRes] = await Promise.all([
          tournamentRepo.getTournamentById(tournamentId),
          tournamentRepo.getTournamentRoundById(roundId),
          supabase
            .from('tournament_individual_configs' as any)
            .select('max_handicap, scramble_percentages')
            .eq('tournament_id', tournamentId)
            .maybeSingle(),
        ]);
        if (!tournamentData) throw new Error('Tournament not found');
        if (!roundData) throw new Error('Tournament round not found');
        setTournament(tournamentData);
        setRound(roundData);
        setMaxHandicapCap((indCfgRes.data as any)?.max_handicap ?? null);
        setScramblePercentages((indCfgRes.data as any)?.scramble_percentages ?? null);

        // Resolve this round's effective scoring type up front — a round override
        // (e.g. an individual round inside a team tournament) takes precedence
        // over the tournament's scoring_type for every fetch below.
        const roundEffType = effectiveScoringType(roundData, tournamentData.scoring_type);

        // ── Phase 2: players, holes, scores + (team formats) teams (parallel) ──
        // Previously a 4-request waterfall; run them together to cut load time.
        const [playersData, holesData, existingScores, teamsBundle, fieldRes] = await Promise.all([
          tournamentRepo.getTournamentPlayers(tournamentId),
          roundData.course_id
            ? tournamentRepo.getCourseHoles(roundData.course_id)
            : Promise.resolve([] as CourseHole[]),
          tournamentRepo.getTournamentRoundScores(roundId),
          TEAM_SCORING_TYPES.includes(roundEffType)
            ? Promise.all([
                tournamentRepo.getTournamentTeams(tournamentId),
                supabase.from('tournament_round_teams' as any).select('team_id').eq('round_id', roundId),
              ])
            : Promise.resolve(null),
          // The round's field — a lightweight lookup of who's assigned to a
          // playing group this round. (Course handicaps are loaded separately,
          // off the critical path, so this page opens fast.)
          supabase.from('tournament_playing_group_players' as any).select('player_id').eq('round_id', roundId),
        ]);

        setTournamentPlayers(playersData);
        setCourseHoles(holesData);

        // The round's actual field (players assigned to a playing group this round).
        const fieldIds = new Set<string>(
          (((fieldRes as any)?.data) ?? []).map((r: any) => r.player_id as string),
        );

        // Team formats: filter to the teams actually assigned to this round.
        let teamsData: TournamentTeam[] = [];
        if (teamsBundle) {
          const [allTeams, roundTeamRes] = teamsBundle;
          const assignedIds = (((roundTeamRes as any)?.data) ?? []).map((r: any) => r.team_id as string);
          // null = no assignment rows exist → show all teams; array = filter to assigned
          const activeTeams = assignedIds.length > 0
            ? allTeams.filter((t) => assignedIds.includes(t.id))
            : allTeams;
          setTeams(activeTeams);
          teamsData = activeTeams;
        }

        const isScrambleTeamType = roundEffType === 'scramble_2'
          || roundEffType === 'scramble_4'
          || roundEffType === 'scramble_6';
        if (isScrambleTeamType && teamsData.length > 0) {
          // For team scramble: one score slot per team — merge existing scores with placeholders
          // so all teams always appear even if some haven't been scored yet
          const allTeamScores: PlayerScore[] = teamsData.map((team: TournamentTeam) => {
            const teamMembers = playersData.filter(p => p.team_id === team.id);
            const sorted = [...teamMembers].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
            const rep = sorted[0];
            if (!rep) return null;
            return (
              existingScores.find(s => s.player_id === rep.player_id) ?? {
                tournament_id: tournamentId,
                round_id: roundId,
                player_id: rep.player_id,
                team_id: team.id,
                gross_score: null,
                net_score: null,
                hole_scores: {},
                dnf: false,
              }
            );
          }).filter(Boolean) as PlayerScore[];
          setScores(allTeamScores);
        } else if (!TEAM_SCORING_TYPES.includes(roundEffType)) {
          // Individual round: ALWAYS keep every existing score, then add blank rows
          // for field players (playing-group members) who haven't scored yet. This
          // scopes the table to the round's field without ever hiding a saved score.
          const scoredIds = new Set(existingScores.map(s => s.player_id));
          const fieldBlanks: PlayerScore[] = playersData
            .filter(p => p.player_id && fieldIds.has(p.player_id) && !scoredIds.has(p.player_id))
            .map(p => ({
              tournament_id: tournamentId,
              round_id: roundId,
              player_id: p.player_id,
              gross_score: null,
              net_score: null,
              hole_scores: {},
              dnf: false,
            }));
          setScores([...existingScores, ...fieldBlanks]);
        } else if (existingScores.length > 0) {
          // Non-scramble team format with existing scores: keep all saved
          // scores and add blank rows for players on assigned teams who
          // haven't been scored yet (so they still appear for entry).
          const scoredIds = new Set(existingScores.map(s => s.player_id));
          let playersForBlanks = playersData;
          if (teamsData.length > 0) {
            const assignedTeamIds = new Set(teamsData.map(t => t.id));
            playersForBlanks = playersData.filter(p => p.team_id && assignedTeamIds.has(p.team_id));
          }
          const fieldBlanks: PlayerScore[] = playersForBlanks
            .filter(p => p.player_id && !scoredIds.has(p.player_id))
            .map(p => ({
              tournament_id: tournamentId,
              round_id: roundId,
              player_id: p.player_id,
              team_id: p.team_id ?? undefined,
              gross_score: null,
              net_score: null,
              hole_scores: {},
              dnf: false,
            }));
          setScores([...existingScores, ...fieldBlanks]);
        } else {
          // Create a score entry for each player
          const newScores: PlayerScore[] = playersData
            .filter(player => player.player_id)
            .map(player => ({
              tournament_id: tournamentId,
              round_id: roundId,
              player_id: player.player_id,
              gross_score: null,
              net_score: null,
              hole_scores: {},
              dnf: false
            }));
          setScores(newScores);
        }
        
      } catch (error) {
        console.error('Error fetching tournament data:', error);
        showSnackbar('Error loading tournament data', 'error');
      } finally {
        setLoading(false);
      }
    };
    
    fetchTournamentData();
  }, [tournamentId, roundId, tournamentRepo]);

  // Load per-player course handicaps for the individual net calc off the critical
  // path — get_round_field_scores is a heavy read, so it must not block the entry
  // table from rendering. Net uses round(index×2 × slope/113 + (rating−par)),
  // matching the scorecards/standings.
  useEffect(() => {
    if (!round || TEAM_SCORING_TYPES.includes(effectiveScoringType(round, tournament?.scoring_type))) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await (supabase as any).rpc('get_round_field_scores', { p_round_id: roundId });
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const fp of ((data?.players) ?? [])) {
          if (fp?.player_id && fp.course_handicap != null) map[fp.player_id] = Number(fp.course_handicap);
        }
        setCourseHcpByPlayer(map);
      } catch (e) {
        console.error('Error loading course handicaps:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [round, tournament, roundId, supabase]);

  // Warn before leaving with unsaved edits — covers tab close, refresh, and
  // hard navigation (typing a URL / closing the window).
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handlePrintScorecard = () => {
    window.print();
  };

  const getPlayerScore = (playerId: string) => {
    return scoresByPlayerId[playerId] ?? null;
  };

  const updateScoreField = (playerId: string, field: keyof PlayerScore, value: string | number | boolean | null) => {
    setDirty(true);
    setScores(prevScores =>
      prevScores.map(score => 
        score.player_id === playerId 
          ? { ...score, [field]: value }
          : score
      )
    );
  };

  const updateHoleScore = (playerId: string, holeNumber: number, value: string | null) => {
    setDirty(true);
    setScores(prevScores =>
      prevScores.map(score => {
        if (score.player_id === playerId) {
          // Convert empty string to null, otherwise parse as integer
          const scoreValue = value === null || value === '' ? null : parseInt(value, 10);
          const updatedHoleScores = { 
            ...score.hole_scores, 
            [holeNumber]: isNaN(scoreValue as number) ? null : scoreValue 
          };
          
          // Calculate gross score based on hole scores using shared function
          const grossScore = calculateGrossScore(updatedHoleScores);
          
          return { 
            ...score, 
            hole_scores: updatedHoleScores,
            gross_score: grossScore
          };
        }
        return score;
      })
    );
  };

  const calculateNetScores = () => {
    if (isScrambleTeam) {
      // For team scramble: team net = gross - team handicap
      setScores(prevScores =>
        prevScores.map(score => {
          if (!score.gross_score) return score;
          const group = teamGroups.find(g => g.representative?.player_id === score.player_id);
          if (!group) return score;
          const netScore = score.gross_score - group.teamHandicap;
          return { ...score, net_score: netScore };
        })
      );
    } else if (!isTeamBased) {
      // Individual: net = gross − full course handicap, round(index×2 × slope/113
      // + (rating−par)), sourced from get_round_field_scores so it matches the
      // scorecards and standings exactly (uses the player's profile 9-hole index,
      // doubled, unless a tournament index override is set).
      if (Object.keys(courseHcpByPlayer).length === 0) {
        showSnackbar('Handicaps are still loading — try again in a moment', 'error');
        return;
      }
      setScores(prevScores =>
        prevScores.map(score => {
          if (!score.gross_score) return score;
          const hcp = courseHcpByPlayer[score.player_id] ?? 0;
          return { ...score, net_score: score.gross_score - hcp };
        })
      );
    } else {
      // Team stroke formats (best ball / b3o4): existing per-player calc.
      setScores(prevScores =>
        prevScores.map(score => {
          const player = tournamentPlayers.find(p => p.player_id === score.player_id);
          if (!player || !score.gross_score) return score;

          // Use shared function to calculate net score, applying tournament max handicap cap if set
          const netScore = calculateTournamentNetScore(score.gross_score, player.index_override ?? 0, 0.9, maxHandicapCap);

          return { ...score, net_score: netScore };
        })
      );
    }

    setDirty(true);
    showSnackbar('Net scores calculated successfully', 'success');
  };

  const handleSaveScores = async () => {
    if (!tournamentId || !roundId) return;
    
    setSaving(true);
    try {
      // Filter out scores with no data
      const scoresToSave = scores.filter(score => 
        score.gross_score || 
        score.net_score || 
        Object.keys(score.hole_scores).length > 0 ||
        score.dnf
      );
      
      // Use repository to save all scores at once
      const result = await tournamentRepo.savePlayerScores(scoresToSave);
      
      if (result.success) {
        setDirty(false);
        showSnackbar('Scores saved successfully', 'success');
      } else {
        throw result.error;
      }
    } catch (error) {
      console.error('Error saving scores:', error);
      showSnackbar('Error saving scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const showSnackbar = (message: string, _severity: 'success' | 'error') => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  const closeSnackbar = () => {
    setSnackbarOpen(false);
  };

  const getCoursePar = (): number => {
    if (!displayedHoles.length) return 0;
    return displayedHoles.reduce((sum, hole) => sum + hole.par, 0);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament || !round) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament or round not found
        </Typography>
        <Button 
          component={Link} 
          to={tournamentId ? `/admin/tournaments/${tournamentId}/rounds` : '/admin/tournaments'} 
          sx={{ mt: 2 }}
        >
          Back
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Button
            startIcon={<ArrowBackIcon />}
            component={Link}
            to={`/admin/tournaments/${tournamentId}/rounds`}
            sx={{ mr: 2 }}
            onClick={(e: React.MouseEvent) => {
              if (dirty && !window.confirm('You have unsaved scores. Leave without saving?')) {
                e.preventDefault();
              }
            }}
          >
            Back
          </Button>
        </Box>
        <Box>
          {tabValue === 0 && (
            <>
              <Button
                variant="contained"
                color="primary"
                startIcon={<CalculateIcon />}
                onClick={calculateNetScores}
                sx={{ mr: 1 }}
                disabled={saving}
              >
                Calculate Net Scores
              </Button>
              <Button 
                variant="contained" 
                color="primary" 
                startIcon={<PrintIcon />}
                onClick={handlePrintScorecard}
                sx={{ ml: 1 }}
              >
                Print Scores
              </Button>
            </>
          )}
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={handleSaveScores}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Scores'}
          </Button>
        </Box>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Tournament:</strong> {tournament.name}
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Round:</strong> {round.name} ({parseDateLocal(round.date)?.toLocaleDateString() || 'No date'})
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Course:</strong> {round.course?.name || 'N/A'} 
              {displayedHoles.length > 0 && ` (Par ${getCoursePar()})`}
            </Typography>
          </Grid>
        </Grid>
      </Paper>

      <Box sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="score entry tabs">
          <Tab label="Hole-by-Hole Entry" />
          <Tab label="Summary Entry" />
        </Tabs>
      </Box>

      {tabValue === 0 && (
        <Paper elevation={2} sx={{ overflowX: 'auto', backgroundColor: 'background.paper' }}>
          <TableContainer>
            <Table stickyHeader size="small" sx={{ backgroundColor: 'background.paper' }}>
              <TableHead>
                <TableRow sx={{ backgroundColor: 'background.paper' }}>
                  <TableCell sx={{ minWidth: 200, backgroundColor: 'background.paper' }}>{isScrambleTeam ? 'Team' : 'Player'}</TableCell>
                  <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>DNF</TableCell>
                  {displayedHoles.map(hole => (
                    <TableCell
                      key={hole.hole_number}
                      align="center"
                      sx={{
                        minWidth: 60,
                        borderBottom: '1px solid rgba(224, 224, 224, 1)',
                        position: 'relative',
                        backgroundColor: 'background.paper',
                      }}
                    >
                      <Box>
                        <Typography variant="body2">{hole.hole_number}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Par {hole.par}
                        </Typography>
                      </Box>
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ minWidth: 80, backgroundColor: 'background.paper' }}>Total</TableCell>
                  {!isTeamBased && <TableCell align="center" sx={{ minWidth: 60, backgroundColor: 'background.paper' }}>Net</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {isScrambleTeam ? (
                  /* ── Team scramble: one row per team ── */
                  teamGroups.map((group) => {
                    const teamScore = scores.find(s => s.player_id === group.representative?.player_id);
                    if (!teamScore) return null;
                    return (
                      <TableRow key={group.team.id} hover sx={{ backgroundColor: 'background.paper' }}>
                        <TableCell sx={{ backgroundColor: 'background.paper' }}>
                          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                            <Box>
                              <strong>{group.team.name}</strong>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {group.members.map(m => m.player?.name ?? '?').join(', ')}
                              </Typography>
                            </Box>
                            <Tooltip title="Open team scorecard">
                              <IconButton
                                size="small"
                                onClick={() => navigate(`/tournaments/${tournamentId}/rounds/${roundId}/team/${group.team.id}/enter`)}
                              >
                                <VisibilityIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>

                        <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                          <input
                            type="checkbox"
                            checked={teamScore.dnf}
                            onChange={(e) => updateScoreField(
                              group.representative.player_id,
                              'dnf',
                              e.target.checked
                            )}
                            style={{ backgroundColor: 'transparent' }}
                          />
                        </TableCell>

                        {displayedHoles.map(hole => (
                          <TableCell key={hole.hole_number} align="center" sx={{ backgroundColor: 'background.paper' }}>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={teamScore.hole_scores[hole.hole_number] || ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? null : e.target.value;
                                updateHoleScore(group.representative.player_id, hole.hole_number, value);
                              }}
                              disabled={teamScore.dnf}
                              style={{ width: '30px', textAlign: 'center', MozAppearance: 'textfield' as any, backgroundColor: 'transparent' }}
                              className="no-spin-buttons"
                            />
                          </TableCell>
                        ))}

                        <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                          <strong>{teamScore.gross_score || ''}</strong>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : isTeamBased ? (
                  /* ── Team-based: group players by team ── */
                  teams.map((team) => {
                    const teamPlayers = playersByTeamId[team.id] ?? [];
                    if (teamPlayers.length === 0) return null;
                    return (
                      <React.Fragment key={team.id}>
                        <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.03)' }}>
                          <TableCell colSpan={displayedHoles.length + 3} sx={{ fontWeight: 700, py: 0.75, pl: 2, backgroundColor: 'rgba(0,0,0,0.03)' }}>
                            {team.name}
                          </TableCell>
                        </TableRow>
                        {teamPlayers.map((tournamentPlayer) => {
                          const playerScore = getPlayerScore(tournamentPlayer.player_id);
                          if (!playerScore) return null;
                          return (
                            <TableRow key={tournamentPlayer.player_id} hover sx={{ backgroundColor: 'background.paper' }}>
                              <TableCell sx={{ pl: 3, backgroundColor: 'background.paper' }}>
                                {tournamentPlayer.player?.name || 'Unknown Player'}
                                {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    (HCP: {tournamentPlayer.index_override})
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                                <input
                                  type="checkbox"
                                  checked={playerScore.dnf}
                                  onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                                  style={{ backgroundColor: 'transparent' }}
                                />
                              </TableCell>
                              {displayedHoles.map(hole => (
                                <TableCell key={hole.hole_number} align="center" sx={{ backgroundColor: 'background.paper' }}>
                                  <input
                                    type="number"
                                    min={1}
                                    max={20}
                                    value={playerScore.hole_scores[hole.hole_number] || ''}
                                    onChange={(e) => {
                                      const value = e.target.value === '' ? null : e.target.value;
                                      updateHoleScore(tournamentPlayer.player_id, hole.hole_number, value);
                                    }}
                                    disabled={playerScore.dnf}
                                    style={{ width: '30px', textAlign: 'center', MozAppearance: 'textfield' as any, backgroundColor: 'transparent' }}
                                    className="no-spin-buttons"
                                  />
                                </TableCell>
                              ))}
                              <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                                <strong>{playerScore.gross_score || ''}</strong>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                ) : (
                  /* ── Standard: one row per player ── */
                  tournamentPlayers.map((tournamentPlayer) => {
                    const playerScore = getPlayerScore(tournamentPlayer.player_id);
                    if (!playerScore) return null;
                    const courseHcp = courseHcpByPlayer[tournamentPlayer.player_id];
                    return (
                      <TableRow key={tournamentPlayer.player_id} hover sx={{ backgroundColor: 'background.paper' }}>
                        <TableCell sx={{ backgroundColor: 'background.paper' }}>
                          {tournamentPlayer.player?.name || 'Unknown Player'}
                          <Typography variant="caption" color="text.secondary" display="block">
                            HCP: {courseHcp != null ? courseHcp : '…'}
                            {tournamentPlayer.index_override != null && ` (override ${tournamentPlayer.index_override})`}
                          </Typography>
                        </TableCell>
                        <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                          <input
                            type="checkbox"
                            checked={playerScore.dnf}
                            onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                            style={{ backgroundColor: 'transparent' }}
                          />
                        </TableCell>
                        {displayedHoles.map(hole => (
                          <TableCell key={hole.hole_number} align="center" sx={{ backgroundColor: 'background.paper' }}>
                            <TextField
                              variant="standard"
                              type="number"
                              value={playerScore.hole_scores[hole.hole_number] || ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? null : e.target.value;
                                updateHoleScore(tournamentPlayer.player_id, hole.hole_number, value);
                              }}
                              disabled={playerScore.dnf}
                              inputProps={{ min: 1, max: 20, style: { textAlign: 'center', width: '30px', backgroundColor: 'transparent' } }}
                              sx={{
                                '& .MuiInput-root': {
                                  '&:before, &:after': { borderBottom: 'none' },
                                  '&:hover:not(.Mui-disabled):before': { borderBottom: '1px solid rgba(0, 0, 0, 0.42)' },
                                  '&.Mui-focused:after': { borderBottom: '2px solid #1976d2' }
                                },
                                '& input[type=number]': { MozAppearance: 'textfield' },
                                '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                  WebkitAppearance: 'none', margin: 0,
                                },
                              }}
                            />
                          </TableCell>
                        ))}
                        <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                          <strong>{playerScore.gross_score || ''}</strong>
                        </TableCell>
                        <TableCell align="center" sx={{ backgroundColor: 'background.paper' }}>
                          <strong>
                            {playerScore.gross_score != null && courseHcp != null
                              ? playerScore.gross_score - courseHcp
                              : ''}
                          </strong>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {tabValue === 1 && (
        <Paper elevation={2} sx={{ p: 3 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>{isScrambleTeam ? 'Team' : 'Player'}</TableCell>
                  <TableCell align="center">DNF</TableCell>
                  <TableCell align="center">Gross Score</TableCell>
                  {!isScramble6 && (
                    <>
                      <TableCell align="center">Handicap</TableCell>
                      <TableCell align="center">Net Score</TableCell>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {isScrambleTeam ? (
                  /* ── Team scramble summary: one row per team ── */
                  teamGroups.map((group) => {
                    const teamScore = scores.find(s => s.player_id === group.representative?.player_id);
                    if (!teamScore) return null;
                    return (
                      <TableRow key={group.team.id} hover>
                        <TableCell>
                          <strong>{group.team.name}</strong>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {group.members.map(m => m.player?.name ?? '?').join(', ')}
                          </Typography>
                        </TableCell>

                        <TableCell align="center">
                          <input
                            type="checkbox"
                            checked={teamScore.dnf}
                            onChange={(e) => updateScoreField(group.representative.player_id, 'dnf', e.target.checked)}
                          />
                        </TableCell>

                        <TableCell align="center">
                          <TextField
                            variant="standard"
                            type="number"
                            value={teamScore.gross_score || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' ? null : parseInt(e.target.value);
                              updateScoreField(group.representative.player_id, 'gross_score', value);
                            }}
                            disabled={teamScore.dnf}
                            InputProps={{
                              inputProps: { min: 1, style: { textAlign: 'center' } },
                              startAdornment: <InputAdornment position="start">Score:</InputAdornment>,
                            }}
                            sx={{
                              '& input[type=number]': { MozAppearance: 'textfield' },
                              '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                WebkitAppearance: 'none', margin: 0,
                              },
                            }}
                          />
                        </TableCell>

                        {!isScramble6 && (
                          <>
                            <TableCell align="center">{group.teamHandicap}</TableCell>

                            <TableCell align="center">
                              <TextField
                                variant="standard"
                                type="number"
                                value={teamScore.net_score || ''}
                                onChange={(e) => {
                                  const value = e.target.value === '' ? null : parseInt(e.target.value);
                                  updateScoreField(group.representative.player_id, 'net_score', value);
                                }}
                                disabled={teamScore.dnf}
                                InputProps={{
                                  inputProps: { min: 1, style: { textAlign: 'center' } },
                                  startAdornment: <InputAdornment position="start">Net:</InputAdornment>,
                                }}
                                sx={{
                                  '& input[type=number]': { MozAppearance: 'textfield' },
                                  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none', margin: 0,
                                  },
                                }}
                              />
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })
                ) : isTeamBased ? (
                  /* ── Team-based summary: group players by team ── */
                  teams.map((team) => {
                    const teamPlayers = playersByTeamId[team.id] ?? [];
                    if (teamPlayers.length === 0) return null;
                    return (
                      <React.Fragment key={team.id}>
                        <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.04)' }}>
                          <TableCell colSpan={5} sx={{ fontWeight: 700, py: 0.75, pl: 2 }}>
                            {team.name}
                          </TableCell>
                        </TableRow>
                        {teamPlayers.map((tournamentPlayer) => {
                          const playerScore = getPlayerScore(tournamentPlayer.player_id);
                          if (!playerScore) return null;
                          return (
                            <TableRow key={tournamentPlayer.player_id} hover>
                              <TableCell sx={{ pl: 3 }}>
                                {tournamentPlayer.player?.name || 'Unknown Player'}
                              </TableCell>
                              <TableCell align="center">
                                <input
                                  type="checkbox"
                                  checked={playerScore.dnf}
                                  onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                                />
                              </TableCell>
                              <TableCell align="center">
                                <TextField
                                  variant="standard"
                                  type="number"
                                  value={playerScore.gross_score || ''}
                                  onChange={(e) => {
                                    const value = e.target.value === '' ? null : parseInt(e.target.value);
                                    updateScoreField(tournamentPlayer.player_id, 'gross_score', value);
                                  }}
                                  disabled={playerScore.dnf}
                                  InputProps={{ inputProps: { min: 1, style: { textAlign: 'center' } }, startAdornment: <InputAdornment position="start">Score:</InputAdornment> }}
                                  sx={{ '& input[type=number]': { MozAppearance: 'textfield' }, '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 } }}
                                />
                              </TableCell>
                              <TableCell align="center">
                                {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined
                                  ? tournamentPlayer.index_override
                                  : 'N/A'}
                              </TableCell>
                              <TableCell align="center">
                                <TextField
                                  variant="standard"
                                  type="number"
                                  value={playerScore.net_score || ''}
                                  onChange={(e) => {
                                    const value = e.target.value === '' ? null : parseInt(e.target.value);
                                    updateScoreField(tournamentPlayer.player_id, 'net_score', value);
                                  }}
                                  disabled={playerScore.dnf}
                                  InputProps={{ inputProps: { min: 1, style: { textAlign: 'center' } }, startAdornment: <InputAdornment position="start">Net:</InputAdornment> }}
                                  sx={{ '& input[type=number]': { MozAppearance: 'textfield' }, '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 } }}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                ) : (
                  /* ── Standard summary: one row per player ── */
                  tournamentPlayers.map((tournamentPlayer) => {
                    const playerScore = getPlayerScore(tournamentPlayer.player_id);
                    if (!playerScore) return null;

                    return (
                      <TableRow key={tournamentPlayer.player_id} hover>
                        <TableCell>
                          {tournamentPlayer.player?.name || 'Unknown Player'}
                        </TableCell>
                        
                        <TableCell align="center">
                          <input
                            type="checkbox"
                            checked={playerScore.dnf}
                            onChange={(e) => updateScoreField(
                              tournamentPlayer.player_id, 
                              'dnf', 
                              e.target.checked
                            )}
                          />
                        </TableCell>
                        
                        <TableCell align="center">
                          <TextField
                            variant="standard"
                            type="number"
                            value={playerScore.gross_score || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' 
                                ? null 
                                : parseInt(e.target.value);
                              updateScoreField(
                                tournamentPlayer.player_id, 
                                'gross_score', 
                                value
                              );
                            }}
                            disabled={playerScore.dnf}
                            InputProps={{
                              inputProps: { min: 1, style: { textAlign: 'center' } },
                              startAdornment: <InputAdornment position="start">Score:</InputAdornment>,
                            }}
                            sx={{
                              '& input[type=number]': { MozAppearance: 'textfield' },
                              '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                WebkitAppearance: 'none',
                                margin: 0,
                              },
                            }}
                          />
                        </TableCell>
                        
                        <TableCell align="center">
                          {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined
                            ? tournamentPlayer.index_override
                            : 'N/A'}
                        </TableCell>
                        
                        <TableCell align="center">
                          <TextField
                            variant="standard"
                            type="number"
                            value={playerScore.net_score || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' 
                                ? null 
                                : parseInt(e.target.value);
                              updateScoreField(
                                tournamentPlayer.player_id, 
                                'net_score', 
                                value
                              );
                            }}
                            disabled={playerScore.dnf}
                            InputProps={{
                              inputProps: { min: 1, style: { textAlign: 'center' } },
                              startAdornment: <InputAdornment position="start">Net:</InputAdornment>,
                            }}
                            sx={{
                              '& input[type=number]': { MozAppearance: 'textfield' },
                              '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                WebkitAppearance: 'none',
                                margin: 0,
                              },
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
          
          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <Alert severity="info">
              You can enter gross scores manually and use the "Calculate Net" button to automatically calculate net scores based on player handicaps.
            </Alert>
          </Box>
        </Paper>
      )}

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={closeSnackbar}
        message={snackbarMessage}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />

      {/* Calculate Net Scores Confirmation Dialog */}
      <Dialog open={confirmCalculateOpen} onClose={() => setConfirmCalculateOpen(false)}>
        <DialogTitle>Calculate Net Scores</DialogTitle>
        <DialogContent>
          <Typography>
            This will calculate net scores for all players based on their gross scores and handicaps.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Any manually entered net scores will be overwritten.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmCalculateOpen(false)}>Cancel</Button>
          <Button 
            onClick={() => {
              calculateNetScores();
              setConfirmCalculateOpen(false);
            }}
            color="primary"
          >
            Calculate
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentScores;
