// Teams.tsx
import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  Tabs, 
  Tab, 
  List, 
  ListItem, 
  ListItemText, 
  Avatar, 
  Paper, 
  TextField,
  InputAdornment,
  CircularProgress
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { TeamWithPlayers, TeamService} from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';
import SearchIcon from '@mui/icons-material/Search';

const Teams: React.FC = () => {
  const { user } = useAuth();
  const supabase = useSupabase();
  const [activeTab, setActiveTab] = useState(0);
  const [myTeam, setMyTeam] = useState<TeamWithPlayers | null>(null);
  const [allTeams, setAllTeams] = useState<TeamWithPlayers[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const teamService = new TeamService(supabase);

  useEffect(() => {
    const fetchData = async () => {
      if (!user?.id) return;
      
      try {
        setLoading(true);
        
        // Fetch user's team
        const userTeam = await teamService.getTeamWithPlayers(user.id);
        setMyTeam(userTeam);
        
        // Fetch all teams
        const teams = await teamService.getAllTeams();
        const teamsWithPlayers = await Promise.all(
          teams.map(team => teamService.getTeamWithPlayers(team.id))
        );

        setAllTeams(teamsWithPlayers.filter(team => team !== null) as TeamWithPlayers[]);
        
      } catch (error) {
        console.error('Error fetching team data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user?.id]);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const filteredTeams = allTeams.filter(team => 
    team.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    team?.team_players?.some(tp => 
      tp.player_name.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Typography variant="h4" gutterBottom>
        Teams
      </Typography>
      
      <Paper sx={{ mb: 3 }}>
        <Tabs 
          value={activeTab} 
          onChange={handleTabChange}
          variant="fullWidth"
        >
          <Tab label="My Team" />
          <Tab label="All Teams" />
        </Tabs>
      </Paper>

      {activeTab === 0 ? (
        // My Team Tab
        <Paper sx={{ p: 3 }}>
          {myTeam ? (
            <>
              <Typography variant="h5" gutterBottom>
                {myTeam.name}
              </Typography>
              <List>
                {myTeam?.team_players?.sort((a, b) => a.position - b.position)?.map((member) => (
                    <ListItem key={member.id}>
                      <Avatar sx={{ mr: 2 }}>{member.position}</Avatar>
                      <ListItemText
                        primary={member.player_name}
                        secondary={`Position: ${member.position} | Index: ${member.player_index}`}
                      />
                    </ListItem>
                  ))}
              </List>
            </>
          ) : (
            <Typography>No team assigned</Typography>
          )}
        </Paper>
      ) : (
        // All Teams Tab
        <Box>
          <TextField
            fullWidth
            variant="outlined"
            placeholder="Search teams or players..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ mb: 3 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
          
          {filteredTeams.map((team) => (
            <Paper key={team.id} sx={{ mb: 3, p: 2 }}>
              <Typography variant="h6" gutterBottom>
                {team.name}
              </Typography>
              <List>
                {team?.team_players?.sort((a, b) => a.position - b.position)?.map((member) => (
                    <ListItem key={member.id} sx={{ pl: 4 }}>
                      <Avatar sx={{ mr: 2, width: 32, height: 32, fontSize: '0.875rem' }}>
                        {member.position}
                      </Avatar>
                      <ListItemText
                        primary={member.player_name}
                        secondary={`Index: ${member.player_index}`}
                      />
                    </ListItem>
                  ))}
              </List>
            </Paper>
          ))}
        </Box>
      )}
    </Box>
  );
};

export default Teams;