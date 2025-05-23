import React, { useState } from 'react';
import {
  Typography,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid,
  Paper,
  Select,
  MenuItem,
  Chip,
  FormControl,
  InputLabel
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';

interface TeamManagementProps {
  teams: any[];
  players: any[];
  seasons: any[];
  onTeamUpdated: () => void;
  onDeleteConfirm: (type: string, id: string, name: string) => void;
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TeamManagement: React.FC<TeamManagementProps> = ({
  teams,
  players,
  seasons,
  onTeamUpdated,
  onDeleteConfirm,
  setNotification
}) => {
  // Dialog state
  const [teamDialog, setTeamDialog] = useState(false);
  
  // Form state
  const [teamForm, setTeamForm] = useState({
    id: '',
    name: '',
    seasonId: '',
    members: [] as any[]
  });

  const handleOpenTeamDialog = (team?: any) => {
    if (team) {
      setTeamForm({
        id: team.id,
        name: team.name,
        seasonId: team.season_id,
        members: team.team_players || []
      });
    } else {
      const activeSeason = seasons.find(season => season.is_active);
      setTeamForm({
        id: '',
        name: '',
        seasonId: activeSeason?.id || '',
        members: []
      });
    }
    setTeamDialog(true);
  };

  const handleSaveTeam = async () => {
    try {
      const { id, name, seasonId, members } = teamForm;
      
      // Validate form
      if (!name) {
        throw new Error('Team name is required');
      }
      
      if (!seasonId) {
        throw new Error('Season is required');
      }
      
      if (members.length === 0) {
        throw new Error('Team must have at least one member');
      }
      
      // Sort members by index (lowest to highest) and assign ranks
      const sortedMembers = [...members].sort((a, b) => {
        const indexA = a.players?.index || 999;
        const indexB = b.players?.index || 999;
        return indexA - indexB;
      });
      
      // Assign ranks based on sorted order
      const rankedMembers = sortedMembers.map((member, index) => ({
        ...member,
        rank: index + 1
      }));
      
      // Update the form with sorted and ranked members
      setTeamForm(prev => ({ ...prev, members: rankedMembers }));
      
      // Check for duplicate ranks (should not happen with our sorting logic, but just in case)
      const ranks = rankedMembers.map(m => m.rank);
      const uniqueRanks = [...new Set(ranks)];
      if (ranks.length !== uniqueRanks.length) {
        throw new Error('Each player must have a unique rank');
      }
      
      let teamId = id;
      let error;
      
      if (id) {
        // Update existing team
        ({ error } = await supabase
          .from('teams')
          .update({
            name,
            season_id: seasonId
          })
          .eq('id', id));
      } else {
        // Create new team
        const { data, error: createError } = await supabase
          .from('teams')
          .insert({
            name,
            season_id: seasonId
          })
          .select()
          .single();
        
        if (createError) throw createError;
        teamId = data.id;
      }
      
      if (error) throw error;
      
      // Handle team members
      if (id) {
        // For existing team, first delete all existing members
        const { error: deleteError } = await supabase
          .from('team_players')
          .delete()
          .eq('team_id', id);
        
        if (deleteError) throw deleteError;
      }
      
      // Add all team members using the sorted and ranked members
      const teamPlayers = rankedMembers.map(member => ({
        team_id: teamId,
        player_id: member.player_id || member.players?.id,
        rank: member.rank
      }));
      
      const { error: membersError } = await supabase
        .from('team_players')
        .insert(teamPlayers);
      
      if (membersError) throw membersError;
      
      setNotification({
        show: true,
        message: `Team ${id ? 'updated' : 'created'} successfully`,
        severity: 'success'
      });
      
      setTeamDialog(false);
      // Refresh data
      onTeamUpdated();
    } catch (error: any) {
      console.error('Error saving team:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save team',
        severity: 'error'
      });
    }
  };

  const filterTeams = (searchQuery: string) => {
    if (!searchQuery) return teams;
    return teams.filter(team => 
      team.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  return (
    <>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenTeamDialog()}
        >
          Add Team
        </Button>
      </Box>

      {seasons.some(season => season.is_active) ? (
        <List>
          {teams.map((team) => (
            <React.Fragment key={team.id}>
              <ListItem>
                <Box sx={{ flex: 1 }}>
                  {/* Primary text */}
                  <Typography variant="body1" component="div">
                    {team.name}
                  </Typography>
                  
                  {/* Secondary text - replaced ListItemText with direct Typography */}
                  <Typography variant="body2" color="text.secondary" component="div">
                    Rank: {team.rank} | Members: {team.team_players?.length || 0}
                  </Typography>
                  
                  {/* Team members chips */}
                  <Box sx={{ mt: 1 }}>
                    {team.team_players?.map((member: any) => {
                      // Find the matching player from the players prop
                      const player = players.find(p => p.id === member.player_id);
                      const playerName = player ? player.name : 'Unknown';
                      return (
                        <Chip 
                          key={member.id}
                          label={`${playerName} (${member.rank})`}
                          size="small" 
                          sx={{ mr: 0.5, mb: 0.5 }} 
                        />
                      );
                    })}
                  </Box>
                </Box>
                <ListItemSecondaryAction>
                  <IconButton edge="end" onClick={() => handleOpenTeamDialog(team)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton edge="end" onClick={() => onDeleteConfirm('team', team.id, team.name)}>
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
              <Divider />
            </React.Fragment>
          ))}
        </List>
      ) : (
        <Box textAlign="center" p={3}>
          <Typography variant="body2">
            No active season. Please create or activate a season first.
          </Typography>
        </Box>
      )}

      {/* Team Dialog */}
      <Dialog open={teamDialog} onClose={() => setTeamDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>{teamForm.id ? 'Edit Team' : 'Add Team'}</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 1 }}>
            <Box sx={{ mb: 2 }}>
              <TextField
                fullWidth
                label="Team Name"
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                required
              />
            </Box>
            
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle1" gutterBottom>Team Members</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Players are automatically ranked based on their handicap index (lowest to highest).
              </Typography>
              <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                {teamForm.members.length > 0 ? (
                  <List>
                    {teamForm.members.map((member: any, index: number) => (
                      <ListItem key={member.id || index} sx={{ mb: 1 }}>
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center">
                              <Typography variant="body1">
                                {member.playerName || players.find(p => p.id === member.player_id)?.name || 'Select Player'}
                              </Typography>
                              {(member.players || players.find(p => p.id === member.player_id)) && (
                                <Chip 
                                  size="small" 
                                  label={member.players?.is_active || players.find(p => p.id === member.player_id)?.is_active ? 'Active' : 'Inactive'}
                                  color={member.players?.is_active || players.find(p => p.id === member.player_id)?.is_active ? 'success' : 'default'}
                                  sx={{ ml: 1, height: 20 }}
                                />
                              )}
                            </Box>
                          }
                        />
                        <Box display="flex" alignItems="center" sx={{ mr: 2 }}>
                          <Typography variant="body2" sx={{ mr: 1 }}>Rank:</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {member.rank} <Chip size="small" label="Auto" color="info" sx={{ ml: 1, height: 20 }} />
                          </Typography>
                        </Box>
                        <IconButton
                          edge="end"
                          onClick={() => {
                            const updatedMembers = [...teamForm.members];
                            updatedMembers.splice(index, 1);
                            setTeamForm({ ...teamForm, members: updatedMembers });
                          }}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </ListItem>
                    ))}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary" align="center">
                    No team members added yet.
                  </Typography>
                )}
                
                <Box sx={{ mt: 2 }}>
                  <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={() => {
                      // Open player selection dialog
                      // Include all players, not just active ones
                      const availablePlayers = players.filter(player => 
                        !teamForm.members.some(member => 
                          (member.player_id === player.id) || 
                          (member.players && member.players.id === player.id)
                        )
                      );
                      
                      if (availablePlayers.length > 0) {
                        // Add first available player to the team
                        const newMember = {
                          player_id: availablePlayers[0].id,
                          players: availablePlayers[0],
                          playerName: availablePlayers[0].name,
                          rank: 0, // Temporary rank, will be recalculated
                          team_id: teamForm.id
                        };
                        
                        // Add the new member and then sort all members by index
                        const updatedMembers = [...teamForm.members, newMember];
                        
                        // Sort members by index (lowest to highest)
                        const sortedMembers = updatedMembers.sort((a, b) => {
                          const indexA = a.players?.index || 999;
                          const indexB = b.players?.index || 999;
                          return indexA - indexB;
                        });
                        
                        // Assign ranks based on sorted order
                        const rankedMembers = sortedMembers.map((member, index) => ({
                          ...member,
                          rank: index + 1
                        }));
                        
                        setTeamForm({
                          ...teamForm,
                          members: rankedMembers
                        });
                      } else {
                        setNotification({
                          show: true,
                          message: 'No more players available to add to this team',
                          severity: 'warning'
                        });
                      }
                    }}
                  >
                    Add Player
                  </Button>
                </Box>
              </Paper>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTeamDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSaveTeam} color="primary" startIcon={<SaveIcon />}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default TeamManagement;
