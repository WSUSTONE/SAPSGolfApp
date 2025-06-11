import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  Chip,
  Button,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton,
  Tabs,
  Tab
} from '@mui/material';
import {
  Search as SearchIcon,
  Group as GroupIcon,
  Person as PersonIcon,
  EmojiEvents as EmojiEventsIcon
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { Team, TeamMember } from '@saps-golf/shared';

// Define the MatchResult interface to match our database schema
interface MatchResult {
  id?: string;
  match_id: string;
  player_id: string;
  gross_score: number;
  net_score: number;
  points: number;
  created_at?: string;
  updated_at?: string;
}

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
      id={`teams-tabpanel-${index}`}
      aria-labelledby={`teams-tab-${index}`}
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

const Teams = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id: teamId } = useParams<{ id: string }>();
  const [tabValue, setTabValue] = useState(teamId ? 1 : 0); // Set to Teams tab if teamId is provided
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<any[]>([]);
  const [myTeam, setMyTeam] = useState<any>(null);
  const [selectedTeam, setSelectedTeam] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [playerData, setPlayerData] = useState<any>(null);
  const [currentSeason, setCurrentSeason] = useState<any>(null);
  const supabase = useSupabase();
  
  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  useEffect(() => {
    const fetchTeamsData = async () => {
      setLoading(true);
      try {
        if (user && user.email) {
          // Fetch player data first
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError) throw playerError;
          setPlayerData(playerData);

          // Fetch current active season
          const { data: seasonData, error: seasonError } = await supabase
            .from('seasons')
            .select('*')
            .eq('is_active', true)
            .single();

          if (seasonError && seasonError.code !== 'PGRST116') throw seasonError;
          setCurrentSeason(seasonData);

          if (seasonData) {
            // Fetch all teams for the current season
            const { data: teamsData, error: teamsError } = await supabase
              .from('teams')
              .select(`
                *,
                team_players (*, players (*)),
                season:seasons (*)
              `)
              .eq('season_id', seasonData.id);

            if (teamsError) throw teamsError;
            
            // Fetch completed matches for the current season
            const { data: matchesData, error: matchesError } = await supabase
              .from('matches')
              .select('id, season_id, home_team_id, away_team_id, date, status')
              .eq('season_id', seasonData.id)
              .eq('status', 'completed');
              
            if (matchesError) throw matchesError;
            
            // Fetch match results for these matches
            let matchResults: MatchResult[] = [];
            if (matchesData && matchesData.length > 0) {
              const matchIds = matchesData.map(match => match.id);
              
              // Fetch from player_matches table
              const { data: playerMatchesData, error: playerMatchesError } = await supabase
                .from('player_matches')
                .select('*')
                .in('match_id', matchIds);
                
              if (playerMatchesError) {
                console.error('Error fetching player_matches:', playerMatchesError);
              } else {
                matchResults = playerMatchesData || [];
              }
            }
            
            // Calculate team statistics from match results
            const teamsWithStats = teamsData?.map(team => {
              // Get all players on this team
              const teamPlayerIds = team.team_players?.map((tp: any) => tp.player_id) || [];
              
              // Get matches for this team
              const teamMatches = matchesData?.filter(match => 
                match.home_team_id === team.id || match.away_team_id === team.id
              ) || [];
              
              // Calculate points per match
              const matchPoints = teamMatches.map(match => {
                // Get results for this match
                const matchPlayerResults = matchResults.filter(result => 
                  teamPlayerIds.includes(result.player_id) && 
                  result.match_id === match.id
                );
                
                // Get top 4 scores for this match
                return matchPlayerResults
                  .map(result => result.points || 0)
                  .sort((a, b) => b - a) // Sort in descending order
                  .slice(0, 4) // Take top 4 scores
                  .reduce((sum, points) => sum + points, 0);
              });
              
              // Calculate team totals
              const totalPoints = matchPoints.reduce((sum, points) => sum + points, 0);
              const totalMatches = teamMatches.length;
              const averagePoints = totalMatches > 0 ? totalPoints / totalMatches : 0;
              
              return {
                ...team,
                total_points: totalPoints,
                matches_played: totalMatches,
                average_points: averagePoints
              };
            }) || [];
            
            setTeams(teamsWithStats);

            // If teamId is provided in URL, find and set the selected team
            if (teamId) {
              const team = teamsWithStats?.find(t => t.id === teamId);
              if (team) {
                setSelectedTeam(team);
              }
            }

            if (playerData) {
              console.log('Fetching team for player:', playerData.id, 'in season:', seasonData.id);
              
              // Fetch the player's team
              const { data: teamMemberData, error: teamMemberError } = await supabase
                .from('team_players')
                .select(`
                  *,
                  teams(*)
                `)
                .eq('player_id', playerData.id)
                .single();
              
              console.log('Team player query result:', teamMemberData, teamMemberError);

              if (teamMemberError && teamMemberError.code !== 'PGRST116') throw teamMemberError;
              
              if (teamMemberData) {
                // Make sure we're getting the team for the current season
                if (teamMemberData.teams && teamMemberData.teams.season_id === seasonData.id) {
                  // Find the full team data including all members and statistics
                  const fullTeamData = teamsWithStats?.find(team => team.id === teamMemberData.teams.id);
                  if (fullTeamData) {
                    console.log('Found player team for current season:', fullTeamData);
                    setMyTeam(fullTeamData);
                  } else {
                    console.log('Team data not found for player team:', teamMemberData);
                  }
                } else {
                  // Try to find the team directly from the teams data with statistics
                  const playerTeams = teamsWithStats?.filter(team => 
                    team.team_players?.some((member: any) => member.player_id === playerData.id)
                  );
                  
                  if (playerTeams && playerTeams.length > 0) {
                    console.log('Found player team by filtering team members:', playerTeams[0]);
                    setMyTeam(playerTeams[0]);
                  } else {
                    console.log('No team found for player in current season');
                  }
                }
              } else {
                // Try a different approach - look through all teams with statistics for this player
                const playerTeams = teamsWithStats?.filter(team => 
                  team.team_players?.some((member: any) => member.player_id === playerData.id)
                );
                
                if (playerTeams && playerTeams.length > 0) {
                  console.log('Found player team by filtering all teams:', playerTeams[0]);
                  setMyTeam(playerTeams[0]);
                } else {
                  console.log('No team membership found for player:', playerData.id);
                }
              }
            }
          }
        }
      } catch (error) {
        console.error('Error fetching teams data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTeamsData();
  }, [user]);

  const filterTeams = (teams: any[]) => {
    if (!searchQuery) return teams;
    
    return teams.filter(team => 
      team.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      team.team_members.some((member: any) => 
        member.players?.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    );
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Teams
      </Typography>
      
      {currentSeason ? (
        <>
          <Typography variant="subtitle1" color="text.secondary" gutterBottom>
            Season: {currentSeason.name}
          </Typography>
          
          <Paper elevation={2}>
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs value={tabValue} onChange={handleTabChange} aria-label="teams tabs">
                <Tab label="My Team" id="teams-tab-0" aria-controls="teams-tabpanel-0" />
                <Tab label="All Teams" id="teams-tab-1" aria-controls="teams-tabpanel-1" />
                <Tab label="Standings" id="teams-tab-2" aria-controls="teams-tabpanel-2" />
              </Tabs>
            </Box>

            <Box sx={{ p: 2 }}>
              <TextField
                fullWidth
                variant="outlined"
                placeholder="Search teams or players..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
                size="small"
              />
            </Box>

            <TabPanel value={tabValue} index={0}>
              {myTeam ? (
                <Box>
                  <Card elevation={3} sx={{ mb: 3 }}>
                    <CardHeader 
                      title={myTeam.name} 
                      subheader={`Rank: ${myTeam.rank}`}
                      avatar={
                        <Avatar sx={{ bgcolor: 'primary.main' }}>
                          <GroupIcon />
                        </Avatar>
                      }
                      action={
                        <Chip 
                          label={`${myTeam.total_points || 0} Points`} 
                          color="primary" 
                          variant="outlined"
                        />
                      }
                    />
                    <Divider />
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        Team Members
                      </Typography>
                      <List>
                        {myTeam.team_players
                          .sort((a: any, b: any) => a.position - b.position)
                          .map((member: any) => (
                            <ListItem key={member.id} component="div">
                              <ListItemAvatar>
                                <Avatar>
                                  <PersonIcon />
                                </Avatar>
                              </ListItemAvatar>
                              <ListItemText
                                primary={member.players?.name || 'Unknown Player'}
                                secondary={`Position: ${member.position} | Index: ${member.players?.index || 'N/A'}`}
                              />
                              {member.player_id === playerData?.id && (
                                <Chip label="You" color="primary" size="small" />
                              )}
                            </ListItem>
                          ))}
                      </List>
                    </CardContent>
                  </Card>

                  <Typography variant="h6" gutterBottom>
                    Upcoming Matches
                  </Typography>
                  
                  {/* Placeholder for upcoming team matches */}
                  <Box textAlign="center" p={3}>
                    <Typography variant="body1" color="text.secondary">
                      No upcoming team matches scheduled
                    </Typography>
                  </Box>
                </Box>
              ) : (
                <Box textAlign="center" p={3}>
                  <Typography variant="h6">
                    You are not currently assigned to a team
                  </Typography>
                  <Typography variant="body1" color="text.secondary" paragraph>
                    Contact an administrator to be assigned to a team for the current season.
                  </Typography>
                </Box>
              )}
            </TabPanel>

            <TabPanel value={tabValue} index={1}>
              {/* If a team ID was provided in the URL, show that team prominently */}
              {selectedTeam && (
                <Box mb={4}>
                  <Typography variant="h5" gutterBottom>
                    Selected Team
                  </Typography>
                  <Card elevation={3}>
                    <CardHeader 
                      title={selectedTeam.name} 
                      subheader={`Season: ${selectedTeam.season?.name || 'Current Season'}`}
                      avatar={
                        <Avatar sx={{ bgcolor: 'primary.main' }}>
                          <GroupIcon />
                        </Avatar>
                      }
                      action={
                        <Chip 
                          label={`${selectedTeam.total_points || 0} Points`} 
                          color="primary" 
                          variant="outlined"
                        />
                      }
                    />
                    <Divider />
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        Team Members
                      </Typography>
                      <List>
                        {selectedTeam.team_players && selectedTeam.team_players
                          .sort((a: any, b: any) => (a.position || 999) - (b.position || 999))
                          .map((member: any) => (
                            <ListItem key={member.id}>
                              <ListItemAvatar>
                                <Avatar>
                                  <PersonIcon />
                                </Avatar>
                              </ListItemAvatar>
                              <ListItemText 
                                primary={member.players?.name || 'Unknown Player'}
                                secondary={`Position: ${member.position || 'N/A'} | Index: ${member.players?.index || 'N/A'}`}
                              />
                              {member.player_id === playerData?.id && (
                                <Chip label="You" color="primary" size="small" />
                              )}
                            </ListItem>
                          ))}
                      </List>
                    </CardContent>
                  </Card>
                </Box>
              )}
              
              <Typography variant="h5" gutterBottom>
                All Teams
              </Typography>
              {filterTeams(teams).length > 0 ? (
                <Grid container spacing={3}>
                  {filterTeams(teams).map((team) => (
                    <Grid sx={{ gridColumn: { xs: 'span 12', md: 'span 6' } }} key={team.id}>
                      <Card>
                        <CardHeader 
                          title={team.name} 
                          subheader={`Season: ${team.season?.name || 'Current Season'}`}
                          avatar={
                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                              <GroupIcon />
                            </Avatar>
                          }
                          action={
                            <Chip 
                              label={`${team.total_points || 0} Points`} 
                              color="primary" 
                              variant="outlined"
                            />
                          }
                        />
                        <Divider />
                        <CardContent>
                          <List dense>
                            {team.team_players && team.team_players
                              .sort((a: any, b: any) => (a.position || 999) - (b.position || 999))
                              .map((member: any) => (
                                <ListItem key={member.id}>
                                  <ListItemAvatar>
                                    <Avatar>
                                      <PersonIcon />
                                    </Avatar>
                                  </ListItemAvatar>
                                  <ListItemText
                                    primary={member.players?.name || 'Unknown Player'}
                                    secondary={`Position: ${member.position || 'N/A'} | Index: ${member.players?.index || 'N/A'}`}
                                  />
                                  {member.player_id === playerData?.id && (
                                    <Chip label="You" color="primary" size="small" />
                                  )}
                                </ListItem>
                              ))}
                          </List>
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              ) : (
                <Box textAlign="center" p={3}>
                  <Typography variant="body1">
                    No teams found for the current season
                  </Typography>
                </Box>
              )}
            </TabPanel>

            <TabPanel value={tabValue} index={2}>
              {teams.length > 0 ? (
                <Box>
                  <Typography variant="h6" gutterBottom>
                    Team Standings
                  </Typography>
                  <List>
                    {[...teams]
                      .sort((a, b) => (b.total_points || 0) - (a.total_points || 0))
                      .map((team, index) => (
                        <React.Fragment key={team.id}>
                          <ListItem component="div">
                            <ListItemAvatar>
                              <Avatar sx={{ bgcolor: index < 3 ? 'success.main' : 'primary.main' }}>
                                {index === 0 ? (
                                  <EmojiEventsIcon />
                                ) : (
                                  (index + 1)
                                )}
                              </Avatar>
                            </ListItemAvatar>
                            <ListItemText
                              primary={team.name}
                              secondary={`Team Rank: ${team.rank}`}
                            />
                            <Chip 
                              label={`${team.total_points || 0} Points`} 
                              color={index < 3 ? 'success' : 'primary'} 
                              variant={index < 3 ? 'filled' : 'outlined'}
                            />
                          </ListItem>
                          <Divider />
                        </React.Fragment>
                      ))}
                  </List>
                </Box>
              ) : (
                <Box textAlign="center" p={3}>
                  <Typography variant="body1">
                    No team standings available
                  </Typography>
                </Box>
              )}
            </TabPanel>
          </Paper>
        </>
      ) : (
        <Paper elevation={2} sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>
            No Active Season
          </Typography>
          <Typography variant="body1" paragraph>
            There is currently no active season. Teams are created at the beginning of each season.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Please contact an administrator for more information.
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Teams;
