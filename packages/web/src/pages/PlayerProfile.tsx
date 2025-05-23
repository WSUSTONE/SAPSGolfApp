import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Tab,
  Tabs
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import {
  PlayerHeader,
  PlayerStats,
  MatchHistory,
  UpcomingMatches,
  TabPanel,
  PlayerData,
  PlayerStatsData,
  MatchData
} from '../components/player';

const PlayerProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tabValue, setTabValue] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [playerData, setPlayerData] = useState<PlayerData | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStatsData | null>(null);
  const [completedMatches, setCompletedMatches] = useState<MatchData[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<any[]>([]);
  const [isCurrentUser, setIsCurrentUser] = useState(false);

  // Handle tab changes
  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  // Mock data for development
  const mockPlayerData: PlayerData = {
    id: id || user?.id || 'mock-id',
    name: 'John Doe',
    email: 'john.doe@example.com',
    index: 12.4,
    team_id: 'team-1',
    team_name: 'Eagles',
    rank: 3,
    years_active: 5,
    date_of_birth: '1985-06-15'
  };

  const mockPlayerStats: PlayerStatsData = {
    matches_played: 24,
    matches_won: 15,
    points_earned: 45,
    average_points: 6.5,
    low_gross: 78,
    low_net: 70
  };

  const mockCompletedMatches: MatchData[] = [
    {
      id: 'match-1',
      date: '2025-04-15',
      course: 'Heron Lakes - Green Course',
      opponent_name: 'Mike Johnson',
      points_earned: 7.5,
      result: 'win',
      score: 82
    },
    {
      id: 'match-2',
      date: '2025-04-08',
      course: 'Heron Lakes - Blue Course',
      opponent_name: 'David Smith',
      points_earned: 4.5,
      result: 'loss',
      score: 85
    },
    {
      id: 'match-3',
      date: '2025-04-01',
      course: 'Heron Lakes - Green Course',
      opponent_name: 'Robert Wilson',
      points_earned: 6.0,
      result: 'tie',
      score: 83
    }
  ];

  const mockUpcomingMatches = [
    {
      id: 'upcoming-1',
      date: '2025-05-15',
      course: 'Heron Lakes - Blue Course',
      opponent_name: 'James Anderson',
      tee_time: '8:30 AM'
    },
    {
      id: 'upcoming-2',
      date: '2025-05-22',
      course: 'Heron Lakes - Green Course',
      opponent_name: 'Thomas Brown',
      tee_time: '9:00 AM'
    }
  ];

  // Load player data
  useEffect(() => {
    const loadPlayerData = async () => {
      setIsLoading(true);
      try {
        // In a real app, we would fetch data from Supabase here
        // For now, use mock data
        setPlayerData(mockPlayerData);
        setPlayerStats(mockPlayerStats);
        setCompletedMatches(mockCompletedMatches);
        setUpcomingMatches(mockUpcomingMatches);
        
        // Check if this is the current user's profile
        setIsCurrentUser(mockPlayerData.id === user?.id);
      } catch (error) {
        console.error('Error loading player data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadPlayerData();
  }, [id, user]);

  // Handle edit profile
  const handleEditProfile = () => {
    navigate('/settings');
  };

  if (isLoading || !playerData) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>
          Player Profile
        </Typography>
        <Typography>Loading player data...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Player Profile
      </Typography>
      
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <PlayerHeader 
          playerData={playerData} 
          isCurrentUser={isCurrentUser} 
          isLoading={isLoading}
          onEditProfile={handleEditProfile}
        />
      </Paper>
      
      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={tabValue} 
            onChange={handleTabChange} 
            aria-label="player profile tabs"
          >
            <Tab label="Stats" id="player-tab-0" aria-controls="player-tabpanel-0" />
            <Tab label="Match History" id="player-tab-1" aria-controls="player-tabpanel-1" />
            <Tab label="Upcoming Matches" id="player-tab-2" aria-controls="player-tabpanel-2" />
          </Tabs>
        </Box>

        <TabPanel value={tabValue} index={0}>
          <PlayerStats 
            playerStats={playerStats} 
            isLoading={isLoading} 
            recentRounds={completedMatches.map(match => ({
              date: match.date,
              course: match.course,
              score: match.score,
              net_score: match.score - Math.round(playerData.index)
            }))}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <MatchHistory 
            matches={completedMatches} 
            isLoading={isLoading} 
            playerId={playerData.id} 
          />
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <UpcomingMatches 
            matches={upcomingMatches} 
            isLoading={isLoading} 
            playerId={playerData.id} 
          />
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default PlayerProfile;
