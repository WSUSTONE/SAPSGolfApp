import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  FormHelperText,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Checkbox,
  FormControlLabel,
  Divider,
  useTheme,
  IconButton
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { generateTestData, simulateMatchResults, generateTeams, generateTestPlayers } from '../../utils/generateTestData';
import { resetSeason } from '../../utils/resetSeason';
import { supabase } from '../../utils/supabaseClient';

interface TestDataToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
  fullWidth?: boolean;
}

// Local type definitions to avoid dependency on potentially broken types
interface Team {
  id: string;
  name: string;
  season_id: string;
}

interface Player {
  id: string;
  name: string;
  email?: string;
  index?: number;
}

interface TeamPlayer {
  id?: string;
  team_id: string;
  player_id: string;
  rank: number;
}

// Local implementation of assignPlayersToTeams to handle player assignment functionality
const assignPlayersToTeams = async (
  teams: Team[], 
  players: Player[], 
  playersPerTeam: number | number[]
): Promise<TeamPlayer[]> => {
  if (teams.length === 0) {
    throw new Error('No teams provided for player assignment');
  }
  
  if (players.length === 0) {
    throw new Error('No players provided for assignment');
  }
  
  console.log(`Assigning ${players.length} players to ${teams.length} teams...`);
  
  // If playersPerTeam is a number, convert it to an array with that value for each team
  const playersPerTeamArray: number[] = Array.isArray(playersPerTeam) 
    ? playersPerTeam 
    : Array(teams.length).fill(playersPerTeam);
  
  if (playersPerTeamArray.length !== teams.length) {
    throw new Error(`Players per team array length (${playersPerTeamArray.length}) does not match team count (${teams.length})`);
  }
  
  // Prepare team_players records
  const teamPlayers: TeamPlayer[] = [];
  let playerIndex = 0;
  
  // Randomize players for more even distribution
  const shuffledPlayers = [...players];
  for (let i = shuffledPlayers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPlayers[i], shuffledPlayers[j]] = [shuffledPlayers[j], shuffledPlayers[i]];
  }
  
  // Assign players to teams
  for (let teamIndex = 0; teamIndex < teams.length; teamIndex++) {
    const team = teams[teamIndex];
    const playersNeeded = playersPerTeamArray[teamIndex];
    
    for (let rank = 1; rank <= playersNeeded && playerIndex < shuffledPlayers.length; rank++) {
      const player = shuffledPlayers[playerIndex++];
      
      teamPlayers.push({
        team_id: team.id,
        player_id: player.id,
        rank
      });
    }
  }
  
  // Insert the team player associations into the database
  if (teamPlayers.length > 0) {
    try {
      const { data, error } = await supabase
        .from('team_players')
        .insert(teamPlayers)
        .select();
      
      if (error) {
        console.error('Error creating team player associations:', error);
        throw error;
      }
      
      return data as TeamPlayer[];
    } catch (error) {
      console.error('Exception creating team player associations:', error);
      throw error;
    }
  }
  
  return teamPlayers;
};

const TestDataTools: React.FC<TestDataToolsProps> = ({ setNotification, fullWidth = false }) => {
  const theme = useTheme();
  
  // State for operations
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [generatingTeams, setGeneratingTeams] = useState(false);
  const [generatingPlayers, setGeneratingPlayers] = useState(false);
  const [assigningPlayers, setAssigningPlayers] = useState(false);
  const [assigningTeamPlayers, setAssigningTeamPlayers] = useState(false);
  const [removingOrphans, setRemovingOrphans] = useState(false);
  
  // Dialog states
  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [playerDialogOpen, setPlayerDialogOpen] = useState(false);
  const [singleTeamDialogOpen, setSingleTeamDialogOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [orphanDialogOpen, setOrphanDialogOpen] = useState(false);
  
  // Form states
  const [teamCount, setTeamCount] = useState(4);
  const [playerCount, setPlayerCount] = useState(10);
  const [useTestPlayers, setUseTestPlayers] = useState(true);
  
  // Data states
  const [teams, setTeams] = useState<Team[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<Record<string, {count: number, players: any[]}>>({});
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  
  // Season states
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  
  // Result state
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);

  // Modified to require season selection
  const handleGenerateTestData = async () => {
    // First, check if seasons are loaded
    if (seasons.length === 0) {
      setNotification({
        show: true,
        message: 'No seasons available. Please create a season first.',
        severity: 'error'
      });
      return;
    }
    
    // Open team dialog to select a season
    setTeamDialogOpen(true);
  };
  
  // New function to handle the actual test data generation after season selection
  const executeGenerateTestData = async () => {
    if (!selectedSeason) {
      setNotification({
        show: true,
        message: 'Please select a season first.',
        severity: 'error'
      });
      return;
    }
    
    setGenerating(true);
    setTestResult(null);
    setTeamDialogOpen(false);
    
    try {
      const result = await generateTestData(selectedSeason);
      setTestResult({ success: true, message: 'Test data generated successfully!' });
      setNotification({
        show: true,
        message: 'Test data generated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate test data', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate test data',
        severity: 'error'
      });
    } finally {
      setGenerating(false);
    }
  };
  
  const handleGenerateTeams = async () => {
    if (!selectedSeason) {
      setNotification({
        show: true,
        message: 'Please select a season first',
        severity: 'error'
      });
      return;
    }

    setGeneratingTeams(true);
    setTestResult(null);
    setTeamDialogOpen(false);
    
    try {
      // Pass the selected season ID to the generateTeams function
      const result = await generateTeams(teamCount, false, selectedSeason);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate teams', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate teams',
        severity: 'error'
      });
    } finally {
      setGeneratingTeams(false);
    }
  };
  
  const handleGeneratePlayers = async () => {
    setGeneratingPlayers(true);
    setTestResult(null);
    setPlayerDialogOpen(false);
    
    try {
      const result = await generateTestPlayers(playerCount);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate players', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate players',
        severity: 'error'
      });
    } finally {
      setGeneratingPlayers(false);
    }
  };

  const fetchTeamsAndPlayers = async () => {
    try {
      // Get the active season ID
      const { data: seasons, error: seasonsError } = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .limit(1);
      
      if (seasonsError) throw seasonsError;
      if (!seasons || seasons.length === 0) {
        throw new Error('No active season found. Please create a season first.');
      }
      
      const seasonId = seasons[0].id;
      
      // Get teams for this season
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .eq('season_id', seasonId);
      
      if (teamsError) throw teamsError;
      if (!teamsData || teamsData.length === 0) {
        throw new Error('No teams found for the active season. Please create teams first.');
      }
      
      setTeams(teamsData);
      
      // For each team, get current player count
      const teamPlayersData: {[teamId: string]: {count: number, players: any[]}} = {};
      
      for (const team of teamsData) {
        const { data: players, error: playersError } = await supabase
          .from('team_players')
          .select('*, players:player_id(name)')
          .eq('team_id', team.id);
        
        if (playersError) throw playersError;
        
        teamPlayersData[team.id] = {
          count: players?.length || 0,
          players: players || []
        };
      }
      
      setTeamPlayers(teamPlayersData);
      
      // Set default selection to first team
      if (teamsData.length > 0) {
        setSelectedTeamId(teamsData[0].id);
      }
      
      setSingleTeamDialogOpen(true);
    } catch (error: any) {
      setNotification({
        show: true,
        message: error.message || 'Failed to fetch teams and players',
        severity: 'error'
      });
    }
  };

  const handleAssignPlayersToSingleTeam = async () => {
    setAssigningTeamPlayers(true);
    setSingleTeamDialogOpen(false);
    setTestResult(null);
    
    try {
      // Find the selected team
      const selectedTeam = teams.find(team => team.id === selectedTeamId);
      if (!selectedTeam) {
        throw new Error('Selected team not found');
      }
      
      // Get current player count for this team
      const currentPlayerCount = teamPlayers[selectedTeamId]?.count || 0;
      const playersNeeded = 6 - currentPlayerCount;
      
      if (playersNeeded <= 0) {
        throw new Error(`Team ${selectedTeam.name} already has 6 players. No additional players needed.`);
      }
      
      // Get players that aren't already assigned to this team
      const { data: allPlayers, error: playersError } = await supabase
        .from('players')
        .select('*')
        .order('name');
      
      if (playersError) throw playersError;
      if (!allPlayers || allPlayers.length === 0) {
        throw new Error('No players found. Please add players first.');
      }
      
      // Get all existing team_player records to exclude players already on teams
      const { data: existingTeamPlayers, error: teamPlayersError } = await supabase
        .from('team_players')
        .select('player_id');
      
      if (teamPlayersError) throw teamPlayersError;
      
      // Get players who aren't already on a team
      const assignedPlayerIds = new Set((existingTeamPlayers || []).map(tp => tp.player_id));
      const availablePlayers = allPlayers.filter(p => 
        (useTestPlayers || !p.name.includes('[test]')) && !assignedPlayerIds.has(p.id)
      );
      
      if (availablePlayers.length === 0) {
        throw new Error('No available players found. All players are already assigned to teams.');
      }
      
      // Shuffle available players for random selection
      const shuffledPlayers = [...availablePlayers];
      for (let i = shuffledPlayers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledPlayers[i], shuffledPlayers[j]] = [shuffledPlayers[j], shuffledPlayers[i]];
      }
      
      // Take only the number of players needed
      const playersToAssign = shuffledPlayers.slice(0, playersNeeded);
      
      if (playersToAssign.length === 0) {
        throw new Error('No available players to assign.');
      }
      
      // Get current highest rank for this team
      let nextRank = currentPlayerCount + 1;
      
      // Create team_players records
      const newTeamPlayers = playersToAssign.map(player => ({
        team_id: selectedTeam.id,
        player_id: player.id,
        rank: nextRank++
      }));
      
      // Insert the team player associations into the database
      const { data, error } = await supabase
        .from('team_players')
        .insert(newTeamPlayers)
        .select();
      
      if (error) throw error;
      
      setTestResult({ 
        success: true, 
        message: `Successfully assigned ${playersToAssign.length} players to team ${selectedTeam.name}. Team now has ${currentPlayerCount + playersToAssign.length} players.` 
      });
      
      setNotification({
        show: true,
        message: `Successfully assigned ${playersToAssign.length} players to team ${selectedTeam.name}.`,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to assign players to team', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to assign players to team',
        severity: 'error'
      });
    } finally {
      setAssigningTeamPlayers(false);
    }
  };

  const handleTeamByTeamAssignment = async () => {
    console.log('Starting player assignment process...');
    setAssigningPlayers(true);
    setTestResult(null);
    
    try {
      // Get the active season ID
      const { data: seasons, error: seasonsError } = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .limit(1);
      
      if (seasonsError) throw seasonsError;
      if (!seasons || seasons.length === 0) {
        throw new Error('No active season found. Please create a season first.');
      }
      
      const seasonId = seasons[0].id;
      
      // Get teams for this season
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select('*') // Select all fields to get the complete Team object
        .eq('season_id', seasonId);
      
      if (teamsError) throw teamsError;
      if (!teams || teams.length === 0) {
        throw new Error('No teams found for the active season. Please create teams first.');
      }
      
      // Get players that aren't already assigned
      const { data: allPlayers, error: playersError } = await supabase
        .from('players')
        .select('*') // Select all fields to get the complete Player object
        .order('name');
      
      if (playersError) throw playersError;
      if (!allPlayers || allPlayers.length === 0) {
        throw new Error('No players found. Please add players first.');
      }
      
      // Assign players to teams
      const result = await assignPlayersToTeams(
        teams,
        allPlayers.filter(p => useTestPlayers || !p.name.includes('[test]')),
        6 // Set max 6 players per team
      );
      
      setTestResult({ success: true, message: `Successfully assigned players to teams. ${result.length} player-team associations created.` });
      setNotification({
        show: true,
        message: `Successfully assigned players to teams. ${result.length} player-team associations created.`,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to assign players to teams', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to assign players to teams',
        severity: 'error'
      });
    } finally {
      setAssigningPlayers(false);
    }
  };

  const handleSimulateMatches = async () => {
    setSimulating(true);
    setTestResult(null);
    
    try {
      const result = await simulateMatchResults();
      setTestResult({ success: true, message: 'Match results simulated successfully!' });
      setNotification({
        show: true,
        message: 'Match results simulated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to simulate match results', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to simulate match results',
        severity: 'error'
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleResetSeason = async () => {
    setResetting(true);
    setTestResult(null);
    
    try {
      const result = await resetSeason(selectedSeason || undefined);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: result.success ? 'success' : 'error'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to reset season', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to reset season',
        severity: 'error'
      });
    } finally {
      setResetting(false);
      setResetDialogOpen(false);
    }
  };

  const handleRemoveOrphanPlayers = async () => {
    setRemovingOrphans(true);
    setTestResult(null);
    setOrphanDialogOpen(false);
    
    try {
      // Get the active season ID
      const { data: seasons, error: seasonsError } = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .limit(1);
      
      if (seasonsError) throw seasonsError;
      if (!seasons || seasons.length === 0) {
        throw new Error('No active season found. Please create a season first.');
      }
      
      const seasonId = seasons[0].id;
      
      // Get all teams for this season
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select('id')
        .eq('season_id', seasonId);
      
      if (teamsError) {
        console.error('Error fetching teams:', teamsError);
        throw new Error(`Failed to fetch teams: ${teamsError.message}`);
      }
      
      if (!teams || teams.length === 0) {
        throw new Error('No teams found for the active season. Please create teams first.');
      }
      
      // Get all players assigned to teams in this season
      const { data: teamPlayers, error: teamPlayersError } = await supabase
        .from('team_players')
        .select('player_id')
        .in('team_id', teams.map(team => team.id));
      
      if (teamPlayersError) {
        console.error('Error fetching team players:', teamPlayersError);
        throw new Error(`Failed to fetch team players: ${teamPlayersError.message}`);
      }
      
      // Get the set of player IDs that are assigned to teams
      const assignedPlayerIds = new Set((teamPlayers || []).map(tp => tp.player_id));
      
      // Get all players
      const { data: allPlayers, error: playersError } = await supabase
        .from('players')
        .select('id, name');
      
      if (playersError) {
        console.error('Error fetching players:', playersError);
        throw new Error(`Failed to fetch players: ${playersError.message}`);
      }
      
      if (!allPlayers || allPlayers.length === 0) {
        throw new Error('No players found in the database.');
      }
      
      // Find orphan players (not assigned to any team in the active season)
      const orphanPlayers = allPlayers.filter(player => !assignedPlayerIds.has(player.id));
      
      if (orphanPlayers.length === 0) {
        setTestResult({ success: true, message: 'No orphan players found. All players are assigned to teams.' });
        setNotification({
          show: true,
          message: 'No orphan players found. All players are assigned to teams.',
          severity: 'info'
        });
        return;
      }
      
      console.log(`Found ${orphanPlayers.length} orphan players`);
      
      console.log(`Attempting to delete ${orphanPlayers.length} orphan players`);
      
      // First, delete any records in player_statistics_base that reference these players
      const { error: statsError } = await supabase
        .from('player_statistics_base')
        .delete()
        .in('player_id', orphanPlayers.map(p => p.id));
      
      if (statsError) {
        console.error('Error deleting player statistics:', statsError);
        throw new Error(`Failed to delete player statistics: ${statsError.message}`);
      }
      
      // Next, check for any other tables that might reference players
      // These are known tables with foreign keys to players
      const relatedTables = [
        'player_matches',
        'tournament_players',
        'match_statistics',
        'scores'
      ];
      
      // Delete from each related table
      for (const table of relatedTables) {
        try {
          const { error } = await supabase
            .from(table)
            .delete()
            .in('player_id', orphanPlayers.map(p => p.id));
          
          if (error) {
            console.warn(`Warning: Error deleting from ${table}:`, error);
            // Continue with other tables even if one fails
          }
        } catch (err) {
          // If table doesn't exist, just continue
          console.warn(`Table ${table} might not exist or have other issues:`, err);
        }
      }
      
      // Finally, delete the orphan players
      const { data: deletedData, error: deleteError } = await supabase
        .from('players')
        .delete()
        .in('id', orphanPlayers.map(p => p.id))
        .select();
      
      if (deleteError) {
        console.error('Error deleting orphan players:', deleteError);
        throw new Error(`Failed to delete orphan players: ${deleteError.message}`);
      }
      
      setTestResult({ 
        success: true, 
        message: `Successfully removed ${orphanPlayers.length} orphan players.` 
      });
      
      setNotification({
        show: true,
        message: `Successfully removed ${orphanPlayers.length} orphan players.`,
        severity: 'success'
      });
    } catch (error: any) {
      console.error('Error removing orphan players:', error);
      setTestResult({ success: false, message: 'Failed to remove orphan players', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to remove orphan players',
        severity: 'error'
      });
    } finally {
      setRemovingOrphans(false);
    }
  };

  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        const { data, error } = await supabase
          .from('seasons')
          .select('id, name, is_active')
          .order('start_date', { ascending: false });
        
        if (error) throw error;
        setSeasons(data || []);
        
        // Set the active season as default selected
        const activeSeason = data?.find(season => season.is_active);
        if (activeSeason) {
          setSelectedSeason(activeSeason.id);
        } else if (data && data.length > 0) {
          setSelectedSeason(data[0].id);
        }
      } catch (error) {
        console.error('Error fetching seasons:', error);
      }
    };
    
    fetchSeasons();
  }, []);

  return (
    <Paper sx={{ p: 2, mb: 2, bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : 'grey.100' }}>
      <Typography variant="h6" gutterBottom>
        Test Data Generator
      </Typography>
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary" paragraph>
          These tools help you quickly populate the database with test data for development and testing purposes.
        </Typography>
      </Box>
      
      {/* Team and Player Generation */}
      <Typography variant="subtitle1" gutterBottom sx={{ mt: 3 }}>
        Team & Player Management
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={() => setTeamDialogOpen(true)}
          disabled={generatingTeams}
        >
          {generatingTeams ? <CircularProgress size={24} /> : 'Generate Teams'}
        </Button>
        <Button
          variant="contained"
          color="primary"
          onClick={() => setPlayerDialogOpen(true)}
          disabled={generatingPlayers}
        >
          {generatingPlayers ? <CircularProgress size={24} /> : 'Add Test Players'}
        </Button>
      </Stack>
      
      <Divider sx={{ my: 2 }} />
      
      {/* Player Assignment */}
      <Typography variant="subtitle1" gutterBottom>
        Player Assignment
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={handleTeamByTeamAssignment}
          disabled={assigningPlayers}
        >
          {assigningPlayers ? <CircularProgress size={24} /> : 'Assign All Players to Teams'}
        </Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={fetchTeamsAndPlayers}
          disabled={assigningTeamPlayers}
        >
          {assigningTeamPlayers ? <CircularProgress size={24} /> : 'Fill Teams One by One'}
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={() => setOrphanDialogOpen(true)}
          disabled={removingOrphans}
        >
          {removingOrphans ? <CircularProgress size={24} /> : 'Remove Orphan Players'}
        </Button>
        <FormControlLabel
          control={
            <Checkbox
              checked={useTestPlayers}
              onChange={(e) => setUseTestPlayers(e.target.checked)}
            />
          }
          label="Include test players"
        />
      </Stack>

      <Divider sx={{ my: 2 }} />

      {/* Match Management */}
      <Typography variant="subtitle1" gutterBottom>
        Match Management
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="secondary"
          onClick={handleSimulateMatches}
          disabled={simulating}
        >
          {simulating ? <CircularProgress size={24} /> : 'Simulate Match Results'}
        </Button>
        <Button
          variant="contained"
          color="warning"
          onClick={() => setResetDialogOpen(true)}
          disabled={resetting || seasons.length === 0}
        >
          {resetting ? <CircularProgress size={24} /> : 'Reset Season'}
        </Button>
      </Stack>
      
      <Divider sx={{ my: 2 }} />
      
      {/* Legacy Button */}
      <Typography variant="subtitle1" gutterBottom>
        Legacy Tools
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={handleGenerateTestData}
          disabled={generating}
          fullWidth={fullWidth}
          size="small"
          startIcon={<RefreshIcon />}
        >
          {generating ? <CircularProgress size={20} /> : 'Generate All Test Data (Legacy)'}
        </Button>
      </Stack>
      
      {testResult && (
        <Box sx={{ mt: 2 }}>
          <Alert severity={testResult.success ? 'success' : 'error'}>
            {testResult.message}
          </Alert>
          {testResult.error && (
            <Box sx={{ 
              mt: 2, 
              p: 2, 
              bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)', 
              borderRadius: 1, 
              overflow: 'auto',
              border: 1,
              borderColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)'
            }}>
              <Typography variant="body2" component="pre" sx={{ color: theme.palette.text.primary }}>
                {JSON.stringify(testResult.error, null, 2)}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      
      {/* Generate Teams Dialog */}
      <Dialog open={teamDialogOpen} onClose={() => setTeamDialogOpen(false)}>
        <DialogTitle>Generate Teams</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will create new teams for an existing season. You must select a season below.
          </Typography>
          <Box sx={{ mt: 3 }}>
            <FormControl fullWidth margin="normal">
              <InputLabel id="season-select-label">Season</InputLabel>
              <Select
                labelId="season-select-label"
                id="season-select"
                value={selectedSeason}
                label="Season"
                onChange={(e) => setSelectedSeason(e.target.value as string)}
              >
                {seasons.map(season => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active ? '(Active)' : ''}
                  </MenuItem>
                ))}
              </Select>
              {seasons.length === 0 ? (
                <FormHelperText error>No seasons available. Create a season first.</FormHelperText>
              ) : (
                <FormHelperText>Select a season to add teams to</FormHelperText>
              )}
            </FormControl>
            
            <TextField
              label="Number of Teams"
              type="number"
              fullWidth
              value={teamCount}
              onChange={(e) => setTeamCount(Math.max(2, Math.min(18, parseInt(e.target.value) || 4)))}
              inputProps={{ min: 2, max: 18 }}
              helperText="Enter a number between 2 and 18"
              margin="normal"
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Teams will be created without automatically generating players.
              Use the "Generate Players" tool first if you need test players.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTeamDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleGenerateTeams} 
            color="primary" 
            variant="contained"
            disabled={generatingTeams || !selectedSeason}
          >
            {generatingTeams ? <CircularProgress size={20} /> : 'Generate Teams'}
          </Button>
          {/* Add button for legacy test data generation when coming from that flow */}
          {generating && (
            <Button 
              onClick={executeGenerateTestData} 
              color="secondary" 
              variant="contained"
              disabled={!selectedSeason}
            >
              {generating ? <CircularProgress size={20} /> : 'Generate All Test Data'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Generate Players Dialog */}
      <Dialog open={playerDialogOpen} onClose={() => setPlayerDialogOpen(false)}>
        <DialogTitle>Add Test Players</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will create new test players with random data. These players will be marked with "[test]" in their names.
          </Typography>
          <Box sx={{ mt: 3 }}>
            <TextField
              label="Number of Players"
              type="number"
              fullWidth
              value={playerCount}
              onChange={(e) => setPlayerCount(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))}
              inputProps={{ min: 1, max: 50 }}
              helperText="Enter a number between 1 and 50"
              margin="normal"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPlayerDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleGeneratePlayers} 
            color="primary" 
            variant="contained"
            disabled={generatingPlayers}
          >
            {generatingPlayers ? <CircularProgress size={20} /> : 'Add Test Players'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Single Team Assignment Dialog */}
      <Dialog 
        open={singleTeamDialogOpen} 
        onClose={() => setSingleTeamDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Assign Players to a Team</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            Select a team to add players to. Players will be randomly assigned to fill the team up to 6 players.
          </Typography>
          
          <FormControl fullWidth sx={{ mt: 2, mb: 4 }}>
            <InputLabel id="team-select-label">Team</InputLabel>
            <Select
              labelId="team-select-label"
              value={selectedTeamId}
              label="Team"
              onChange={(e) => setSelectedTeamId(e.target.value)}
            >
              {teams.map((team) => {
                const playerCount = teamPlayers[team.id]?.count || 0;
                const isFull = playerCount >= 6;
                return (
                  <MenuItem 
                    key={team.id} 
                    value={team.id}
                    disabled={isFull}
                  >
                    {team.name} ({playerCount}/6 players){isFull ? ' - FULL' : ''}
                  </MenuItem>
                );
              })}
            </Select>
            <FormHelperText>
              Teams with 6 players are disabled as they are already full
            </FormHelperText>
          </FormControl>
          
          {selectedTeamId && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Current Players for {teams.find(t => t.id === selectedTeamId)?.name}
              </Typography>
              
              {teamPlayers[selectedTeamId]?.count === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No players assigned to this team yet.
                </Typography>
              ) : (
                <TableContainer component={Paper} sx={{ mt: 1, mb: 2 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Rank</TableCell>
                        <TableCell>Player Name</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {teamPlayers[selectedTeamId]?.players.sort((a, b) => a.rank - b.rank).map((player) => (
                        <TableRow key={player.id}>
                          <TableCell>{player.rank}</TableCell>
                          <TableCell>{player.players?.name || 'Unknown'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
              
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                {6 - (teamPlayers[selectedTeamId]?.count || 0)} more player(s) will be added to this team.
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSingleTeamDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleAssignPlayersToSingleTeam} 
            color="primary" 
            variant="contained"
            disabled={!selectedTeamId || assigningTeamPlayers || (teamPlayers[selectedTeamId]?.count || 0) >= 6}
          >
            {assigningTeamPlayers ? <CircularProgress size={20} /> : 'Add Players to Team'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset Season Dialog */}
      <Dialog open={resetDialogOpen} onClose={() => setResetDialogOpen(false)}>
        <DialogTitle>Reset Season</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will reset the selected season by removing all matches and team-player assignments.
            Teams and players will not be deleted, but all their associations will be removed.
          </Typography>
          <Box sx={{ mt: 3 }}>
            <FormControl fullWidth>
              <InputLabel id="season-select-label">Season</InputLabel>
              <Select
                labelId="season-select-label"
                value={selectedSeason || ''}
                label="Season"
                onChange={(e) => setSelectedSeason(e.target.value)}
              >
                {seasons.map((season) => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active ? '(Active)' : ''}
                  </MenuItem>
                ))}
              </Select>
              <FormHelperText>Select the season to reset</FormHelperText>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleResetSeason} 
            color="error" 
            variant="contained"
            disabled={resetting || !selectedSeason}
          >
            {resetting ? <CircularProgress size={20} /> : 'Reset Season'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Remove Orphan Players Dialog */}
      <Dialog open={orphanDialogOpen} onClose={() => setOrphanDialogOpen(false)}>
        <DialogTitle>Remove Orphan Players</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will permanently remove all players that are not assigned to any team in the current active season.
          </Typography>
          <Typography paragraph sx={{ mb: 2, fontWeight: 'bold', color: 'error.main' }}>
            Warning: This action cannot be undone. Deleted players will be permanently removed from the database.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOrphanDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleRemoveOrphanPlayers} 
            color="error" 
            variant="contained"
            disabled={removingOrphans}
          >
            {removingOrphans ? <CircularProgress size={20} /> : 'Remove Orphan Players'}
          </Button>
        </DialogActions>
      </Dialog>

    </Paper>
  );
};

export default TestDataTools;
