import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  TableContainer, 
  Table, 
  TableHead, 
  TableRow, 
  TableCell, 
  TableBody, 
  Paper, 
  Button, 
  TextField,
  Tooltip,
  IconButton
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import { Hole, PlayerMatch, Score, MatchScore } from '../../types/scoreTypes';
import { supabase } from '../../utils/supabaseClient';

interface ScorecardProps {
  matchId: string;
  players: PlayerMatch[];
  holes: Hole[];
  scores: Score[];
  onScoresChange: (updatedScores: Score[]) => void;
}

const Scorecard: React.FC<ScorecardProps> = ({
  matchId,
  players,
  holes,
  scores,
  onScoresChange
}) => {
  const [editMode, setEditMode] = useState(false);
  const [localScores, setLocalScores] = useState<Score[]>(scores);
  const [editingScore, setEditingScore] = useState<{
    playerId: string;
    holeNumber: number;
    currentValue: number | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [matchScores, setMatchScores] = useState<MatchScore[]>([]);

  useEffect(() => {
    setLocalScores(scores);
    calculateMatchScores(scores);
  }, [scores, players, holes]);

  const getScoreColor = (score: number | null, par: number) => {
    if (score === null || score === undefined) return 'inherit';
    if (score < par) return 'red';
    if (score === par) return 'blue';
    return 'inherit'; 
  };

  const getPlayerStrokesReceived = (player: PlayerMatch, hole: Hole) => {
    // Calculate strokes received based on handicap and stroke index
    const strokesReceived = Math.floor(player.handicap / 18) + 
      (hole.strokeIndex <= (player.handicap % 18) ? 1 : 0);
    return strokesReceived;
  };

  const getScoreForPlayerAndHole = (playerId: string, holeNumber: number) => {
    const score = localScores.find(
      s => s.player_id === playerId && s.hole_number === holeNumber
    );
    return score ? score.gross_score : '';
  };

  const getNetScoreForPlayerAndHole = (player: PlayerMatch, hole: Hole) => {
    const grossScore = getScoreForPlayerAndHole(player.player_id, hole.number);
    if (grossScore === '') return null;
    
    const strokesReceived = getPlayerStrokesReceived(player, hole);
    return typeof grossScore === 'string' ? parseInt(grossScore, 10) - strokesReceived : grossScore - strokesReceived;
  };

  const getPointsForPlayerAndHole = (playerId: string, holeNumber: number) => {
    const score = localScores.find(
      s => s.player_id === playerId && s.hole_number === holeNumber
    );
    return score && score.points !== undefined ? score.points : '';
  };

  const calculateMatchScores = (scores: Score[]) => {
    const playerScores: MatchScore[] = players.map(player => ({
      player_id: player.player_id,
      gross_total: 0,
      net_total: 0,
      points_total: 0
    }));

    // Calculate totals for each player
    scores.forEach(score => {
      const playerScoreIndex = playerScores.findIndex(ps => ps.player_id === score.player_id);
      if (playerScoreIndex >= 0) {
        playerScores[playerScoreIndex].gross_total += score.gross_score || 0;
        playerScores[playerScoreIndex].net_total += score.net_score || 0;
        playerScores[playerScoreIndex].points_total += score.points || 0;
      }
    });

    setMatchScores(playerScores);
  };
  
  // Determine the winner of the overall low net (3 points)
  const getOverallNetWinner = () => {
    if (matchScores.length < 2) return null;
    
    // Sort by net total (lowest first)
    const sortedByNet = [...matchScores].sort((a, b) => a.net_total - b.net_total);
    
    // Check if there's a tie for lowest net
    if (sortedByNet[0].net_total === sortedByNet[1].net_total) {
      // Tie - both get 1.5 points
      return {
        tie: true,
        playerIds: [sortedByNet[0].player_id, sortedByNet[1].player_id],
        points: 1.5
      };
    } else {
      // Clear winner - gets 3 points
      return {
        tie: false,
        playerIds: [sortedByNet[0].player_id],
        points: 3
      };
    }
  };

  const toggleEditMode = () => {
    // If we're exiting edit mode and there's a score being edited, save it first
    if (editMode && editingScore) {
      saveCurrentScore();
    }
    
    setEditMode(!editMode);
    // Clear any editing state when toggling
    setEditingScore(null);
  };

  const handleScoreClick = (playerId: string, holeNumber: number, currentValue: number | null) => {
    if (!editMode) return;
    
    // If we're already editing a score, save it first
    if (editingScore) {
      saveCurrentScore();
    }
    
    setEditingScore({
      playerId,
      holeNumber,
      currentValue
    });
  };

  const handleScoreChange = (value: string) => {
    if (!editingScore) return;
    
    const numericValue = value === '' ? null : parseInt(value, 10);
    
    if (value !== '' && (isNaN(numericValue!) || numericValue! < 1 || numericValue! > 15)) {
      return;
    }
    
    setEditingScore({
      ...editingScore,
      currentValue: numericValue
    });
  };

  const saveCurrentScore = () => {
    if (!editingScore) return;
    
    const { playerId, holeNumber, currentValue } = editingScore;
    
    // Find if there's already a score for this player and hole
    const existingScoreIndex = localScores.findIndex(
      s => s.player_id === playerId && s.hole_number === holeNumber
    );
    
    const updatedScores = [...localScores];
    
    if (existingScoreIndex >= 0 && currentValue !== null) {
      // Update existing score
      updatedScores[existingScoreIndex] = {
        ...updatedScores[existingScoreIndex],
        gross_score: currentValue
      };
    } else if (existingScoreIndex >= 0 && currentValue === null) {
      // Remove score if value is null/empty
      updatedScores.splice(existingScoreIndex, 1);
    } else if (currentValue !== null) {
      // Create new score entry
      updatedScores.push({
        match_id: matchId,
        player_id: playerId,
        hole_number: holeNumber,
        gross_score: currentValue
      });
    }
    
    setLocalScores(updatedScores);
    setEditingScore(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveCurrentScore();
    } else if (e.key === 'Escape') {
      setEditingScore(null);
    }
  };

  const saveScores = async () => {
    setSaving(true);
    try {
      // If there's a score being edited, save it first
      if (editingScore) {
        saveCurrentScore();
      }
      
      // Calculate net scores and points for each entry
      const updatedScores = await calculateNetScoresAndPoints(localScores);
      
      // Update the parent component with the new scores
      onScoresChange(updatedScores);
      
      // Calculate match results for each player
      const matchResults = matchScores.map(playerScore => ({
        match_id: matchId,
        player_id: playerScore.player_id,
        gross_score: playerScore.gross_total,
        net_score: playerScore.net_total,
        points: playerScore.points_total
      }));
      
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
      } catch (error) {
        console.error('Error saving match results:', error);
      }
      
      // Exit edit mode after saving
      setEditMode(false);
      
      // Update match scores
      calculateMatchScores(updatedScores);
    } catch (error) {
      console.error('Error saving scores:', error);
    } finally {
      setSaving(false);
    }
  };

  const calculateNetScoresAndPoints = async (scores: Score[]): Promise<Score[]> => {
    // First, calculate net scores
    const scoresWithNet = scores.map(score => {
      const player = players.find(p => p.player_id === score.player_id);
      const hole = holes.find(h => h.number === score.hole_number);
      
      if (!player || !hole) return score;
      
      const strokesReceived = getPlayerStrokesReceived(player, hole);
      const netScore = score.gross_score - strokesReceived;
      
      return {
        ...score,
        net_score: netScore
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
    
    // Calculate points for each hole (1 point per hole, 0.5 for ties)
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
    
    // Calculate total points per player for the 9 holes
    const playerPointsMap: Record<string, number> = {};
    players.forEach(player => {
      playerPointsMap[player.player_id] = 0;
    });
    
    scoresWithPoints.forEach(score => {
      if (playerPointsMap[score.player_id] !== undefined) {
        playerPointsMap[score.player_id] += score.points || 0;
      }
    });
    
    // Calculate overall low net (3 points)
    // Group scores by player
    const scoresByPlayer: Record<string, Score[]> = {};
    scoresWithPoints.forEach(score => {
      if (!scoresByPlayer[score.player_id]) {
        scoresByPlayer[score.player_id] = [];
      }
      scoresByPlayer[score.player_id].push(score);
    });
    
    // Calculate total net score for each player
    const playerNetTotals: {playerId: string, netTotal: number}[] = [];
    Object.entries(scoresByPlayer).forEach(([playerId, playerScores]) => {
      const netTotal = playerScores.reduce((sum, score) => sum + (score.net_score || 0), 0);
      playerNetTotals.push({ playerId, netTotal });
    });
    
    // Sort by net total (lowest first)
    playerNetTotals.sort((a, b) => a.netTotal - b.netTotal);
    
    // Assign overall low net points (3 points, or 1.5 each if tied)
    if (playerNetTotals.length >= 2) {
      if (playerNetTotals[0].netTotal === playerNetTotals[1].netTotal) {
        // Tie - both get 1.5 points
        playerPointsMap[playerNetTotals[0].playerId] += 1.5;
        playerPointsMap[playerNetTotals[1].playerId] += 1.5;
      } else {
        // Clear winner - gets 3 points
        playerPointsMap[playerNetTotals[0].playerId] += 3;
      }
    }
    
    // Update the scores with the final points (including overall low net)
    // Find the last hole for each player to add the overall low net points
    const lastHoleByPlayer: Record<string, number> = {};
    scoresWithPoints.forEach(score => {
      if (!lastHoleByPlayer[score.player_id] || score.hole_number > lastHoleByPlayer[score.player_id]) {
        lastHoleByPlayer[score.player_id] = score.hole_number;
      }
    });
    
    // Ensure the total points for all players equals 12
    const totalPoints = Object.values(playerPointsMap).reduce((sum, points) => sum + points, 0);
    if (totalPoints !== 12 && players.length === 2) {
      console.warn(`Total points (${totalPoints}) does not equal 12. Adjusting...`);
      
      // Calculate the adjustment needed
      const adjustment = (12 - totalPoints) / players.length;
      
      // Apply the adjustment evenly to all players
      players.forEach(player => {
        playerPointsMap[player.player_id] += adjustment;
      });
    }
    
    // Return the scores with the final points
    return scoresWithPoints;
  };

  return (
    <Box sx={{ width: '100%', mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', mb: 2 }}>
        <Button 
          variant="contained" 
          startIcon={editMode ? <SaveIcon /> : <EditIcon />}
          onClick={editMode ? saveScores : toggleEditMode}
          color={editMode ? "success" : "primary"}
          disabled={saving}
        >
          {editMode ? "Save Scores" : "Edit Scores"}
        </Button>
      </Box>
      
      <TableContainer component={Paper} sx={{ mb: 3, overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 650 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ minWidth: 100 }}>Player</TableCell>
              <TableCell align="center" sx={{ minWidth: 60 }}>HCP</TableCell>
              {holes.map(hole => (
                <TableCell key={`hole-${hole.number}`} align="center" sx={{ minWidth: 40 }}>
                  {hole.number}
                </TableCell>
              ))}
              <TableCell align="center" sx={{ minWidth: 50 }}>Total</TableCell>
              <TableCell align="center" sx={{ minWidth: 50 }}>Net</TableCell>
              <TableCell align="center" sx={{ minWidth: 50 }}>Pts</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Par</TableCell>
              <TableCell align="center"></TableCell>
              {holes.map(hole => (
                <TableCell key={`par-${hole.number}`} align="center">
                  {hole.par}
                </TableCell>
              ))}
              <TableCell align="center">
                {holes.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Yardage</TableCell>
              <TableCell align="center"></TableCell>
              {holes.map(hole => (
                <TableCell key={`yardage-${hole.number}`} align="center">
                  {hole.yardage}
                </TableCell>
              ))}
              <TableCell align="center">
                {holes.reduce((sum, hole) => sum + hole.yardage, 0)}
              </TableCell>
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
            </TableRow>
            <TableRow>
              <TableCell>S.I.</TableCell>
              <TableCell align="center"></TableCell>
              {holes.map(hole => (
                <TableCell key={`si-${hole.number}`} align="center">
                  {hole.strokeIndex}
                </TableCell>
              ))}
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {players.map(player => {
              const playerScore = matchScores.find(s => s.player_id === player.player_id) || {
                gross_total: 0,
                net_total: 0,
                points_total: 0
              };
              
              return (
                <TableRow key={player.player_id}>
                  <TableCell>{player.name}</TableCell>
                  <TableCell align="center">{player.handicap}</TableCell>
                  
                  {holes.map(hole => {
                    const strokesReceived = getPlayerStrokesReceived(player, hole);
                    const grossScore = getScoreForPlayerAndHole(player.player_id, hole.number);
                    const netScore = getNetScoreForPlayerAndHole(player, hole);
                    const points = getPointsForPlayerAndHole(player.player_id, hole.number);
                    
                    const isEditing = editingScore && 
                      editingScore.playerId === player.player_id && 
                      editingScore.holeNumber === hole.number;
                    
                    return (
                      <TableCell 
                        key={`score-${player.player_id}-${hole.number}`}
                        align="center"
                        onClick={() => handleScoreClick(player.player_id, hole.number, grossScore === '' ? null : Number(grossScore))}
                        sx={editMode && !isEditing ? { 
                          cursor: 'pointer',
                          '&:hover': { backgroundColor: 'rgba(0, 0, 0, 0.04)' },
                          position: 'relative'
                        } : { position: 'relative' }}
                      >
                        {isEditing ? (
                          <TextField
                            autoFocus
                            variant="standard"
                            value={editingScore.currentValue === null ? '' : editingScore.currentValue}
                            onChange={(e) => handleScoreChange(e.target.value)}
                            onBlur={saveCurrentScore}
                            onKeyDown={handleKeyDown}
                            inputProps={{ 
                              style: { textAlign: 'center' },
                              min: 1,
                              max: 15
                            }}
                            sx={{ width: '40px' }}
                          />
                        ) : (
                          <>
                            <Typography
                              variant="body2"
                              sx={{
                                color: hole.par && grossScore !== '' ? 
                                  getScoreColor(Number(grossScore), hole.par) : 'inherit',
                                fontWeight: strokesReceived > 0 ? 'bold' : 'normal'
                              }}
                            >
                              {grossScore !== '' ? String(grossScore) : '-'}
                            </Typography>
                            {strokesReceived > 0 && (
                              <Typography 
                                variant="caption" 
                                sx={{ 
                                  color: 'green',
                                  position: 'absolute',
                                  top: 2,
                                  right: 2,
                                  fontSize: '0.7rem'
                                }}
                              >
                                *
                              </Typography>
                            )}
                            {points && (typeof points === 'string' ? points !== '' : true) && Number(points) > 0 && (
                              <Typography 
                                variant="caption" 
                                sx={{ 
                                  color: 'blue',
                                  position: 'absolute',
                                  bottom: 2,
                                  right: 2,
                                  fontSize: '0.7rem'
                                }}
                              >
                                {points}
                              </Typography>
                            )}
                          </>
                        )}
                      </TableCell>
                    );
                  })}
                  
                  <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                    {playerScore.gross_total || '-'}
                  </TableCell>
                  <TableCell align="center" sx={{ fontWeight: 'bold', position: 'relative' }}>
                    {playerScore.net_total || '-'}
                    {(() => {
                      const netWinner = getOverallNetWinner();
                      if (netWinner && netWinner.playerIds.includes(player.player_id)) {
                        return (
                          <Typography 
                            variant="caption" 
                            sx={{ 
                              color: 'blue',
                              position: 'absolute',
                              bottom: 2,
                              right: 2,
                              fontSize: '0.7rem'
                            }}
                          >
                            {netWinner.points}
                          </Typography>
                        );
                      }
                      return null;
                    })()}
                  </TableCell>
                  <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                    {playerScore.points_total || '-'}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      
      <Typography variant="body2" color="text.secondary">
        * Indicates holes where player receives a stroke based on handicap
      </Typography>
    </Box>
  );
};

export default Scorecard;
