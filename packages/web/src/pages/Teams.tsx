// Teams.tsx
import React, { useState, useMemo } from 'react';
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
  CircularProgress,
  Grid
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { useTeams, DisplayTeam } from '../hooks/useTeams';
import SearchIcon from '@mui/icons-material/Search';

const Teams: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const { teams: allTeams, loading, error } = useTeams();

  const myTeam = useMemo(() => {
    if (!user?.id || !allTeams) return null;
    return allTeams.find(team => 
        team.team_players.some(player => player.player_id === user.id)
    ) || null;
  }, [allTeams, user?.id]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const filteredTeams = allTeams.filter((team: DisplayTeam) => 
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

  if (error) {
    return (
      <Box p={3}>
        <Typography color="error">Error loading teams: {error.message}</Typography>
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
                {myTeam?.name}
              </Typography>
              <Grid container spacing={2}>
                {myTeam?.team_players?.sort((a, b) => a.position - b.position)?.map((member) => (
                  <ListItem key={member.id}>
                    <Avatar sx={{ mr: 2 }}>{member.position}</Avatar>
                    <ListItemText
                      primary={member.player_name}
                      secondary={`Position: ${member.position} | Index: ${member.player_index}`}
                    />
                  </ListItem>
                ))}
              </Grid>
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