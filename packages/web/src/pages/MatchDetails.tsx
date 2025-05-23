import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  CircularProgress,
  Divider,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Card,
  CardContent,
  Avatar,
  Alert,
  Grid,
  Tooltip
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Person as PersonIcon,
  Edit as EditIcon,
  Score as ScoreIcon
} from '@mui/icons-material';
import { format } from 'date-fns';
import { query, supabase } from '../utils/enhancedSupabaseClient';
import { useAuth } from '../contexts/AuthContext';

const MatchDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<any>(null);
  const [homeTeamPlayers, setHomeTeamPlayers] = useState<any[]>([]);
  const [awayTeamPlayers, setAwayTeamPlayers] = useState<any[]>([]);
  const [playerMatches, setPlayerMatches] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [canEditScores, setCanEditScores] = useState(false);

  // Check if the current user is in the match
  const checkUserAccess = (homeTeamPlayers: any[], awayTeamPlayers: any[]) => {
    if (!user) return false;
    
    const allPlayers = [...homeTeamPlayers, ...awayTeamPlayers];
    return allPlayers.some(player => player.player?.user_id === user.id);
  };

  useEffect(() => {
    const fetchMatchDetails = async () => {
      setLoading(true);
      setError(null);
      
      try {
        if (!id) {
          throw new Error('Match ID is required');
        }
        
        // Fetch match details
        const { data: matchData, error: matchError } = await supabase
          .from('matches')
          .select(`
            *,
            home_team:home_team_id(*),
            away_team:away_team_id(*),
            season:season_id(*)
          `)
          .eq('id', id)
          .single();
        
        if (matchError) throw matchError;
        if (!matchData) throw new Error('Match not found');
        
        setMatch(matchData);
        
        // Fetch home team players
        const { data: homeTeamPlayersData, error: homeTeamError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(*)
          `)
          .eq('team_id', matchData.home_team_id)
          .order('rank');
        
        if (homeTeamError) throw homeTeamError;
        console.log('Home Team Players Data:', homeTeamPlayersData);
        setHomeTeamPlayers(homeTeamPlayersData || []);
        
        // Fetch away team players
        const { data: awayTeamPlayersData, error: awayTeamError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(*)
          `)
          .eq('team_id', matchData.away_team_id)
          .order('rank');
        
        if (awayTeamError) throw awayTeamError;
        console.log('Away Team Players Data:', awayTeamPlayersData);
        setAwayTeamPlayers(awayTeamPlayersData || []);
        
        // Check if user can edit scores
        const hasAccess = checkUserAccess(homeTeamPlayersData || [], awayTeamPlayersData || []);
        setCanEditScores(hasAccess);

        // Fetch player matches if the match is completed
        if (matchData.status === 'completed') {
          const { data: playerMatchesData, error: playerMatchesError } = await supabase
            .from('player_matches')
            .select(`
              *,
              player:player_id(*),
              opponent:opponent_id(*)
            `)
            .eq('match_id', id);
          
          if (playerMatchesError) throw playerMatchesError;
          setPlayerMatches(playerMatchesData || []);
        }
      } catch (error: any) {
        console.error('Error fetching match details:', error);
        setError(error.message || 'Failed to load match details');
      } finally {
        setLoading(false);
      }
    };
    
    fetchMatchDetails();
  }, [id]);

  const getStatusChip = (status: string) => {
    switch (status) {
      case 'completed':
        return <Chip label="Completed" color="success" size="small" />;
      case 'in_progress':
        return <Chip label="In Progress" color="warning" size="small" />;
      default:
        return <Chip label="Scheduled" color="primary" size="small" />;
    }
  };

  const renderCombinedMatchTable = () => {
    if (!match) {
      return (
        <Alert severity="info">
          Loading match details...
        </Alert>
      );
    }
    
    // Create a mapping of players by rank for easier matching
    const playersByRank: Record<number, any[]> = {};
    const hasMatchResults = match.status === 'completed' && playerMatches.length > 0;
        console.log('Processing players by rank...');
      // Process home team players
    homeTeamPlayers.forEach(player => {
      console.log('Processing home team player:', player);
      if (!playersByRank[player.rank]) {
        playersByRank[player.rank] = [];
      }
      // Find match result if available
      const matchResult = playerMatches.find(pm => pm.player_id === player.player.id);
      console.log('Home player match result:', matchResult);
      
      const processedPlayer = {
        ...player,
        player_id: player.player.id, // Store the actual player ID
        ...matchResult, // Include match result data if available
        team: match.home_team.name,
        isHomeTeam: true
      };
      console.log('Processed home player:', processedPlayer);
      playersByRank[player.rank].push(processedPlayer);
    });
    
    // Process away team players
    awayTeamPlayers.forEach(player => {
      console.log('Processing away team player:', player);
      if (!playersByRank[player.rank]) {
        playersByRank[player.rank] = [];
      }
      // Find match result if available
      const matchResult = playerMatches.find(pm => pm.player_id === player.player.id);
      console.log('Away player match result:', matchResult);
      
      const processedPlayer = {
        ...player,
        player_id: player.player.id, // Store the actual player ID
        ...matchResult, // Include match result data if available
        team: match.away_team.name,
        isHomeTeam: false
      };
      console.log('Processed away player:', processedPlayer);
      playersByRank[player.rank].push(processedPlayer);
    });
    
    // hasMatchResults is already defined at the top of the function
    
    // Define responsive styles based on screen size
    const getResponsiveStyles = () => {
      return {
        tableContainer: {
          overflowX: 'auto', // Enable horizontal scrolling on small screens
        },
        table: {
          // Smaller table on mobile
          '& .MuiTableCell-root': {
            padding: { xs: '6px 8px', sm: '8px 16px' },
            fontSize: { xs: '0.75rem', sm: '0.875rem' },
            whiteSpace: 'nowrap',
          },
        },
        headerCell: {
          fontWeight: 'bold',
        },
        teamHeader: {
          color: 'white',
          fontWeight: 'bold',
        },
        rankDivider: {
          backgroundColor: 'grey.200',
          fontWeight: 'bold',
          padding: { xs: '6px 4px', sm: '8px 16px' },
        },
      };
    };

    const styles = getResponsiveStyles();
    
    return (
      <TableContainer component={Paper} sx={styles.tableContainer}>
        <Table size="small" sx={styles.table}>
          <TableHead>
            <TableRow>
              <TableCell 
                colSpan={hasMatchResults ? 5 : 3} 
                align="center" 
                sx={{ 
                  backgroundColor: 'primary.light', 
                  ...styles.teamHeader 
                }}
              >
                {match.home_team.name}
              </TableCell>
              <TableCell 
                align="center" 
                sx={{ 
                  backgroundColor: 'grey.500', 
                  ...styles.teamHeader,
                  display: { xs: 'none', sm: 'table-cell' } // Hide on mobile
                }}
              >
                vs
              </TableCell>
              <TableCell 
                colSpan={hasMatchResults ? 5 : 3} 
                align="center" 
                sx={{ 
                  backgroundColor: 'secondary.light', 
                  ...styles.teamHeader 
                }}
              >
                {match.away_team.name}
              </TableCell>
            </TableRow>
            <TableRow>
              {/* Home Player */}
              <TableCell sx={styles.headerCell}>Player</TableCell>
              <TableCell align="center" sx={styles.headerCell}>
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Idx</Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Index</Box>
              </TableCell>
              {hasMatchResults ? (
                <>
                  <TableCell align="center" sx={styles.headerCell}>
                    <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Score</Box>
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Gross</Box>
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'block' }, fontSize: '0.75rem' }}>
                      (Net)
                    </Box>
                  </TableCell>
                  <TableCell align="center" sx={styles.headerCell}>
                    Pts
                  </TableCell>
                </>
              ) : (
                <TableCell align="center" sx={styles.headerCell}>
                  Holes
                </TableCell>
              )}

              {/* Rank in the middle */}
              <TableCell align="center" sx={styles.rankDivider}>
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>R</Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Rank</Box>
              </TableCell>
              
              {hasMatchResults ? (
                <>
                  <TableCell align="center" sx={styles.headerCell}>
                    Pts
                  </TableCell>
                  <TableCell align="center" sx={styles.headerCell}>
                    <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Score</Box>
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Gross</Box>
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'block' }, fontSize: '0.75rem' }}>
                      (Net)
                    </Box>
                  </TableCell>
                </>
              ) : (
                <TableCell align="center" sx={styles.headerCell}>
                  Holes
                </TableCell>
              )}
              <TableCell align="center" sx={styles.headerCell}>
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Idx</Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Index</Box>
              </TableCell>
              <TableCell sx={styles.headerCell}>Player</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {Object.entries(playersByRank).sort(([rankA], [rankB]) => Number(rankA) - Number(rankB)).map(([rank, players]) => {
              // Sort players so home team player is first
              const sortedPlayers = [...players].sort((a, b) => a.isHomeTeam ? -1 : 1);
              const homePlayer = sortedPlayers.find(p => p.isHomeTeam) || null;
              const awayPlayer = sortedPlayers.find(p => !p.isHomeTeam) || null;
              
              return (
                <TableRow 
                  key={`rank-${rank}`}
                  onClick={() => {
                    // Detailed debug logging
                    console.log('Clicked row data:');
                    console.log('Home Player full object:', homePlayer);
                    console.log('Home Player ID:', homePlayer?.player_id);
                    console.log('Home Player nested ID:', homePlayer?.player?.id);
                    console.log('Away Player full object:', awayPlayer);
                    console.log('Away Player ID:', awayPlayer?.player_id);
                    console.log('Away Player nested ID:', awayPlayer?.player?.id);
                    
                    const params = new URLSearchParams();
                    
                    // Try both possible ID locations
                    const homePlayerId = homePlayer?.player_id || homePlayer?.player?.id;
                    const awayPlayerId = awayPlayer?.player_id || awayPlayer?.player?.id;
                    
                    if (homePlayerId) params.append('homePlayerId', homePlayerId);
                    if (awayPlayerId) params.append('awayPlayerId', awayPlayerId);
                    if (homePlayer?.nine_played) params.append('homeNine', homePlayer.nine_played);
                    if (awayPlayer?.nine_played) params.append('awayNine', awayPlayer.nine_played);
                    
                    const url = `/matches/${id}/scorecard?${params.toString()}`;
                    console.log('Final navigation URL:', url);
                    navigate(url);
                  }}
                  sx={{
                    '&:nth-of-type(odd)': { backgroundColor: 'rgba(0, 0, 0, 0.04)' },
                    '&:hover': { 
                      backgroundColor: 'rgba(0, 0, 0, 0.08)',
                      cursor: 'pointer'
                    }
                  }}
                >
                  {/* Home player data */}
                  <TableCell sx={{ maxWidth: { xs: '80px', sm: '150px' }, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {homePlayer ? homePlayer.player?.name || 'Unknown Player' : '-'}
                  </TableCell>
                  <TableCell align="center">
                    {homePlayer && homePlayer.player?.index ? homePlayer.player.index.toFixed(1) : '-'}
                  </TableCell>
                  {hasMatchResults ? (
                    <>
                      <TableCell align="center">
                        <Box>
                          {homePlayer?.gross_score || '-'}
                        </Box>
                        <Box sx={{ display: { xs: 'none', sm: 'block' }, fontSize: '0.75rem' }}>
                          ({homePlayer?.net_score || '-'})
                        </Box>
                      </TableCell>
                      <TableCell align="center" sx={{ 
                        fontWeight: 'bold',
                        color: homePlayer && homePlayer.points > (awayPlayer?.points || 0) ? 'success.main' : 
                              homePlayer && homePlayer.points < (awayPlayer?.points || 0) ? 'error.main' : 'inherit'
                      }}>
                        {homePlayer?.points || '-'}
                      </TableCell>
                    </>
                  ) : (
                    <TableCell align="center">
                      {homePlayer ? '0' : '-'}
                    </TableCell>
                  )}
                  
                  {/* Rank in the middle */}
                  <TableCell align="center" sx={styles.rankDivider}>
                    {rank}
                  </TableCell>
                  
                  {hasMatchResults ? (
                    <>
                      <TableCell align="center" sx={{ 
                        fontWeight: 'bold',
                        color: awayPlayer && awayPlayer.points > (homePlayer?.points || 0) ? 'success.main' : 
                              awayPlayer && awayPlayer.points < (homePlayer?.points || 0) ? 'error.main' : 'inherit'
                      }}>
                        {awayPlayer?.points || '-'}
                      </TableCell>
                      <TableCell align="center">
                        <Box>
                          {awayPlayer?.gross_score || '-'}
                        </Box>
                        <Box sx={{ display: { xs: 'none', sm: 'block' }, fontSize: '0.75rem' }}>
                          ({awayPlayer?.net_score || '-'})
                        </Box>
                      </TableCell>
                    </>
                  ) : (
                    <TableCell align="center">
                      {awayPlayer ? '0' : '-'}
                    </TableCell>
                  )}
                  <TableCell align="center">
                    {awayPlayer && awayPlayer.player?.index ? awayPlayer.player.index.toFixed(1) : '-'}
                  </TableCell>
                  <TableCell sx={{ maxWidth: { xs: '80px', sm: '150px' }, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {awayPlayer ? awayPlayer.player?.name || 'Unknown Player' : '-'}
                  </TableCell>
                </TableRow>
              );
            })}
            {/* Add a total row */}
            <TableRow sx={{ backgroundColor: 'grey.100', fontWeight: 'bold' }}>
              <TableCell>Total</TableCell>
              <TableCell align="center">-</TableCell>
              {hasMatchResults ? (
                <>
                  <TableCell align="center">
                    {playerMatches
                      .filter(pm => homeTeamPlayers.some(p => p.player_id === pm.player_id))
                      .reduce((sum, pm) => sum + (pm.gross_score || 0), 0)}
                  </TableCell>
                  <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                    {playerMatches
                      .filter(pm => homeTeamPlayers.some(p => p.player_id === pm.player_id))
                      .map(pm => pm.points || 0)
                      .sort((a, b) => b - a) // Sort in descending order
                      .slice(0, 4) // Take top 4 scores
                      .reduce((sum, points) => sum + points, 0)}
                  </TableCell>
                </>
              ) : (
                <TableCell align="center">0</TableCell>
              )}
              <TableCell align="center" sx={styles.rankDivider}>-</TableCell>
              {hasMatchResults ? (
                <>
                  <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                    {playerMatches
                      .filter(pm => awayTeamPlayers.some(p => p.player_id === pm.player_id))
                      .map(pm => pm.points || 0)
                      .sort((a, b) => b - a) // Sort in descending order
                      .slice(0, 4) // Take top 4 scores
                      .reduce((sum, points) => sum + points, 0)}
                  </TableCell>
                  <TableCell align="center">
                    {playerMatches
                      .filter(pm => awayTeamPlayers.some(p => p.player_id === pm.player_id))
                      .reduce((sum, pm) => sum + (pm.gross_score || 0), 0)}
                  </TableCell>
                </>
              ) : (
                <TableCell align="center">0</TableCell>
              )}
              <TableCell align="center">-</TableCell>
              <TableCell>Total</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">{error}</Alert>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (!match) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">Match not found</Alert>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/matches')}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h4" component="h1">
          Match Details
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" gutterBottom>
              {match.home_team?.name || 'Home Team'} vs {match.away_team?.name || 'Away Team'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {format(new Date(match.date), 'MMMM dd, yyyy')}
              {match.tee_time && ` at ${match.tee_time}`}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {match.course || 'Course not specified'}
            </Typography>
            <Box sx={{ mt: 1 }}>
              {getStatusChip(match.status)}
            </Box>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" gutterBottom>
              Season: {match.season?.name || 'Unknown Season'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              Week: {match.week_number || 'N/A'}
            </Typography>
            
            {/* Action Buttons */}
            <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
              {match.status !== 'completed' && (
                <Tooltip title={canEditScores ? 
                  'Click your matchup row to enter scores' : 
                  'Only players in this match can enter scores'
                }>
                  <span>
                    <Typography variant="body2" color="textSecondary">
                      {canEditScores ? 
                        '👆 Click your matchup row above to enter scores' : 
                        'Only players in this match can enter scores'}
                    </Typography>
                  </span>
                </Tooltip>
              )}
            </Box>
          </Box>
        </Box>
      </Paper>

      <Typography variant="h5" gutterBottom>
        {match.status === 'completed' ? 'Match Results' : 'Player Matchups'}
      </Typography>
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        {renderCombinedMatchTable()}
      </Paper>
    </Box>
  );
};

export default MatchDetails;
