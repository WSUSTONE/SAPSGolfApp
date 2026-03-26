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
  Tooltip
} from '@mui/material';
import { 
  EmojiEvents as TrophyIcon, 
  PersonOutline as PersonIcon,
  Groups as GroupsIcon 
} from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import {
  Tournament,
  TournamentPlayer,
  TournamentTeam,
  TournamentRound,
  ScoringTypeLabels,
  ScoringTypeRequiresTeams
} from '@saps-golf/shared';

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
type ExtendedScoringType = Tournament['scoring_type'] | 'combined_net' | 'combined_gross' | 'best_ball' | 'scramble';

interface TeamScore {
  id: string;
  name: string;
  total_score: number;
  position?: number;
  round_scores: { [key: string]: number | null };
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

        // Sort based on tournament scoring type
        if (tournament.scoring_type === 'gross') {
          sortedPlayerScores.sort((a, b) => a.total_gross - b.total_gross);
        } else {
          sortedPlayerScores.sort((a, b) => a.total_net - b.total_net);
        }

        // Add position
        sortedPlayerScores = sortedPlayerScores.map((player, index) => ({
          ...player,
          position: index + 1
        }));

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
              players: []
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
          if (tournament.scoring_type === 'scramble_6') {
            // Scramble 6: scores are stored per-team (one score row per team)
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

          // Convert to array and sort (lower is better in golf)
          let sortedTeamScores = Object.values(teamScoresMap).sort((a, b) => a.total_score - b.total_score);
          
          // Add position
          sortedTeamScores = sortedTeamScores.map((team, index) => ({
            ...team,
            position: index + 1
          }));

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
  }, [tournament, players, teams, rounds]);

  const handleViewModeChange = (_event: React.SyntheticEvent, newValue: 'individual' | 'team') => {
    setViewMode(newValue);
  };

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

  const getPositionDisplay = (position: number | undefined) => {
    if (!position) return '-';
    
    // Add suffix
    let suffix = 'th';
    if (position % 10 === 1 && position % 100 !== 11) {
      suffix = 'st';
    } else if (position % 10 === 2 && position % 100 !== 12) {
      suffix = 'nd';
    } else if (position % 10 === 3 && position % 100 !== 13) {
      suffix = 'rd';
    }
    
    return `${position}${suffix}`;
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
                <TableCell align="center">Total</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {teamScores.map(team => (
                <TableRow key={team.id} hover>
                  <TableCell>
                    {getPositionDisplay(team.position)}
                  </TableCell>
                  <TableCell>{team.name}</TableCell>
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
                    extendedRounds.map(round => (
                      <TableCell key={round.id} align="center">
                        {getTeamRoundScore(team.id, round.id) !== null ? (
                          <Typography 
                            variant="body2" 
                            component="span" 
                            sx={{ color: getScoreColor(getTeamRoundScore(team.id, round.id)) }}
                          >
                            {getTeamRoundScore(team.id, round.id)}
                          </Typography>
                        ) : (
                          <Typography variant="caption" color="text.secondary">-</Typography>
                        )}
                      </TableCell>
                    ))
                  ) : null}
                  <TableCell align="center">
                    <Typography 
                      variant="body2" 
                      fontWeight="bold" 
                      component="span"
                      sx={{ color: getScoreColor(team.total_score) }}
                    >
                      {team.total_score || '-'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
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
              {playerScores.map(player => (
                <TableRow key={player.player_id} hover>
                  <TableCell>
                    {getPositionDisplay(player.position)}
                  </TableCell>
                  <TableCell>{player.name}</TableCell>
                  {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                    <TableCell>{player.team_name || 'No Team'}</TableCell>
                  )}
                  {roundFilter === 'all' ? (
                    extendedRounds.map(round => {
                      const score = getPlayerRoundScore(player.player_id, round.id);
                      const scoringType = tournament.scoring_type as ExtendedScoringType;
                      const displayScore = scoringType === 'net' || scoringType === 'combined_net' 
                        ? score.net 
                        : score.gross;
                      
                      return (
                        <TableCell key={round.id} align="center">
                          {score.dnf ? (
                            <Tooltip title="Did Not Finish">
                              <Typography variant="caption" color="text.secondary">DNF</Typography>
                            </Tooltip>
                          ) : displayScore !== null ? (
                            <Typography 
                              variant="body2" 
                              component="span" 
                              sx={{ color: getScoreColor(displayScore) }}
                            >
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
                        {roundFilter !== 'all' ? (
                          (() => {
                            const score = getPlayerRoundScore(player.player_id, roundFilter);
                            return score.dnf ? (
                              <Tooltip title="Did Not Finish">
                                <Typography variant="caption" color="text.secondary">DNF</Typography>
                              </Tooltip>
                            ) : score.gross !== null ? (
                              <Typography 
                                variant="body2" 
                                component="span" 
                                sx={{ color: getScoreColor(score.gross) }}
                              >
                                {score.gross}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            );
                          })()
                        ) : null}
                      </TableCell>
                      <TableCell align="center">
                        {roundFilter !== 'all' ? (
                          (() => {
                            const score = getPlayerRoundScore(player.player_id, roundFilter);
                            return score.dnf ? (
                              <Tooltip title="Did Not Finish">
                                <Typography variant="caption" color="text.secondary">DNF</Typography>
                              </Tooltip>
                            ) : score.net !== null ? (
                              <Typography 
                                variant="body2" 
                                component="span" 
                                sx={{ color: getScoreColor(score.net) }}
                              >
                                {score.net}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">-</Typography>
                            );
                          })()
                        ) : null}
                      </TableCell>
                    </>
                  )}
                  <TableCell align="center">
                    <Typography 
                      variant="body2" 
                      fontWeight="bold" 
                      component="span"
                      sx={{ 
                        color: getScoreColor(
                          (tournament.scoring_type as ExtendedScoringType) === 'net' ||
                          (tournament.scoring_type as ExtendedScoringType) === 'combined_net'
                            ? player.total_net
                            : player.total_gross
                        )
                      }}
                    >
                      {(tournament.scoring_type as ExtendedScoringType) === 'net' || (tournament.scoring_type as ExtendedScoringType) === 'combined_net' 
                        ? (player.total_net || '-')
                        : (player.total_gross || '-')}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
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
