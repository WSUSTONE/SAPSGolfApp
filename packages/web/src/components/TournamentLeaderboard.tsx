import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  FormControl,
  Select,
  MenuItem,
  InputLabel,
  Grid,
  Tabs,
  Tab,
  Tooltip,
  Collapse,
  Stack
} from '@mui/material';
import { 
  EmojiEvents as TrophyIcon, 
  PersonOutline as PersonIcon,
  Groups as GroupsIcon 
} from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  Tournament,
  TournamentPlayer,
  TournamentTeam,
  TournamentRound,
  ScoringTypeLabels,
  ScoringTypeRequiresTeams
} from '@saps-golf/core';

interface TournamentLeaderboardProps {
  tournament: Tournament;
  players: TournamentPlayer[];
  teams: TournamentTeam[];
  rounds: TournamentRound[];
}

// Extended TournamentRound interface for UI with additional properties
interface ExtendedTournamentRound extends TournamentRound {
  name: string;
  courses?: {
    id: string;
    name: string;
  };
}

// Extended scoring types for additional team formats
type ExtendedScoringType = Tournament['scoring_type'] | 'combined_net' | 'combined_gross' | 'best_ball' | 'scramble' | 'best_3_of_4' | 'best_3_of_4_net';

interface TeamScore {
  id: string;
  name: string;
  total_score: number;
  position?: number;
  round_scores: { [key: string]: number | null };
  round_status?: { [key: string]: 'complete' | 'in_progress' | 'not_started' };
  players: string[];
}

interface PlayerScore {
  player_id: string;
  name: string;
  team_id: string | null;
  team_name: string | null;
  total_gross: number;
  total_net: number;
  position?: number;
  round_scores: { [key: string]: { gross: number | null; net: number | null; dnf: boolean } };
}

const TournamentLeaderboard: React.FC<TournamentLeaderboardProps> = ({ 
  tournament, 
  players, 
  teams, 
  rounds 
}) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [playerScores, setPlayerScores] = useState<PlayerScore[]>([]);
  const [teamScores, setTeamScores] = useState<TeamScore[]>([]);
  const [roundFilter, setRoundFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'individual' | 'team'>(
    ScoringTypeRequiresTeams(tournament.scoring_type) ? 'team' : 'individual'
  );
  const [extendedRounds, setExtendedRounds] = useState<ExtendedTournamentRound[]>([]);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [teamScorecards, setTeamScorecards] = useState<Record<string, any>>({});
  const [scorecardLoading, setScorecardLoading] = useState(false);

  const isB3O4 = (tournament.scoring_type as ExtendedScoringType) === 'best_3_of_4' ||
    (tournament.scoring_type as ExtendedScoringType) === 'best_3_of_4_net';

  const fetchTeamScorecard = async (teamId: string, roundId: string) => {
    const cacheKey = `${teamId}:${roundId}`;
    if (teamScorecards[cacheKey]) return;
    setScorecardLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('get_team_scorecard_b3o4', {
        p_team_id: teamId,
        p_round_id: roundId,
      });
      if (error) throw error;
      setTeamScorecards(prev => ({ ...prev, [cacheKey]: data }));
    } catch (e) {
      console.error('Error fetching team scorecard:', e);
    } finally {
      setScorecardLoading(false);
    }
  };

  const handleTeamClick = (teamId: string) => {
    if (!isB3O4) return;
    if (expandedTeamId === teamId) {
      setExpandedTeamId(null);
      return;
    }
    setExpandedTeamId(teamId);
    const roundsToFetch = roundFilter === 'all'
      ? extendedRounds.filter(r => {
          const team = teamScores.find(t => t.id === teamId);
          return team && team.round_scores[r.id] !== null && team.round_scores[r.id] !== undefined;
        })
      : extendedRounds.filter(r => r.id === roundFilter);
    roundsToFetch.forEach(r => fetchTeamScorecard(teamId, r.id));
  };

  // Stable primitive keys — prevent re-fetching when parent re-renders with same data
  const tournamentId = tournament?.id;
  const playerIds = players.map(p => p.player_id).join(',');
  const teamIds = teams.map(t => t.id).join(',');
  const roundIds = rounds.map(r => r.id).join(',');

  // Create extended rounds with names
  useEffect(() => {
    const processedRounds = rounds.map((round, index) => ({
      ...round,
      name: `Round ${round.round_number || index + 1}`
    }));
    setExtendedRounds(processedRounds);
  }, [rounds]);

  useEffect(() => {
    const fetchScores = async () => {
      setLoading(true);
      try {
        // Fetch all scores for this tournament
        const { data: scoresData, error: scoresError } = await supabase
          .from('tournament_scores')
          .select('*')
          .eq('tournament_id', tournament.id);
        
        if (scoresError) throw scoresError;
        const scores = scoresData || [];

        // Process player scores
        const playerScoresMap: { [key: string]: PlayerScore } = {};

        // Initialize player scores
        players.forEach(player => {
          if (!player.player) return;
          
          const team = teams.find(t => t.id === player.team_id);
          
          playerScoresMap[player.player_id] = {
            player_id: player.player_id,
            name: player.player.name || 'Unknown Player',
            team_id: player.team_id || null,
            team_name: team?.name || null,
            total_gross: 0,
            total_net: 0,
            round_scores: {}
          };
          
          // Initialize round scores
          rounds.forEach(round => {
            if (round && round.id) {
              playerScoresMap[player.player_id].round_scores[round.id] = {
                gross: null,
                net: null,
                dnf: false
              };
            }
          });
        });

        // Add scores to the player scores map
        scores.forEach((score: any) => {
          if (!playerScoresMap[score.player_id]) return;
          
          // Add to total if not DNF
          if (!score.dnf) {
            playerScoresMap[score.player_id].total_gross += score.gross_score || 0;
            playerScoresMap[score.player_id].total_net += score.net_score || 0;
          }
          
          // Add round score
          playerScoresMap[score.player_id].round_scores[score.round_id] = {
            gross: score.gross_score,
            net: score.net_score,
            dnf: score.dnf
          };
        });

        // Convert to array and sort
        let sortedPlayerScores = Object.values(playerScoresMap);

        // Determine which players have at least one score entry
        const playerHasScores = (p: PlayerScore) =>
          Object.values(p.round_scores).some(rs => rs.gross !== null || rs.net !== null);

        // Sort based on tournament scoring type; push scoreless players to bottom
        if (tournament.scoring_type === 'gross') {
          sortedPlayerScores.sort((a, b) => {
            const aHas = playerHasScores(a);
            const bHas = playerHasScores(b);
            if (!aHas && !bHas) return 0;
            if (!aHas) return 1;
            if (!bHas) return -1;
            return a.total_gross - b.total_gross;
          });
        } else {
          sortedPlayerScores.sort((a, b) => {
            const aHas = playerHasScores(a);
            const bHas = playerHasScores(b);
            if (!aHas && !bHas) return 0;
            if (!aHas) return 1;
            if (!bHas) return -1;
            return a.total_net - b.total_net;
          });
        }

        // Add position with tie support (only for players with scores)
        sortedPlayerScores = sortedPlayerScores.map((player, idx, arr) => {
          if (!playerHasScores(player)) return { ...player, position: undefined };
          const scoreKey = tournament.scoring_type === 'gross' ? player.total_gross : player.total_net;
          if (idx > 0 && playerHasScores(arr[idx - 1])) {
            const prevKey = tournament.scoring_type === 'gross' ? arr[idx - 1].total_gross : arr[idx - 1].total_net;
            if (prevKey === scoreKey) return { ...player, position: arr[idx - 1].position };
          }
          return { ...player, position: idx + 1 };
        });

        setPlayerScores(sortedPlayerScores);

        // Process team scores if it's a team tournament
        if (ScoringTypeRequiresTeams(tournament.scoring_type)) {
          const teamScoresMap: { [key: string]: TeamScore } = {};
          
          // Initialize team scores
          teams.forEach(team => {
            teamScoresMap[team.id] = {
              id: team.id,
              name: team.name,
              total_score: 0,
              round_scores: {},
              players: players.filter(p => p.team_id === team.id).map(p => p.player_id)
            };
            
            // Initialize round scores
            rounds.forEach(round => {
              if (round && round.id) {
                teamScoresMap[team.id].round_scores[round.id] = null;
              }
            });
          });

          // Process team scores based on scoring type
          const scoringType = tournament.scoring_type as ExtendedScoringType;
          if (tournament.scoring_type === 'scramble_2' || tournament.scoring_type === 'scramble_4' || tournament.scoring_type === 'scramble_6') {
            // Team scramble: scores are stored per-team (one score row per team)
            // Each score has a team_id or is keyed by the representative player
            scores.forEach((score: any) => {
              // Find which team this score belongs to
              const player = players.find(p => p.player_id === score.player_id);
              const teamId = score.team_id || player?.team_id;
              if (!teamId || !teamScoresMap[teamId]) return;

              // Add team members
              const teamMembers = players.filter(p => p.team_id === teamId);
              teamScoresMap[teamId].players = teamMembers.map(p => p.player_id);

              if (!score.dnf) {
                // Use net_score for scramble ranking (gross - team handicap)
                const roundScore = score.net_score ?? score.gross_score ?? 0;
                teamScoresMap[teamId].total_score += roundScore;
                teamScoresMap[teamId].round_scores[score.round_id] = roundScore;
              }
            });
          } else if (scoringType === 'combined_net' || scoringType === 'combined_gross') {
            // First, group players by team and sort by score
            const playersByTeam: { [teamId: string]: PlayerScore[] } = {};
            sortedPlayerScores.forEach(player => {
              if (!player.team_id) return;
              if (!playersByTeam[player.team_id]) {
                playersByTeam[player.team_id] = [];
              }
              playersByTeam[player.team_id].push(player);
            });
            
            // For each team, take only the top 4 players (lowest scores)
            Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
              const scoreToUse = scoringType === 'combined_net' ? 'total_net' : 'total_gross';
              
              // Sort players by score (lowest first) and take top 4
              const sortedTeamPlayers = teamPlayers
                .filter(p => p[scoreToUse] !== null && p[scoreToUse] !== undefined)
                .sort((a, b) => (a[scoreToUse] as number) - (b[scoreToUse] as number))
                .slice(0, 4); // TAKE ONLY TOP 4 PLAYERS
              
              // Add only top 4 players to team
              sortedTeamPlayers.forEach(player => {
                if (!teamScoresMap[teamId].players.includes(player.player_id)) {
                  teamScoresMap[teamId].players.push(player.player_id);
                }
                
                // Add to team total (only top 4 players)
                const scoreValue = player[scoreToUse] as number;
                teamScoresMap[teamId].total_score += scoreValue;
              
                // Add to round scores (only for top 4 players)
                rounds.forEach(round => {
                  const roundScore = player.round_scores[round.id];
                  if (!roundScore || roundScore.dnf) return;
                  
                  const scoreValue = scoringType === 'combined_net' ? roundScore.net : roundScore.gross;
                  if (scoreValue === null) return;
                  
                  if (teamScoresMap[teamId].round_scores[round.id] === null) {
                    teamScoresMap[teamId].round_scores[round.id] = scoreValue;
                  } else {
                    teamScoresMap[teamId].round_scores[round.id]! += scoreValue;
                  }
                });
              });
            });
          } else if (scoringType === 'best_3_of_4' || scoringType === 'best_3_of_4_net') {
            // Per-hole B3O4: use the DB RPC which correctly throws out the highest
            // net on each hole, rather than approximating from player totals.
            const roundResults = await Promise.all(
              rounds.map(round =>
                (supabase as any).rpc('get_b3o4_leaderboard', {
                  p_tournament_id: tournament.id,
                  p_round_id: round.id,
                })
              )
            );

            // Populate team players upfront from the tournament enrollment.
            // Include ghost players (ghost_for_team_id matches) so the expanded
            // team view shows all 4 scoring players even when one is a ghost.
            teams.forEach(team => {
              teamScoresMap[team.id].players = players
                .filter(p => p.team_id === team.id || p.ghost_for_team_id === team.id)
                .map(p => p.player_id);
            });

            rounds.forEach((round, idx) => {
              const entries: any[] = roundResults[idx].data ?? [];
              entries.forEach((entry: any) => {
                if (!teamScoresMap[entry.team_id]) return;
                teamScoresMap[entry.team_id].round_scores[round.id] = entry.team_score ?? null;
                if (!teamScoresMap[entry.team_id].round_status) {
                  teamScoresMap[entry.team_id].round_status = {};
                }
                teamScoresMap[entry.team_id].round_status![round.id] = entry.status;
              });
            });

            Object.values(teamScoresMap).forEach(team => {
              team.total_score = Object.values(team.round_scores)
                .filter((s): s is number => s !== null)
                .reduce((sum, s) => sum + s, 0);
            });
          } else if (scoringType === 'best_ball' || scoringType === 'scramble') {
            // Group players by team
            const playersByTeam: { [teamId: string]: PlayerScore[] } = {};
            sortedPlayerScores.forEach(player => {
              if (!player.team_id) return;
              if (!playersByTeam[player.team_id]) {
                playersByTeam[player.team_id] = [];
              }
              playersByTeam[player.team_id].push(player);
            });
            
            // For each team, consider only top 4 players for best ball scoring
            Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
              // Sort by total score and take top 4 players
              const top4Players = teamPlayers
                .filter(p => p.total_net !== null && p.total_net !== undefined)
                .sort((a, b) => (a.total_net as number) - (b.total_net as number))
                .slice(0, 4); // TAKE ONLY TOP 4 PLAYERS
              
              // Add only top 4 players to team roster
              top4Players.forEach(player => {
                if (!teamScoresMap[teamId].players.includes(player.player_id)) {
                  teamScoresMap[teamId].players.push(player.player_id);
                }
              });
              
              // For each round, find the best score among top 4 players
              rounds.forEach(round => {
                let bestScore: number | null = null;
                
                top4Players.forEach(player => {
                  const roundScore = player.round_scores[round.id];
                  if (!roundScore || roundScore.dnf) return;
                  
                  const scoreValue = scoringType === 'best_ball' ? roundScore.net : roundScore.gross;
                  if (scoreValue === null) return;
                  
                  // Keep the best (lowest) score
                  if (bestScore === null || scoreValue < bestScore) {
                    bestScore = scoreValue;
                  }
                });
                
                teamScoresMap[teamId].round_scores[round.id] = bestScore;
              });
            });
            
            // Calculate total scores from round scores
            Object.values(teamScoresMap).forEach(team => {
              team.total_score = Object.values(team.round_scores)
                .filter(score => score !== null)
                .reduce((sum, score) => sum + (score || 0), 0);
            });
          }

          // Determine which teams have at least one round score
          const teamHasScores = (t: TeamScore) =>
            Object.values(t.round_scores).some(s => s !== null);

          // Convert to array and sort; push scoreless teams to bottom
          let sortedTeamScores = Object.values(teamScoresMap).sort((a, b) => {
            const aHas = teamHasScores(a);
            const bHas = teamHasScores(b);
            if (!aHas && !bHas) return 0;
            if (!aHas) return 1;
            if (!bHas) return -1;
            return a.total_score - b.total_score;
          });

          // Assign positions with tie support
          let teamPos = 1;
          sortedTeamScores = sortedTeamScores.map((team, idx, arr) => {
            if (!teamHasScores(team)) return { ...team, position: undefined };
            if (idx > 0 && teamHasScores(arr[idx - 1]) && arr[idx - 1].total_score === team.total_score) {
              return { ...team, position: arr[idx - 1].position };
            }
            const p = teamPos++;
            return { ...team, position: p };
          });
          // Advance teamPos past tied groups
          sortedTeamScores.forEach((t, idx, arr) => {
            if (idx > 0 && t.position !== undefined && arr[idx - 1].position === t.position) teamPos = idx + 1;
          });

          setTeamScores(sortedTeamScores);
        }

      } catch (error) {
        console.error('Error fetching tournament scores:', error);
      } finally {
        setLoading(false);
      }
    };

    if (tournament && rounds.length > 0) {
      fetchScores();
    } else {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, playerIds, teamIds, roundIds]);

  const handleViewModeChange = (_event: React.SyntheticEvent, newValue: 'individual' | 'team') => {
    setViewMode(newValue);
  };

  // Derive filtered player scores based on the round filter selection
  const filteredPlayerScores = React.useMemo(() => {
    if (roundFilter === 'all') return playerScores;
    const isNet = (tournament.scoring_type as ExtendedScoringType) === 'net' ||
      (tournament.scoring_type as ExtendedScoringType) === 'combined_net';
    const withFiltered = playerScores.map(player => {
      const rs = player.round_scores[roundFilter];
      const filtered_score = rs && !rs.dnf ? (isNet ? rs.net : rs.gross) : null;
      return { ...player, filtered_score };
    });
    const sorted = [...withFiltered].sort((a, b) => {
      if (a.filtered_score === null && b.filtered_score === null) return 0;
      if (a.filtered_score === null) return 1;
      if (b.filtered_score === null) return -1;
      return a.filtered_score - b.filtered_score;
    });
    return sorted.map((player, index) => ({
      ...player,
      position: player.filtered_score !== null ? index + 1 : undefined,
    }));
  }, [playerScores, roundFilter, tournament.scoring_type]);

  // Derive filtered team scores based on the round filter selection
  const filteredTeamScores = React.useMemo(() => {
    if (roundFilter === 'all') return teamScores;

    const scoringType = tournament.scoring_type as ExtendedScoringType;

    // For combined scoring, re-calculate top-4 contributors per round
    if (scoringType === 'combined_net' || scoringType === 'combined_gross') {
      const isNet = scoringType === 'combined_net';
      const playersByTeam: { [teamId: string]: typeof playerScores } = {};
      playerScores.forEach(p => {
        if (!p.team_id) return;
        if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
        playersByTeam[p.team_id].push(p);
      });

      const recalculated = teamScores.map(team => {
        const teamPlayers = playersByTeam[team.id] || [];
        // Get each player's score for this specific round
        const roundScores = teamPlayers
          .map(p => {
            const rs = p.round_scores[roundFilter];
            if (!rs || rs.dnf) return null;
            const val = isNet ? rs.net : rs.gross;
            return val != null ? { player_id: p.player_id, score: val } : null;
          })
          .filter((x): x is { player_id: string; score: number } => x !== null)
          .sort((a, b) => a.score - b.score)
          .slice(0, 4);

        const filtered_total = roundScores.length > 0
          ? roundScores.reduce((sum, s) => sum + s.score, 0)
          : null;

        return { ...team, filtered_total, filtered_players: roundScores.map(s => s.player_id) };
      });

      const sorted = [...recalculated].sort((a, b) => {
        if (a.filtered_total === null && b.filtered_total === null) return 0;
        if (a.filtered_total === null) return 1;
        if (b.filtered_total === null) return -1;
        return a.filtered_total - b.filtered_total;
      });

      // Assign positions
      return sorted.map((team, index) => ({
        ...team,
        position: team.filtered_total !== null ? index + 1 : undefined,
      }));
    }

    // For other scoring types, use pre-computed round_scores
    const withFilteredTotal = teamScores.map(team => ({
      ...team,
      filtered_total: team.round_scores[roundFilter] ?? null,
    }));
    const sorted = [...withFilteredTotal].sort((a, b) => {
      if (a.filtered_total === null && b.filtered_total === null) return 0;
      if (a.filtered_total === null) return 1;
      if (b.filtered_total === null) return -1;
      return a.filtered_total - b.filtered_total;
    });
    return sorted.map((team, index) => ({
      ...team,
      position: team.filtered_total !== null ? index + 1 : undefined,
    }));
  }, [teamScores, playerScores, roundFilter, tournament.scoring_type]);

  const getPlayerRoundScore = (playerId: string, roundId: string) => {
    const player = playerScores.find(p => p.player_id === playerId);
    if (!player) return { gross: null, net: null, dnf: false };
    
    return player.round_scores[roundId] || { gross: null, net: null, dnf: false };
  };

  const getTeamRoundScore = (teamId: string, roundId: string) => {
    const team = teamScores.find(t => t.id === teamId);
    if (!team) return null;
    
    return team.round_scores[roundId] || null;
  };

  const getPositionDisplay = (
    position: number | undefined,
    allPositions: (number | undefined)[]
  ) => {
    if (position === undefined || position === null) return '-';
    const isTied = allPositions.filter(p => p === position).length > 1;
    const prefix = isTied ? 'T' : '';
    let suffix = 'th';
    if (position % 10 === 1 && position % 100 !== 11) suffix = 'st';
    else if (position % 10 === 2 && position % 100 !== 12) suffix = 'nd';
    else if (position % 10 === 3 && position % 100 !== 13) suffix = 'rd';
    return `${prefix}${position}${suffix}`;
  };

  const getScoreColor = (score: number | null, par: number = 0) => {
    if (score === null) return 'inherit';
    
    if (score < par) return 'success.main'; // Under par
    if (score > par) return 'error.main';   // Over par
    return 'primary.main';                  // Par
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="body1">
          Tournament data not available.
        </Typography>
      </Box>
    );
  }

  // If no scores yet
  if (rounds.length === 0) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="body1">
          No rounds have been added to this tournament yet.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Paper elevation={2} sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={4}>
            <Box>
              <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center' }}>
                <TrophyIcon sx={{ mr: 1 }} />
                Leaderboard
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth size="small">
              <InputLabel id="round-filter-label">Round</InputLabel>
              <Select
                labelId="round-filter-label"
                value={roundFilter}
                label="Round"
                onChange={(e) => setRoundFilter(e.target.value as string)}
              >
                <MenuItem value="all">All Rounds</MenuItem>
                {rounds.map(round => (
                  <MenuItem key={round.id} value={round.id}>
                    {round.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          
          {ScoringTypeRequiresTeams(tournament.scoring_type) && (
            <Grid item xs={12} sm={6} md={4}>
              <Box>
              <Tabs 
                value={viewMode} 
                onChange={handleViewModeChange}
                variant="fullWidth"
                sx={{ minHeight: '36px' }}
              >
                <Tab 
                  icon={<GroupsIcon sx={{ fontSize: '1.1rem' }} />} 
                  iconPosition="start" 
                  label="Teams" 
                  value="team"
                  sx={{ minHeight: '36px', py: 0.5 }}
                />
                <Tab 
                  icon={<PersonIcon sx={{ fontSize: '1.1rem' }} />} 
                  iconPosition="start" 
                  label="Players" 
                  value="individual" 
                  sx={{ minHeight: '36px', py: 0.5 }}
                />
              </Tabs>
              </Box>
            </Grid>
          )}
        </Grid>
      </Paper>

      {/* Team Leaderboard */}
      {viewMode === 'team' && ScoringTypeRequiresTeams(tournament.scoring_type) && (
        <TableContainer component={Paper} elevation={2}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 60 }}>Position</TableCell>
                <TableCell>Team</TableCell>
                <TableCell>Players</TableCell>
                {roundFilter === 'all' ? (
                  extendedRounds.map(round => (
                    <TableCell key={round.id} align="center">
                      {round.name}
                    </TableCell>
                  ))
                ) : null}
                <TableCell align="center">{roundFilter === 'all' ? 'Total' : extendedRounds.find(r => r.id === roundFilter)?.name ?? 'Score'}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(() => {
                const teamPositions = filteredTeamScores.map(t => t.position);
                return filteredTeamScores.map(team => {
                const displayTotal = roundFilter === 'all'
                  ? (team.total_score || null)
                  : ((team as any).filtered_total as number | null);
                const isExpanded = expandedTeamId === team.id;
                const roundsToShow = roundFilter === 'all'
                  ? extendedRounds.filter(r => team.round_scores[r.id] !== null && team.round_scores[r.id] !== undefined)
                  : extendedRounds.filter(r => r.id === roundFilter);
                return (
                  <React.Fragment key={team.id}>
                  <TableRow
                    hover
                    onClick={() => handleTeamClick(team.id)}
                    sx={{ cursor: isB3O4 ? 'pointer' : 'default' }}
                  >
                    <TableCell>
                      {getPositionDisplay(team.position, teamPositions)}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        {team.name}
                        {isB3O4 && (
                          <Tooltip title={isExpanded ? 'Hide breakdown' : 'Show per-hole breakdown'}>
                            <Chip
                              size="small"
                              label={isExpanded ? '−' : '+'}
                              sx={{ height: 18, width: 18, fontSize: '0.7rem', cursor: 'pointer' }}
                            />
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      {team.players.length === 0 ? (
                        <Typography variant="caption" color="text.secondary">
                          No players
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {team.players.map(playerId => {
                            const player = players.find(p => p.player_id === playerId);
                            return (
                              <Chip 
                                key={playerId} 
                                label={player?.player?.name || 'Unknown'} 
                                size="small" 
                                variant="outlined"
                                sx={{ mr: 0.5, mb: 0.5 }}
                              />
                            );
                          })}
                        </Box>
                      )}
                    </TableCell>
                    {roundFilter === 'all' ? (
                      extendedRounds.map(round => {
                        const score = getTeamRoundScore(team.id, round.id);
                        const status = (team as any).round_status?.[round.id] as string | undefined;
                        return (
                          <TableCell key={round.id} align="center">
                            {score !== null ? (
                              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}>
                                <Typography variant="body2" component="span" sx={{ color: getScoreColor(score) }}>
                                  {score}
                                </Typography>
                                {status === 'in_progress' && (
                                  <Chip label="live" size="small" color="warning" sx={{ height: 14, fontSize: '0.6rem', px: 0.25 }} />
                                )}
                              </Box>
                            ) : status === 'in_progress' ? (
                              <Chip label="live" size="small" color="warning" sx={{ height: 14, fontSize: '0.6rem', px: 0.25 }} />
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            )}
                          </TableCell>
                        );
                      })
                    ) : null}
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}>
                        <Typography
                          variant="body2"
                          fontWeight="bold"
                          component="span"
                          sx={{ color: getScoreColor(displayTotal) }}
                        >
                          {displayTotal !== null ? displayTotal : '-'}
                        </Typography>
                        {(() => {
                          if (!isB3O4) return null;
                          const checkRound = roundFilter !== 'all' ? roundFilter : null;
                          const anyLive = checkRound
                            ? (team as any).round_status?.[checkRound] === 'in_progress'
                            : Object.values((team as any).round_status ?? {}).some(s => s === 'in_progress');
                          return anyLive ? (
                            <Chip label="live" size="small" color="warning" sx={{ height: 14, fontSize: '0.6rem', px: 0.25 }} />
                          ) : null;
                        })()}
                      </Box>
                    </TableCell>
                  </TableRow>
                  {isB3O4 && isExpanded && (
                    <TableRow>
                      <TableCell colSpan={roundFilter === 'all' ? extendedRounds.length + 4 : 4} sx={{ py: 1, borderBottom: '2px solid', borderColor: 'divider' }}>
                        <Collapse in={isExpanded}>
                          {scorecardLoading ? (
                            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                              <CircularProgress size={24} />
                            </Box>
                          ) : (
                            <Stack spacing={2}>
                              {roundsToShow.map(round => {
                                const cacheKey = `${team.id}:${round.id}`;
                                const sc = teamScorecards[cacheKey];
                                if (!sc || sc.error) return (
                                  <Typography key={round.id} variant="body2" color="text.secondary">
                                    {round.name}: No data
                                  </Typography>
                                );
                                return (
                                  <B3O4TeamBreakdown
                                    key={round.id}
                                    roundName={round.name}
                                    scorecard={sc}
                                  />
                                );
                              })}
                            </Stack>
                          )}
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  )}
                  </React.Fragment>
                );
              });
              })()}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Individual Leaderboard */}
      {(viewMode === 'individual' || !ScoringTypeRequiresTeams(tournament.scoring_type)) && (
        <TableContainer component={Paper} elevation={2}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 60 }}>Position</TableCell>
                <TableCell>Player</TableCell>
                {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                  <TableCell>Team</TableCell>
                )}
                {roundFilter === 'all' ? (
                  extendedRounds.map((round: TournamentRound) => (
                    <TableCell key={round.id} align="center">
                      {round.name}
                    </TableCell>
                  ))
                ) : (
                  <>
                    <TableCell align="center">Gross</TableCell>
                    <TableCell align="center">Net</TableCell>
                  </>
                )}
                <TableCell align="center">Total</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(() => {
                const playerPositions = filteredPlayerScores.map(p => p.position);
                const isNet = (tournament.scoring_type as ExtendedScoringType) === 'net' ||
                  (tournament.scoring_type as ExtendedScoringType) === 'combined_net';
                return filteredPlayerScores.map(player => {
                const allRoundTotal = isNet ? player.total_net : player.total_gross;
                const filteredTotal = roundFilter !== 'all' ? (player as any).filtered_score as number | null : null;
                const displayTotal = roundFilter === 'all' ? allRoundTotal : filteredTotal;
                return (
                  <TableRow key={player.player_id} hover>
                    <TableCell>
                      {getPositionDisplay(player.position, playerPositions)}
                    </TableCell>
                    <TableCell>{player.name}</TableCell>
                    {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                      <TableCell>{player.team_name || 'No Team'}</TableCell>
                    )}
                    {roundFilter === 'all' ? (
                      extendedRounds.map(round => {
                        const score = getPlayerRoundScore(player.player_id, round.id);
                        const displayScore = isNet ? score.net : score.gross;
                        return (
                          <TableCell key={round.id} align="center">
                            {score.dnf ? (
                              <Tooltip title="Did Not Finish">
                                <Typography variant="caption" color="text.secondary">DNF</Typography>
                              </Tooltip>
                            ) : displayScore !== null ? (
                              <Typography variant="body2" component="span" sx={{ color: getScoreColor(displayScore) }}>
                                {displayScore}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            )}
                          </TableCell>
                        );
                      })
                    ) : (
                      <>
                        <TableCell align="center">
                          {(() => {
                            const score = getPlayerRoundScore(player.player_id, roundFilter);
                            return score.dnf ? (
                              <Tooltip title="Did Not Finish">
                                <Typography variant="caption" color="text.secondary">DNF</Typography>
                              </Tooltip>
                            ) : score.gross !== null ? (
                              <Typography variant="body2" component="span" sx={{ color: getScoreColor(score.gross) }}>
                                {score.gross}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            );
                          })()}
                        </TableCell>
                        <TableCell align="center">
                          {(() => {
                            const score = getPlayerRoundScore(player.player_id, roundFilter);
                            return score.dnf ? (
                              <Tooltip title="Did Not Finish">
                                <Typography variant="caption" color="text.secondary">DNF</Typography>
                              </Tooltip>
                            ) : score.net !== null ? (
                              <Typography variant="body2" component="span" sx={{ color: getScoreColor(score.net) }}>
                                {score.net}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            );
                          })()}
                        </TableCell>
                      </>
                    )}
                    <TableCell align="center">
                      <Typography
                        variant="body2"
                        fontWeight="bold"
                        component="span"
                        sx={{ color: getScoreColor(displayTotal ?? null) }}
                      >
                        {displayTotal !== null && displayTotal !== undefined ? displayTotal : '-'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              });
              })()}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Box sx={{ mt: 2, textAlign: 'center' }}>
        <Chip
          label={`Scoring Type: ${ScoringTypeLabels[tournament.scoring_type]}`}
          color="primary"
          variant="outlined"
          icon={<TrophyIcon />}
        />
      </Box>
    </Box>
  );
};

export default TournamentLeaderboard;

/* ── B3O4 Team Scorecard Breakdown ────────────────────────────────────────── */

function B3O4TeamBreakdown({ roundName, scorecard }: { roundName: string; scorecard: any }) {
  const theme = useTheme();
  const players: any[] = scorecard.players ?? [];
  const holeTotals: Record<string, number | null> = scorecard.hole_totals ?? {};
  const throwOuts: Record<string, string | null> = scorecard.throw_outs ?? {};

  const holeNumbers = Object.keys(holeTotals).map(Number).sort((a, b) => a - b);
  const totalScore = holeNumbers.reduce((sum, h) => sum + (holeTotals[String(h)] ?? 0), 0);

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        {roundName} — Best 3 of 4 Net Per Hole
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        Green = counted toward team total. Grey/strikethrough = thrown out (highest net). Total: {totalScore}
      </Typography>
      <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 2 }}>Player</TableCell>
              {holeNumbers.map(h => (
                <TableCell key={h} align="center" sx={{ minWidth: 36 }}>{h}</TableCell>
              ))}
              <TableCell align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>Net</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {players.map((p) => {
              const nets: Record<string, number | null> = p.hole_nets ?? {};
              const playerTotal = p.net_score ?? holeNumbers.reduce((sum, h) => {
                const n = nets[String(h)];
                return n !== null && n !== undefined ? sum + n : sum;
              }, 0);
              return (
                <TableRow key={p.player_id}>
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1, fontWeight: 600 }}>
                    <Tooltip title={`CH: ${p.course_handicap ?? '—'}${p.is_ghost ? ' (ghost)' : ''}`}>
                      <span>
                        {p.player_name}
                        {p.is_ghost && <Typography variant="caption" color="text.secondary"> (ghost)</Typography>}
                      </span>
                    </Tooltip>
                  </TableCell>
                  {holeNumbers.map(h => {
                    const net = nets[String(h)];
                    const isThrownOut = throwOuts[String(h)] === p.player_id;
                    const hasNet = net !== null && net !== undefined;
                    return (
                      <TableCell
                        key={h}
                        align="center"
                        sx={{
                          bgcolor: hasNet && !isThrownOut ? alpha(theme.palette.success.main, 0.18) : undefined,
                          fontWeight: hasNet && !isThrownOut ? 700 : 400,
                          textDecoration: isThrownOut ? 'line-through' : 'none',
                          opacity: isThrownOut ? 0.5 : 1,
                        }}
                      >
                        {hasNet ? net : '—'}
                      </TableCell>
                    );
                  })}
                  <TableCell align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>
                    {playerTotal ?? '—'}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow sx={{ borderTop: '2px solid', borderColor: 'divider' }}>
              <TableCell sx={{ position: 'sticky', left: 0, bgcolor: alpha(theme.palette.primary.main, 0.12), fontWeight: 700 }}>
                Team
              </TableCell>
              {holeNumbers.map(h => (
                <TableCell key={h} align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>
                  {holeTotals[String(h)] ?? '—'}
                </TableCell>
              ))}
              <TableCell align="center" sx={{ fontWeight: 700, fontSize: '1.1em', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>
                {totalScore}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
