// Teams.tsx
import React, { useState, useMemo, useEffect } from 'react';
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
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Alert,
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { useTeams, DisplayTeam } from '../hooks/useTeams';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import { AdminTeamService } from '@saps-golf/core';
import MainHero from '../components/common/MainHero';
import { RookieChip } from '../components/RookieChip';

interface Season {
  id: string;
  name: string;
  is_active: boolean | null;
}

const Teams: React.FC = () => {
  const { player, isLinked } = useAuth();
  const supabase = useSupabase();
  const log = useDebugLogger('teams', 'TeamsPage');
  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [seasonsLoading, setSeasonsLoading] = useState(true);
  const { teams: allTeams, loading, error, refetch } = useTeams(selectedSeasonId || undefined);

  const myTeam = useMemo(() => {
    if (!isLinked || !player?.id || !allTeams) return null;
    return allTeams.find(team => 
        team.team_players.some(teamPlayer => teamPlayer.player_id === player.id)
    ) || null;
  }, [allTeams, player?.id, isLinked]);

  // Check if current player is in position 1 (captain)
  const isCaptain = useMemo(() => {
    if (!myTeam || !player?.id) return false;
    const myPlayerEntry = myTeam.team_players.find(tp => tp.player_id === player.id);
    return myPlayerEntry?.position === 1;
  }, [myTeam, player?.id]);

  // Team name editing state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);

  // Fetch seasons on component mount
  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        setSeasonsLoading(true);
        const { data, error } = await supabase
          .from('seasons')
          .select('id, name, is_active')
          .order('is_active', { ascending: false })
          .order('name', { ascending: false });

        if (error) throw error;

        setSeasons(data || []);
        
        // Set active season as default
        const activeSeason = data?.find(season => season.is_active);
        if (activeSeason) {
          setSelectedSeasonId(activeSeason.id);
        } else if (data && data.length > 0) {
          setSelectedSeasonId(data[0].id);
        }
      } catch (err) {
        log('Error fetching seasons:', err);
      } finally {
        setSeasonsLoading(false);
      }
    };

    fetchSeasons();
  }, [supabase, log]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const filteredTeams = allTeams.filter((team: DisplayTeam) => 
    team.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    team?.team_players?.some(tp => 
      tp.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  const handleOpenEditDialog = () => {
    if (myTeam) {
      setNewTeamName(myTeam.name);
      setEditError(null);
      setEditDialogOpen(true);
    }
  };

  const handleCloseEditDialog = () => {
    setEditDialogOpen(false);
    setEditError(null);
    setNewTeamName('');
  };

  const handleSaveTeamName = async () => {
    if (!myTeam || !player?.id) return;
    
    const trimmedName = newTeamName.trim();
    if (!trimmedName) {
      setEditError('Team name is required');
      return;
    }

    setEditLoading(true);
    setEditError(null);

    try {
      const teamService = new AdminTeamService(supabase);
      
      const result = await teamService.updateTeamName(myTeam.id, player.id, trimmedName);
      
      if (!result.success) {
        throw result.error || new Error('Failed to update team name');
      }

      // Refresh teams to show updated name
      await refetch();
      
      handleCloseEditDialog();
    } catch (err: any) {
      setEditError(err.message || 'Failed to update team name');
    } finally {
      setEditLoading(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="40vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="error" gutterBottom>Error loading teams: {error.message}</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Teams"
        subtitle={`${filteredTeams.length} ${filteredTeams.length === 1 ? 'team' : 'teams'}`}
      />
      
      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <FormControl fullWidth size="small">
          <InputLabel id="season-select-label">Season</InputLabel>
          <Select
            labelId="season-select-label"
            value={selectedSeasonId}
            label="Season"
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            disabled={seasonsLoading}
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active ? '(Active)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Paper>
      
      <Paper sx={{ mb: { xs: 2, sm: 3 } }}>
        <Tabs 
          value={activeTab} 
          onChange={handleTabChange}
          variant="fullWidth"
        >
          <Tab label="My Team" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }} />
          <Tab label="All Teams" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }} />
        </Tabs>
      </Paper>

      {activeTab === 0 ? (
        // My Team Tab
        <Paper sx={{ p: { xs: 2, sm: 3 } }}>
          {myTeam ? (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <Typography variant="h5" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                  {myTeam?.name}
                </Typography>
                {isCaptain && (
                  <IconButton 
                    onClick={handleOpenEditDialog}
                    size="small"
                    color="primary"
                    aria-label="Edit team name"
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
              <List disablePadding>
                {myTeam?.team_players?.sort((a, b) => a.position - b.position)?.map((member) => (
                  <ListItem key={member.id} sx={{ px: { xs: 0, sm: 2 } }}>
                    <Avatar sx={{ mr: { xs: 1, sm: 2 }, width: { xs: 32, sm: 40 }, height: { xs: 32, sm: 40 }, fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                      {member.position}
                    </Avatar>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <span>{member.name}</span>
                          {member.year_joined === new Date().getFullYear() && <RookieChip />}
                        </Box>
                      }
                      secondary={`Position: ${member.position} | Index: ${member.index}`}
                      primaryTypographyProps={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}
                      secondaryTypographyProps={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}
                    />
                  </ListItem>
                ))}
              </List>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">No team assigned</Typography>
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
            sx={{ mb: { xs: 2, sm: 3 } }}
            size="small"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
          
          <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>
            {filteredTeams.map((team) => (
              <Grid item xs={12} sm={6} md={4} key={team.id}>
                <Paper sx={{ p: { xs: 1.5, sm: 2 }, height: '100%' }}>
                  <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                    {team.name}
                  </Typography>
                  <List dense disablePadding>
                    {team?.team_players?.sort((a, b) => a.position - b.position)?.map((member) => (
                      <ListItem key={member.id} sx={{ px: 0 }}>
                        <Avatar sx={{ mr: 1, width: 28, height: 28, fontSize: '0.75rem' }}>
                          {member.position}
                        </Avatar>
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                              <span>{member.name}</span>
                              {member.year_joined === new Date().getFullYear() && <RookieChip />}
                            </Box>
                          }
                          secondary={`Index: ${member.index}`}
                          primaryTypographyProps={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}
                          secondaryTypographyProps={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}
                        />
                      </ListItem>
                    ))}
                  </List>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
      
      {/* Edit Team Name Dialog */}
      <Dialog open={editDialogOpen} onClose={handleCloseEditDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Team Name</DialogTitle>
        <DialogContent>
          {editError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {editError}
            </Alert>
          )}
          <TextField
            fullWidth
            label="Team Name"
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            margin="normal"
            disabled={editLoading}
            autoFocus
            inputProps={{ maxLength: 50 }}
            helperText={`${newTeamName.length}/50`}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseEditDialog} disabled={editLoading}>
            Cancel
          </Button>
          <Button 
            onClick={handleSaveTeamName} 
            variant="contained" 
            disabled={editLoading || !newTeamName.trim()}
          >
            {editLoading ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Teams;