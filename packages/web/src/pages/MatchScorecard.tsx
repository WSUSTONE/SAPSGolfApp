import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  Typography,
  Box,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useSupabase } from '../contexts/SupabaseContext';
import HoleByHole from '../components/match/HoleByHole';
import Scorecard from '../components/match/Scorecard';
import { Hole, PlayerMatch, Score, calculateNineHoleHandicap } from '@saps-golf/shared';
import { ServiceFactory } from '@saps-golf/shared/services/serviceFactory';
import { AdminService } from '@saps-golf/shared/services/adminService';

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
      id={`match-scorecard-tabpanel-${index}`}
      aria-labelledby={`match-scorecard-tab-${index}`}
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

const MatchScorecard: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<any>(null);
  const [players, setPlayers] = useState<PlayerMatch[]>([]);
  const [allHoles, setAllHoles] = useState<Hole[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tabValue, setTabValue] = useState(0);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [scoresToConfirm, setScoresToConfirm] = useState<Score[]>([]);
  const [savingScores, setSavingScores] = useState(false);
  const [canEditScores, setCanEditScores] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [holesByPlayer, setHolesByPlayer] = useState<Record<string, Hole[]>>({});
  const [view, setView] = useState<'scorecard' | 'holeByHole'>('scorecard');
  const supabase = useSupabase();
  const adminService = new AdminService(supabase);

  useEffect(() => {
    const checkAccess = async () => {
      if (!user || !user.email || !id || !adminService) {
        setIsAdmin(false);
        setCanEditScores(false);
        return;
      }
      try {
        const isAdminUser = await adminService.isAdmin();
        setIsAdmin(isAdminUser);

        // TODO: Refine canEditScores logic.
        // For now, only admins can edit. Later, check if user is a player in this match.
        // const { data: playerData } = await supabase.from('players').select('id').eq('email', user.email).single();
        // const isPlayerInThisMatch = playerData ? players.some(p => p.player_id === playerData.id) : false;
        // setCanEditScores(isAdminUser || isPlayerInThisMatch);
        setCanEditScores(isAdminUser); // Simplified for now

      } catch (err) {
        console.error('Exception in checkAccess:', err);
        setIsAdmin(false);
        setCanEditScores(false);
      }
    };

    if (user && supabase && id && adminService) {
      checkAccess();
    }
  }, [user, supabase, adminService, id, setIsAdmin, setCanEditScores]);

  const fetchMatchData = async () => {
    setLoading(true);
    setError(null);

    try {
      if (!id) {
        setError('No match ID provided');
        return;
      }
        // Fetch match details
        const { data: matchData, error: matchError } = await supabase
          .from('matches')
          .select(`
            *,
            home_team:home_team_id(id, name),
            away_team:away_team_id(id, name),
            season:season_id(id, name)
          `)
          .eq('id', id)
          .single();
        
        if (matchError) throw matchError;
        if (!matchData) throw new Error('Match not found');
        
        setMatch(matchData);
        
        // Fetch players from both teams
        const { data: homeTeamPlayersData, error: homeTeamPlayersError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(id, name, index)
          `)
          .eq('team_id', matchData.home_team_id)
          .order('position');
        
        if (homeTeamPlayersError) throw homeTeamPlayersError;
        
        const { data: awayTeamPlayersData, error: awayTeamPlayersError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(id, name, index)
          `)
          .eq('team_id', matchData.away_team_id)
          .order('position');
        
        if (awayTeamPlayersError) throw awayTeamPlayersError;
        
        // Format players for the scorecard
        const formattedHomePlayers = homeTeamPlayersData.map(tp => ({
          player_id: tp.player_id,
          name: tp.player?.name || 'Unknown Player',
          index: tp.player?.index || 0,
          handicap: calculateNineHoleHandicap(tp.player?.index || 0, matchData.course_slope || 113),
          position: tp.position,
          team_id: matchData.home_team_id,
          team_name: matchData.home_team?.name || 'Home Team'
        }));
        
        const formattedAwayPlayers = awayTeamPlayersData.map(tp => ({
          player_id: tp.player_id,
          name: tp.player?.name || 'Unknown Player',
          index: tp.player?.index || 0,
          handicap: calculateNineHoleHandicap(tp.player?.index || 0, matchData.course_slope || 113),
          position: tp.position,
          team_id: matchData.away_team_id,
          team_name: matchData.away_team?.name || 'Away Team'
        }));
        
        // Get the first player from each team as default
        const playerMatches: PlayerMatch[] = [];
        
        if (formattedHomePlayers.length > 0) {
          playerMatches.push({
            ...formattedHomePlayers[0],
            nine_played: 'front'
          });
        }
        
        if (formattedAwayPlayers.length > 0) {
          playerMatches.push({
            ...formattedAwayPlayers[0],
            nine_played: 'front'
          });
        }
        
        // If no players found in URL params, show current user's match as fallback
        if (playerMatches.length === 0 && user) {
          const { data: userData } = await supabase
            .from('players')
            .select('id')
            .eq('email', user.email)
            .single();
          
          if (userData) {
            const currentPlayerId = userData.id;
            const userPlayer = formattedHomePlayers.find(p => p.player_id === currentPlayerId) ||
                             formattedAwayPlayers.find(p => p.player_id === currentPlayerId);
            
            if (userPlayer) {
              const isHomeTeam = formattedHomePlayers.some(p => p.player_id === currentPlayerId);
              const opponentPlayer = isHomeTeam
                ? formattedAwayPlayers.find(p => p.position === userPlayer.position)
                : formattedHomePlayers.find(p => p.position === userPlayer.position);
              
              if (opponentPlayer) {
                playerMatches.push(userPlayer, opponentPlayer);
              }
            }
          }
        }
        
        setPlayers(playerMatches);
        
        // Fetch player_matches to get nine_played information for each player
        const { data: playerMatchesData, error: playerMatchesError } = await supabase
          .from('player_matches')
          .select('*')
          .eq('match_id', id);
        
        if (playerMatchesError) {
          console.error('Error fetching player_matches:', playerMatchesError);
        }
        
        // This block is replaced by the code below
        
        // Since course_data now has the correct course names and course_id, we can query directly
        console.log('Fetching course data for:', matchData.course);
        
        // First, collect all tee_ids used by players in this match
        const teeIds = new Set<string>();
        
        if (playerMatchesData && playerMatchesData.length > 0) {
          playerMatchesData.forEach(pm => {
            if (pm.tee_id) teeIds.add(pm.tee_id);
          });
        }
        
        console.log('Tee IDs used in this match:', Array.from(teeIds));
        
        // Fetch course data using course name and filtering by the tee_ids used
        let query = supabase
          .from('course_data')
          .select('*, tee:tee_id(id, name, color, slope, rating)')
          .eq('course', matchData.course);
          
        // If we have tee IDs, filter by them
        if (teeIds.size > 0) {
          query = query.in('tee_id', Array.from(teeIds));
        }
        
        // Execute the query
        const { data: courseData, error: courseError } = await query.order('hole_number');
        
        if (courseError) {
          console.error('Error fetching course data:', courseError);
        }
        
        console.log('Course data received:', courseData);
        
        // Create holes based on course data
        const courseHoles: Hole[] = [];
        
        // Determine which 9 holes each player is playing based on their position and the week number
        // Week 1: Blue Course (1-3 Front, 4-6 Back)
        // Week 2: Green Course (1-3 Front, 4-6 Back)
        // Week 3: Blue Course (1-3 Back, 4-6 Front)
        // Week 4: Green Course (1-3 Back, 4-6 Front)
        const isOddCourseRotation = Math.floor((matchData.week_number - 1) / 2) % 2 === 0;
        
        // If we have player_matches data, use that to determine which 9 each player is playing
        // Otherwise, calculate it based on player position and week number
        const playerNineMap = new Map<string, 'front' | 'back'>();
        
        if (playerMatchesData && playerMatchesData.length > 0) {
          // Use the nine_played field from player_matches
          playerMatchesData.forEach(pm => {
            playerNineMap.set(pm.player_id, pm.nine_played);
          });
        } else {
          // Calculate which 9 each player plays based on position and week number
          playerMatches.forEach(player => {
            const playFront9 = (player.position <= 3 && isOddCourseRotation) || (player.position > 3 && !isOddCourseRotation);
            playerNineMap.set(player.player_id, playFront9 ? 'front' : 'back');
          });
        }
        
        console.log(`Match ${id} week ${matchData.week_number} - Players playing different 9s based on position`);
        
        // If we have course data, use it to create the holes
        if (courseData && courseData.length > 0) {
          // Get all holes for the course - we'll filter them per player in the Scorecard component
          const relevantHoles = courseData;
          
          relevantHoles.forEach(hole => {
            courseHoles.push({
              id: hole.id,
              number: hole.hole_number,
              par: hole.par,
              yardage: hole.yardage,
              strokeIndex: hole.stroke_index
            });
          });
        } else {
          // If we don't have course data, create default holes for both front and back 9
          // We'll create all 18 holes and let the Scorecard component filter them
          
          // Create all 18 holes with default values
          for (let i = 1; i <= 18; i++) {
            courseHoles.push({
              id: i.toString(),
              number: i,
              par: 4, // Default par
              yardage: 400, // Default yardage
              strokeIndex: ((i - 1) % 18) + 1 // Simple stroke index calculation
            });
          }
        }
        
        setAllHoles(courseHoles);
        
        // Set the nine_played field for each player based on the playerNineMap
        const updatedPlayers = playerMatches.map(player => ({
          ...player,
          nine_played: playerNineMap.get(player.player_id) || 'front'
        }));
        
        // Update the players state with the nine_played information
        setPlayers(updatedPlayers);
        
        // Create filtered holes for each player based on their nine and tee
        const filteredHolesByPlayer: Record<string, Hole[]> = {};
        
        updatedPlayers.forEach(player => {
          // Determine the hole range for this player based on nine_played
          const startHole = player.nine_played === 'front' ? 1 : 10;
          const endHole = player.nine_played === 'front' ? 9 : 18;
          
          // Create a map to deduplicate holes by number
          const holeMap = new Map<number, Hole>();
          
          // Filter holes for this player and deduplicate by hole number
          courseHoles.forEach(hole => {
            if (hole.number >= startHole && hole.number <= endHole) {
              // Only add if we don't already have this hole number or if this is from the player's tee
              if (!holeMap.has(hole.number)) {
                holeMap.set(hole.number, hole);
              }
            }
          });
          
          // Convert map back to array and sort by hole number
          const playerHoles = Array.from(holeMap.values());
          playerHoles.sort((a, b) => a.number - b.number);
          
          // Store the filtered holes for this player
          filteredHolesByPlayer[player.player_id] = playerHoles;
        });
        
        setHolesByPlayer(filteredHolesByPlayer);
        
        // We don't need to fetch scores from match_scores table anymore
        // Instead, we'll use the data from player_matches
        
        // Check if we have scores in localStorage
        if (id) {
          const savedScores = localStorage.getItem(`match_scores_${id}`);
          if (savedScores) {
            try {
              const parsedScores = JSON.parse(savedScores);
              setScores(parsedScores);
            } catch (error) {
              console.error('Error parsing saved scores:', error);
              // Initialize with an empty scores array if there's an error
              setScores([]);
            }
          } else {
            // Initialize with an empty scores array
            setScores([]);
          }
        } else {
          // Initialize with an empty scores array
          setScores([]);
        }
        
        // If we need to display any score data, we can use the gross_score and net_score
        // fields from the player_matches table that we've already fetched
      } catch (error: any) {
        console.error('Error fetching match data:', error);
        setError(error.message || 'Failed to load match data');
      }
    };

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  // useEffect to fetch data when component mounts or id/user changes
  useEffect(() => {
    if (user && id) {
      fetchMatchData();
    }
  }, [id, user]); // Added fetchMatchData to dependency array if it's stable, or wrap it in useCallback
  const handleScoresChange = (updatedScores: Score[]) => {
    setScores(updatedScores);
    
    // Save scores to localStorage
    if (id) {
      localStorage.setItem(`match_scores_${id}`, JSON.stringify(updatedScores));
    }
  };
  
  const handleConfirmScores = (scoresToSave: Score[]) => {
    setScoresToConfirm(scoresToSave);
    setConfirmDialogOpen(true);
  };
  
  const handleConfirmationClose = () => {
    setConfirmDialogOpen(false);
  };
  
  const handleConfirmationConfirm = async () => {
    setSavingScores(true);
    try {
      // Calculate match results for each player
      const playerResults = players.map(player => {
        const playerScores = scoresToConfirm.filter(s => s.player_id === player.player_id);
        const grossTotal = playerScores.reduce((sum, score) => sum + (score.score || 0), 0);
        const netTotal = playerScores.reduce((sum, score) => sum + (score.net_score || 0), 0);
        const pointsTotal = playerScores.reduce((sum, score) => sum + (score.points || 0), 0);
        
        return {
          gross_score: grossTotal,
          net_score: netTotal,
          points: pointsTotal
        };
      });
      
      // Update player_matches with the final scores
      for (let i = 0; i < players.length; i++) {
        const player = players[i];
        const results = playerResults[i];
        
        const { error } = await supabase
          .from('player_matches')
          .update({
            gross_score: results.gross_score,
            net_score: results.net_score,
            points: results.points
          })
          .eq('match_id', id)
          .eq('player_id', player.player_id);
          
        if (error) {
          console.error(`Error updating player_match for player ${player.name}:`, error);
        }
      }
      
      // Clear the confirmation dialog
      setConfirmDialogOpen(false);
      
      // Show success message
      alert('Scores saved successfully!');
      
      // Clear local storage for this match
      if (id) {
        localStorage.removeItem(`match_scores_${id}`);
      }
    } catch (error) {
      console.error('Error saving confirmed scores:', error);
      alert('Error saving scores. Please try again.');
    } finally {
      setSavingScores(false);
    }
  };

  const handleNavigateToScorecard = () => {
    setTabValue(0);
  };

  const handleNavigateToHoleByHole = () => {
    setTabValue(1);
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
          onClick={() => navigate(`/matches/${id}`)}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h4" component="h1">
          Match Scorecard
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" gutterBottom>
              {match.home_team?.name || 'Home Team'} vs {match.away_team?.name || 'Away Team'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {new Date(match.date).toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
              {match.tee_time && ` at ${match.tee_time}`}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {match.course || 'Course not specified'}
            </Typography>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" gutterBottom>
              Players:
            </Typography>
            {players.map((player, index) => (
              <Typography key={player.player_id} variant="body1" gutterBottom>
                {player.name} (Handicap: {player.handicap})
              </Typography>
            ))}
          </Box>
        </Box>
      </Paper>

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center', pr: 2 }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="match scorecard tabs">
            <Tab label="Scorecard" id="match-scorecard-tab-0" aria-controls="match-scorecard-tabpanel-0" />
            <Tab label="Hole by Hole" id="match-scorecard-tab-1" aria-controls="match-scorecard-tabpanel-1" />
          </Tabs>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={() => handleConfirmScores(scores)}
            disabled={scores.length === 0 || savingScores}
          >
            {savingScores ? 'Saving...' : 'Confirm Scorecard'}
          </Button>
        </Box>

        {/* Render the tabs with properly filtered holes */}
        {/* Render the tabs with properly filtered holes */}
        {(allHoles.length === 0 || players.length === 0) ? (
          <Typography variant="body1" sx={{ p: 2 }}>
            Loading hole data...
          </Typography>
        ) : (() => {
          // Simplified hole selection logic for now to ensure component structure is fixed.
          // This can be refined later.
          const firstPlayer = players[0]; // Assumes players array is not empty due to outer check
          const playerNineCondition = (firstPlayer?.nine_played as 'front' | 'back') || 'front';
          
          let holesForDisplay: Hole[];
          if (playerNineCondition === 'front') {
            holesForDisplay = allHoles.filter(h => h.number >= 1 && h.number <= 9);
          } else { // back nine
            holesForDisplay = allHoles.filter(h => h.number >= 10 && h.number <= 18);
          }

          // Basic deduplication and sorting
          const uniqueHolesMap = new Map<number, Hole>();
          holesForDisplay.forEach(h => {
              if(!uniqueHolesMap.has(h.number)) {
                  uniqueHolesMap.set(h.number, h);
              }
          });
          holesForDisplay = Array.from(uniqueHolesMap.values()).sort((a,b) => a.number - b.number).slice(0,9);

          if (holesForDisplay.length === 0 && allHoles.length > 0) {
              console.warn("Simplified hole logic resulted in 0 holes, defaulting to first 9 of allHoles.");
              holesForDisplay = allHoles.slice(0, 9); 
          }

          return (
            <>
              <TabPanel value={tabValue} index={0}>
                <Scorecard
                  matchId={id || ''}
                  players={players}
                  holes={holesForDisplay}
                  scores={scores}
                  canEdit={canEditScores}
                  onScoresChange={handleScoresChange}
                />
              </TabPanel>
              <TabPanel value={tabValue} index={1}>
                <HoleByHole
                  matchId={id || ''}
                  players={players}
                  holes={holesForDisplay}
                  scores={scores}
                  onScoresChange={handleScoresChange}
                  onNavigateToScorecard={handleNavigateToScorecard}
                />
              </TabPanel>
            </>
          );
        })()}
      </Paper>
      {/* Confirmation Dialog */}
      <Dialog
        open={confirmDialogOpen}
        onClose={handleConfirmationClose}
        aria-labelledby="confirm-scorecard-dialog-title"
        aria-describedby="confirm-scorecard-dialog-description"
      >
        <DialogTitle id="confirm-scorecard-dialog-title">
          Confirm Scorecard
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="confirm-scorecard-dialog-description">
            By confirming this scorecard, you attest that all scores are correct and final. 
            This data will be saved to the database and used for official match results.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleConfirmationClose} color="primary">
            Cancel
          </Button>
          <Button 
            onClick={handleConfirmationConfirm} 
            color="primary" 
            variant="contained"
            disabled={savingScores}
          >
            {savingScores ? 'Saving...' : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MatchScorecard;
