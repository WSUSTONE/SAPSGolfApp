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
import { useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { Team, TeamMember } from '../types/team';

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
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<any[]>([]);
  const [myTeam, setMyTeam] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [playerData, setPlayerData] = useState<any>(null);
  const [currentSeason, setCurrentSeason] = useState<any>(null);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  useEffect(() => {
    const fetchTeamsData = async () => {
      setLoading(true);
      try {
        if (user) {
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
                team_members(*, players(*))
              `)
              .eq('season_id', seasonData.id)
              .order('rank', { ascending: true });

            if (teamsError) throw teamsError;
            setTeams(teamsData || []);

            if (playerData) {
              // Fetch the player's team
              const { data: teamMemberData, error: teamMemberError } = await supabase
                .from('team_members')
                .select(`
                  *,
                  teams(*)
                `)
                .eq('player_id', playerData.id)
                .eq('teams.season_id', seasonData.id)
                .single();

              if (teamMemberError && teamMemberError.code !== 'PGRST116') throw teamMemberError;
              
              if (teamMemberData) {
                // Find the full team data including all members
                const fullTeamData = teamsData?.find(team => team.id === teamMemberData.team_id);
                setMyTeam(fullTeamData);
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
                        {myTeam.team_members
                          .sort((a: any, b: any) => a.rank - b.rank)
                          .map((member: any) => (
                            <ListItem key={member.id} component="div">
                              <ListItemAvatar>
                                <Avatar>
                                  <PersonIcon />
                                </Avatar>
                              </ListItemAvatar>
                              <ListItemText
                                primary={member.players.name}
                                secondary={`Rank: ${member.rank} | Index: ${member.players.index}`}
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
              {filterTeams(teams).length > 0 ? (
                <Grid container spacing={3}>
                  {filterTeams(teams).map((team) => (
                    <Grid item xs={12} md={6} key={team.id}>
                      <Card>
                        <CardHeader 
                          title={team.name} 
                          subheader={`Rank: ${team.rank}`}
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
                            {team.team_members
                              .sort((a: any, b: any) => a.rank - b.rank)
                              .map((member: any) => (
                                <ListItem key={member.id} component="div">
                                  <ListItemText
                                    primary={member.players.name}
                                    secondary={`Rank: ${member.rank}`}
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
