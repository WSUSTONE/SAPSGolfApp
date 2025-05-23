import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  Chip,
  CircularProgress,
  Divider,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar
} from '@mui/material';
import {
  Event as EventIcon,
  PersonOutline as PersonIcon,
  Groups as GroupsIcon,
  EmojiEvents as TrophyIcon,
  DateRange as DateIcon,
  Place as PlaceIcon
} from '@mui/icons-material';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { 
  Tournament, 
  TournamentPlayer, 
  TournamentTeam, 
  TournamentRound,
  ScoringTypeLabels
} from '../types/tournament';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`tournament-tabpanel-${index}`}
      aria-labelledby={`tournament-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const TournamentDetails = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [rounds, setRounds] = useState<TournamentRound[]>([]);
  const [tabValue, setTabValue] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  // Check if user is an admin
  useEffect(() => {
    const checkIfAdmin = async () => {
      if (user) {
        // Check if the player is in the admins table
        const { data, error } = await supabase
          .from('admins')
          .select('id')
          .eq('player_id', user.id)
          .single();
        
        // PGRST116 is "Not found" error - don't log this as an error
        if (error && error.code !== 'PGRST116') {
          console.error('Error checking admin status:', error);
        }
        
        // User is admin if a record was found
        setIsAdmin(!!data);
      }
    };
    
    checkIfAdmin();
  }, [user]);

  // Fetch tournament data
  useEffect(() => {
    const fetchTournamentData = async () => {
      if (!id) return;
      
      setLoading(true);
      try {
        // Get tournament details
        const { data: tournamentData, error: tournamentError } = await supabase
          .from('tournaments')
          .select(`
            *,
            seasons:season_id (name),
            courses:course_id (name, city, state, country)
          `)
          .eq('id', id)
          .single();
        
        if (tournamentError) throw tournamentError;
        setTournament(tournamentData);

        // Get tournament players
        const { data: playersData, error: playersError } = await supabase
          .from('tournament_players')
          .select(`
            *,
            player:player_id (id, name, index)
          `)
          .eq('tournament_id', id)
          .order('position', { ascending: true });
        
        if (playersError) throw playersError;
        setPlayers(playersData || []);

        // Get tournament teams if this is a team tournament
        if (tournamentData.scoring_type !== 'net' && tournamentData.scoring_type !== 'gross') {
          const { data: teamsData, error: teamsError } = await supabase
            .from('tournament_teams')
            .select('*')
            .eq('tournament_id', id)
            .order('position', { ascending: true });
          
          if (teamsError) throw teamsError;
          setTeams(teamsData || []);
        }

        // Get tournament rounds
        const { data: roundsData, error: roundsError } = await supabase
          .from('tournament_rounds')
          .select('*')
          .eq('tournament_id', id)
          .order('round_number', { ascending: true });
        
        if (roundsError) throw roundsError;
        setRounds(roundsData || []);

      } catch (error) {
        console.error('Error fetching tournament data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentData();
  }, [id]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getStatusChipColor = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'info';
      case 'in_progress':
        return 'warning';
      case 'completed':
        return 'success';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'Scheduled';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button component={Link} to="/tournaments" sx={{ mt: 2 }}>
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ display: 'flex', alignItems: 'center' }}>
            <EventIcon sx={{ mr: 1 }} />
            {tournament.name}
            <Chip
              label={getStatusLabel(tournament.status)}
              color={getStatusChipColor(tournament.status) as any}
              size="small"
              sx={{ ml: 1 }}
            />
          </Typography>
          <Typography variant="subtitle1" color="text.secondary" sx={{ mt: 0.5 }}>
            {tournament.seasons?.name}
          </Typography>
        </Box>
        {isAdmin && (
          <Button
            variant="outlined"
            component={Link}
            to={`/admin/tournaments/edit/${tournament.id}`}
            sx={{ mt: { xs: 2, sm: 0 } }}
          >
            Edit Tournament
          </Button>
        )}
      </Box>

      <Paper elevation={2} sx={{ mb: 3 }}>
        <Box sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <DateIcon sx={{ mr: 1, color: 'primary.main' }} />
              <Box>
                <Typography variant="body2" color="text.secondary">Dates</Typography>
                <Typography variant="body1">
                  {formatDate(tournament.start_date)} - {formatDate(tournament.end_date)}
                </Typography>
              </Box>
            </Box>
            
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <TrophyIcon sx={{ mr: 1, color: 'primary.main' }} />
              <Box>
                <Typography variant="body2" color="text.secondary">Scoring Type</Typography>
                <Typography variant="body1">{ScoringTypeLabels[tournament.scoring_type]}</Typography>
              </Box>
            </Box>
            
            {tournament.courses && (
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <PlaceIcon sx={{ mr: 1, color: 'primary.main' }} />
                <Box>
                  <Typography variant="body2" color="text.secondary">Course</Typography>
                  <Typography variant="body1">{tournament.courses.name}</Typography>
                </Box>
              </Box>
            )}
          </Box>

          {tournament.description && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="body1">{tournament.description}</Typography>
            </>
          )}
        </Box>
      </Paper>

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="tournament tabs">
            <Tab label="Overview" id="tournament-tab-0" />
            <Tab label="Players" id="tournament-tab-1" />
            {teams.length > 0 && <Tab label="Teams" id="tournament-tab-2" />}
            <Tab label="Rounds" id="tournament-tab-3" />
          </Tabs>
        </Box>

        <TabPanel value={tabValue} index={0}>
          <Typography variant="h6" gutterBottom>Tournament Overview</Typography>
          
          {tournament.status === 'scheduled' ? (
            <Box sx={{ textAlign: 'center', py: 3 }}>
              <Typography variant="body1">
                This tournament is scheduled to start on {formatDate(tournament.start_date)}.
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Check back once the tournament begins for live scores and results.
              </Typography>
            </Box>
          ) : tournament.status === 'in_progress' ? (
            <Box>
              <Typography variant="subtitle1" gutterBottom>Current Standings</Typography>
              {/* Render current standings based on tournament type */}
              {/* This would be different for individual vs team tournaments */}
              {tournament.scoring_type === 'net' || tournament.scoring_type === 'gross' ? (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell align="right">Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {players.length > 0 ? (
                        players.map((player, index) => (
                          <TableRow key={player.id} hover>
                            <TableCell>{player.position || index + 1}</TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <PersonIcon fontSize="small" />
                                </Avatar>
                                {player.player?.name || 'Unknown Player'}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{player.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No scores recorded yet</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Team</TableCell>
                        <TableCell align="right">Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {teams.length > 0 ? (
                        teams.map((team, index) => (
                          <TableRow key={team.id} hover>
                            <TableCell>{team.position || index + 1}</TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <GroupsIcon fontSize="small" />
                                </Avatar>
                                {team.name}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{team.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No team scores recorded yet</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          ) : (
            <Box>
              <Typography variant="subtitle1" gutterBottom>Final Results</Typography>
              {/* Similar to in_progress but with final results */}
              {tournament.scoring_type === 'net' || tournament.scoring_type === 'gross' ? (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell align="right">Final Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {players.length > 0 ? (
                        players.map((player, index) => (
                          <TableRow key={player.id} hover>
                            <TableCell>
                              {index < 3 ? (
                                <Avatar sx={{ 
                                  bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                  width: 30,
                                  height: 30
                                }}>
                                  {index + 1}
                                </Avatar>
                              ) : (
                                player.position || index + 1
                              )}
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <PersonIcon fontSize="small" />
                                </Avatar>
                                {player.player?.name || 'Unknown Player'}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{player.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No final results available</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Team</TableCell>
                        <TableCell align="right">Final Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {teams.length > 0 ? (
                        teams.map((team, index) => (
                          <TableRow key={team.id} hover>
                            <TableCell>
                              {index < 3 ? (
                                <Avatar sx={{ 
                                  bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                  width: 30,
                                  height: 30
                                }}>
                                  {index + 1}
                                </Avatar>
                              ) : (
                                team.position || index + 1
                              )}
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <GroupsIcon fontSize="small" />
                                </Avatar>
                                {team.name}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{team.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No final results available</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <Typography variant="h6" gutterBottom>Participants</Typography>
          
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell>Handicap</TableCell>
                  {(tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross') && (
                    <TableCell>Team</TableCell>
                  )}
                  {(tournament.status === 'in_progress' || tournament.status === 'completed') && (
                    <>
                      <TableCell align="right">Total Score</TableCell>
                      <TableCell align="right">Position</TableCell>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {players.length > 0 ? (
                  players.map((player) => {
                    const playerTeam = teams.find(team => team.id === player.team_id);
                    
                    return (
                      <TableRow key={player.id} hover>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center' }}>
                            <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                              <PersonIcon fontSize="small" />
                            </Avatar>
                            <Box>
                              <Typography variant="body2">{player.player?.name || 'Unknown Player'}</Typography>
                              {player.player_id === user?.id && (
                                <Chip size="small" label="You" color="primary" sx={{ ml: 1 }} />
                              )}
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell>{player.handicap?.toFixed(1) || player.player?.index?.toFixed(1) || 'N/A'}</TableCell>
                        {(tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross') && (
                          <TableCell>{playerTeam?.name || 'Not Assigned'}</TableCell>
                        )}
                        {(tournament.status === 'in_progress' || tournament.status === 'completed') && (
                          <>
                            <TableCell align="right">{player.total_score !== undefined ? player.total_score : 'N/A'}</TableCell>
                            <TableCell align="right">{player.position !== undefined ? player.position : 'N/A'}</TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} align="center">No players have been added to this tournament yet</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {teams.length > 0 && (
          <TabPanel value={tabValue} index={2}>
            <Typography variant="h6" gutterBottom>Teams</Typography>
            
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Team</TableCell>
                    <TableCell>Players</TableCell>
                    {(tournament.status === 'in_progress' || tournament.status === 'completed') && (
                      <>
                        <TableCell align="right">Total Score</TableCell>
                        <TableCell align="right">Position</TableCell>
                      </>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {teams.map((team) => {
                    const teamPlayers = players.filter(player => player.team_id === team.id);
                    
                    return (
                      <TableRow key={team.id} hover>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center' }}>
                            <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                              <GroupsIcon fontSize="small" />
                            </Avatar>
                            {team.name}
                          </Box>
                        </TableCell>
                        <TableCell>
                          {teamPlayers.length > 0 ? (
                            <Box>
                              {teamPlayers.map((player, idx) => (
                                <Typography key={player.id} variant="body2" component="span" sx={{ mr: 1 }}>
                                  {player.player?.name || 'Unknown Player'}
                                  {idx < teamPlayers.length - 1 ? ', ' : ''}
                                </Typography>
                              ))}
                            </Box>
                          ) : (
                            'No players assigned'
                          )}
                        </TableCell>
                        {(tournament.status === 'in_progress' || tournament.status === 'completed') && (
                          <>
                            <TableCell align="right">{team.total_score !== undefined ? team.total_score : 'N/A'}</TableCell>
                            <TableCell align="right">{team.position !== undefined ? team.position : 'N/A'}</TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        )}

        <TabPanel value={tabValue} index={teams.length > 0 ? 3 : 2}>
          <Typography variant="h6" gutterBottom>Rounds</Typography>
          
          {rounds.length > 0 ? (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Round</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rounds.map((round) => (
                    <TableRow key={round.id} hover>
                      <TableCell>Round {round.round_number}</TableCell>
                      <TableCell>{formatDate(round.date)}</TableCell>
                      <TableCell>
                        <Chip
                          label={getStatusLabel(round.status)}
                          color={getStatusChipColor(round.status) as any}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          variant="outlined"
                          component={Link}
                          to={`/tournaments/${tournament.id}/rounds/${round.id}`}
                          disabled={round.status === 'scheduled'}
                        >
                          View Scores
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box sx={{ textAlign: 'center', py: 3 }}>
              <Typography variant="body1">
                No rounds have been scheduled for this tournament yet.
              </Typography>
            </Box>
          )}
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default TournamentDetails;
