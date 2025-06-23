import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  TextField, 
  TableContainer, 
  Table, 
  TableHead, 
  TableRow, 
  TableCell, 
  TableBody, 
  Paper, 
  Button, 
  IconButton,
  Tooltip
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import {PlayerRepository, InProgressMatch, Hole, Score, MatchesService } from '@saps-golf/shared';
import { useSupabase } from '../../contexts/SupabaseContext';
interface HoleByHoleProps {
  matchId: string;
  match: InProgressMatch;
  scores: Score[];
  onScoresChange: (updatedScores: Score[]) => void;
  onNavigateToScorecard: () => void;
}

const HoleByHole: React.FC<HoleByHoleProps> = ({
  matchId,
  match,
  scores,
  onScoresChange,
  onNavigateToScorecard
}) => {
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  const [localScores, setLocalScores] = useState<Score[]>(scores);
  const [saving, setSaving] = useState(false);
  const supabase = useSupabase();
  const [holes, setHoles] = useState<Hole[]>([]);
  const playerRepository = new PlayerRepository(supabase);
  const matchService = new MatchesService(supabase, playerRepository);

  useEffect(() => {
    const fetchHoles = async () => {
      const holesData = await matchService.getCourseHoles(match.course_id, match.tee_id, match.nine_played);
      setHoles(holesData);
    };
    fetchHoles();
  }, [match.course_id, match.tee_id, match.nine_played]);

  // Reset current hole index when holes change
  useEffect(() => {
    console.log('HoleByHole received holes:', holes.map(h => h.number).join(', '));
    console.log('Current player nine:', match.players[0]?.nine_played);
    setCurrentHoleIndex(0);
  }, [holes]);

  useEffect(() => {
    setLocalScores(scores);
  }, [scores]);

  // Get the current hole
  const currentHole = holes[currentHoleIndex] || {
    number: match.players.length > 0 && match.players[0].nine_played === 'back' ? 10 : 1,
    par: 4,
    yardage: 400,
    strokeIndex: 1
  };

  const handlePrevHole = () => {
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleNextHole = () => {
    if (currentHoleIndex < holes.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const getPlayerStrokesReceived = (player: PlayerMatch, hole: Hole) => {
    // Calculate strokes received based on handicap and stroke index
    const strokesReceived = Math.floor(player.handicap / 18) + 
      (hole.strokeIndex <= (player.handicap % 18) ? 1 : 0);
    return strokesReceived;
  };
  
  const getMaxScore = (player: PlayerMatch, hole: Hole) => {
    // Max score is net double bogey: Par + 2 + strokes received
    const strokesReceived = getPlayerStrokesReceived(player, hole);
    return hole.par + 2 + strokesReceived;
  };

  const getScoreForPlayerAndHole = (playerId: string, holeNumber: number) => {
    const score = localScores.find(
      s => s.player_id === playerId && s.hole_number === holeNumber
    );
    return score ? score.score : '';
  };

  const handleScoreChange = (playerId: string, holeNumber: number, grossScore: string) => {
    const numericScore = grossScore === '' ? 0 : parseInt(grossScore, 10);
    
    if (isNaN(numericScore)) return;
    
    // Find if there's already a score for this player and hole
    const existingScoreIndex = localScores.findIndex(
      s => s.player_id === playerId && s.hole_number === holeNumber
    );
    
    const updatedScores = [...localScores];
    
    if (existingScoreIndex >= 0) {
      // Update existing score
      updatedScores[existingScoreIndex] = {
        ...updatedScores[existingScoreIndex],
        score: numericScore
      };
    } else {
      // Create new score entry
      updatedScores.push({
        match_id: matchId,
        player_id: playerId,
        hole_number: holeNumber,
        score: numericScore,
        hole_id: holes.find(h => h.number === holeNumber)?.id || ''
      });
    }
    
    setLocalScores(updatedScores);
  };

  const calculateNetScore = (player: PlayerMatch, hole: Hole, grossScore: number) => {
    const strokesReceived = getPlayerStrokesReceived(player, hole);
    return grossScore - strokesReceived;
  };

  const saveScores = async () => {
    setSaving(true);
    try {
      // Calculate net scores and points for each entry
      const updatedScores = await calculateNetScoresAndPoints(localScores);
      
      // Update the parent component with the new scores
      onScoresChange(updatedScores);
      
      // Calculate match results for each player
      // First, group scores by player
      const scoresByPlayer: Record<string, Score[]> = {};
      updatedScores.forEach(score => {
        if (!scoresByPlayer[score.player_id]) {
          scoresByPlayer[score.player_id] = [];
        }
        scoresByPlayer[score.player_id].push(score);
      });
      
      // Calculate totals for each player
      const matchResults = Object.entries(scoresByPlayer).map(([playerId, scores]) => {
        const grossTotal = scores.reduce((sum, score) => sum + score.score, 0);
        const netTotal = scores.reduce((sum, score) => sum + (score.net_score || 0), 0);
        const pointsTotal = scores.reduce((sum, score) => sum + (score.points || 0), 0);
        
        return {
          match_id: matchId,
          player_id: playerId,
          gross_score: grossTotal,
          net_score: netTotal,
          points: pointsTotal
        };
      });
      
      // Ensure the total points for all players equals 12
      if (matchResults.length === 2) {
        const totalPoints = matchResults.reduce((sum, result) => sum + result.points, 0);
        if (totalPoints !== 12) {
          console.warn(`Total points (${totalPoints}) does not equal 12. Adjusting match results...`);
          
          // Calculate the adjustment needed
          const adjustment = (12 - totalPoints) / matchResults.length;
          
          // Apply the adjustment evenly to all players
          matchResults.forEach(result => {
            result.points += adjustment;
          });
        }
      }
      
      // Save match results to Supabase
      try {
        // First, delete any existing match results for this match
        const { error: deleteError } = await supabase
          .from('match_results')
          .delete()
          .eq('match_id', matchId);
        
        if (deleteError && deleteError.code !== '42P01' && deleteError.code !== '404' && (deleteError as any).status !== 404) {
          console.error('Error deleting existing match results:', deleteError);
        }
        
        // Then insert the new match results
        const { error: insertError } = await supabase
          .from('match_results')
          .insert(matchResults);
        
        if (insertError) {
          // Handle various error cases including table not found (404) and PostgreSQL undefined table (42P01)
          if (insertError.code === '42P01' || insertError.code === '404' || (insertError as any).status === 404) {
            console.warn('match_results table does not exist. Using local state only.');
          } else {
            console.error('Error inserting match results:', insertError);
          }
        } else {
          console.log('Match results saved successfully');
        }
        
        // Save the updated scores to match_scores table
        // First, delete existing scores for this match
        const { error: deleteScoresError } = await supabase
          .from('match_scores')
          .delete()
          .eq('match_id', matchId);
          
        if (deleteScoresError) {
          console.error('Error deleting existing scores:', deleteScoresError);
        }
        
        // Then insert the updated scores
        const { error: insertScoresError } = await supabase
          .from('match_scores')
          .insert(updatedScores);
          
        if (insertScoresError) {
          console.error('Error inserting updated scores:', insertScoresError);
        } else {
          console.log('Scores saved successfully to match_scores table');
        }
      } catch (error) {
        console.error('Error saving match results:', error);
      }
    } catch (error) {
      console.error('Error saving scores:', error);
    } finally {
      setSaving(false);
    }
  };

  const calculateNetScoresAndPoints = async (scores: Score[]): Promise<Score[]> => {
    const scoresWithNet = scores.map(score => {
      const player = players.find(p => p.player_id === score.player_id);
      const hole = holes.find(h => h.number === score.hole_number);
      
      if (!player || !hole) return score;
      
      const netScore = calculateNetScore(player, hole, score.score);
      
      return {
        ...score,
        net_score: netScore,
        tee_id: player.tee_id // Include tee_id from player data
      };
    });
    
    // Group scores by hole to calculate points
    const scoresByHole: Record<number, Score[]> = {};
    
    scoresWithNet.forEach(score => {
      if (!scoresByHole[score.hole_number]) {
        scoresByHole[score.hole_number] = [];
      }
      scoresByHole[score.hole_number].push(score);
    });
    
    // Calculate points for each hole
    const scoresWithPoints = scoresWithNet.map(score => {
      const holeScores = scoresByHole[score.hole_number] || [];
      
      if (holeScores.length < 2) return { ...score, points: 0 };
      
      // Sort by net score (lowest first)
      const sortedScores = [...holeScores].sort((a, b) => 
        (a.net_score || 999) - (b.net_score || 999)
      );
      
      // Determine points
      let points = 0;
      
      // If this player has the lowest net score
      if (sortedScores[0].player_id === score.player_id) {
        // Check if tied
        if (sortedScores.length > 1 && sortedScores[0].net_score === sortedScores[1].net_score) {
          points = 0.5; // Tie for lowest score
        } else {
          points = 1; // Outright lowest score
        }
      } 
      // If tied for lowest
      else if (sortedScores.length > 1 && 
               sortedScores[1].player_id === score.player_id && 
               sortedScores[0].net_score === sortedScores[1].net_score) {
        points = 0.5;
      }
      
      return { ...score, points };
    });
    
    return scoresWithPoints;
  };

  return (
    <Box sx={{ width: '100%', mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Button 
          variant="outlined" 
          onClick={onNavigateToScorecard}
          startIcon={<ArrowBackIcon />}
        >
          View Scorecard
        </Button>
        <Typography variant="h6">
          Hole {currentHole.number} - Par {currentHole.par} - {currentHole.yardage} yards
        </Typography>
        <Button 
          variant="contained" 
          onClick={saveScores}
          disabled={saving}
        >
          Save Scores
        </Button>
      </Box>
      
      <TableContainer component={Paper} sx={{ mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Player</TableCell>
              <TableCell align="center">HCP</TableCell>
              <TableCell align="center">Strokes</TableCell>
              <TableCell align="center">Max</TableCell>
              <TableCell align="center">Score</TableCell>
              <TableCell align="center">Net</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {players.map((player) => {
              const strokesReceived = getPlayerStrokesReceived(player, currentHole);
              const grossScore = getScoreForPlayerAndHole(player.player_id, currentHole.number);
              const netScore = grossScore !== '' 
                ? Number(grossScore) - strokesReceived 
                : null;
              
              return (
                <TableRow key={player.player_id}>
                  <TableCell>
                    {player.name} {strokesReceived > 0 && <span style={{ color: 'green' }}>*</span>}
                  </TableCell>
                  <TableCell align="center">{player.handicap}</TableCell>
                  <TableCell align="center">{strokesReceived}</TableCell>
                  <TableCell align="center">{getMaxScore(player, currentHole)}</TableCell>
                  <TableCell align="center">
                    <TextField
                      variant="outlined"
                      size="small"
                      value={grossScore}
                      onChange={(e) => handleScoreChange(player.player_id, currentHole.number, e.target.value)}
                      inputProps={{ 
                        style: { textAlign: 'center' },
                        min: 1,
                        max: 15
                      }}
                      sx={{ width: '80px' }}
                    />
                  </TableCell>
                  <TableCell align="center">
                    {netScore !== null ? netScore : '-'}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
        {/* Hole navigation arrows */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton 
            onClick={handlePrevHole} 
            disabled={currentHoleIndex === 0}
            color="primary"
          >
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6">
            Hole {currentHole.number} / {players.length > 0 ? (players[0].nine_played === NinePlayed.Front ? '9' : '18') : '9'}
          </Typography>
          <IconButton 
            onClick={handleNextHole} 
            disabled={currentHoleIndex >= holes.length - 1}
            color="primary"
          >
            <ArrowForwardIcon />
          </IconButton>
        </Box>
        
        {/* Quick navigation buttons for the 9 holes */}
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1 }}>
          {holes.map((hole, index) => (
            <Tooltip key={hole.number} title={`Hole ${hole.number}`}>
              <Button 
                variant={currentHoleIndex === index ? 'contained' : 'outlined'}
                color="primary"
                size="small"
                onClick={() => setCurrentHoleIndex(index)}
                sx={{ minWidth: '36px', height: '36px', p: 0 }}
              >
                {hole.number}
              </Button>
            </Tooltip>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

export default HoleByHole;
