import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  CircularProgress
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
  // We'll calculate low net winners directly in the render
  
  // Group players by which 9 they're playing (front or back)
  const playersByNine = useMemo(() => {
    const groups: { front: PlayerMatch[], back: PlayerMatch[] } = {
      front: [],
      back: []
    };
    
    players.forEach(player => {
      const nine = player.nine_played || 'front';
      groups[nine].push(player);
    });
    
    return groups;
  }, [players]);
  
  // Group holes by tee and nine played
  const holesByTeeAndNine = useMemo(() => {
    // Group holes by tee_id first
    const holesByTee: Record<string, Hole[]> = {};
    
    holes.forEach(hole => {
      const teeId = hole.tee_id || 'default';
      if (!holesByTee[teeId]) {
        holesByTee[teeId] = [];
      }
      holesByTee[teeId].push(hole);
    });
    
    // Then for each tee, separate front and back nine
    const result: Record<string, { front: Hole[], back: Hole[] }> = {};
    
    Object.entries(holesByTee).forEach(([teeId, teeHoles]) => {
      const frontNineHoles = teeHoles.filter(hole => hole.number >= 1 && hole.number <= 9);
      const backNineHoles = teeHoles.filter(hole => hole.number >= 10 && hole.number <= 18);
      
      result[teeId] = {
        front: frontNineHoles.length > 0 ? frontNineHoles : [],
        back: backNineHoles.length > 0 ? backNineHoles : []
      };
    });
    
    console.log('Holes grouped by tee and nine:', result);
    return result;
  }, [holes]);
  
  // Get holes for a specific player based on their tee and nine played
  const getHolesForPlayer = useCallback((player: PlayerMatch) => {
    const teeId = player.tee_id || 'default';
    const nine = player.nine_played || 'front';
    
    // If we have holes for this tee, return them
    if (holesByTeeAndNine[teeId]) {
      return holesByTeeAndNine[teeId][nine];
    }
    
    // If not, return an empty array
    return [];
  }, [holesByTeeAndNine]);
  
  // Get all unique holes for a specific nine (front or back)
  const getAllHolesForNine = useCallback((nine: 'front' | 'back') => {
    // For each hole number, we'll only show one entry in the scorecard
    // The range is 1-9 for front nine and 10-18 for back nine
    const startHole = nine === 'front' ? 1 : 10;
    const endHole = nine === 'front' ? 9 : 18;
    
    // Create a standard set of holes with the correct numbers
    const standardHoles: Hole[] = [];
    
    for (let holeNum = startHole; holeNum <= endHole; holeNum++) {
      // Find any hole with this number from any tee
      let holeFound = false;
      
      // Try to find this hole number in any of the tees
      Object.values(holesByTeeAndNine).forEach(teeHoles => {
        if (holeFound) return; // Skip if we already found a hole
        
        const hole = teeHoles[nine].find(h => h.number === holeNum);
        if (hole) {
          standardHoles.push(hole);
          holeFound = true;
        }
      });
      
      // If no hole was found with this number, create a default one
      if (!holeFound) {
        standardHoles.push({
          number: holeNum,
          par: 4, // Default par
          yardage: 400, // Default yardage
          strokeIndex: holeNum // Simple stroke index
        });
      }
    }
    
    return standardHoles;
  }, [holesByTeeAndNine]);
  
  useEffect(() => {
    // Update local scores when scores prop changes
    setLocalScores(scores);
    
    // Calculate match scores
    calculateMatchScores(scores);
    
    // Load scores from localStorage if available
    const savedScores = localStorage.getItem(`match_scores_${matchId}`);
    if (savedScores && scores.length === 0) {
      try {
        const parsedScores = JSON.parse(savedScores);
        setLocalScores(parsedScores);
        calculateMatchScores(parsedScores);
        // Update parent component
        onScoresChange(parsedScores);
      } catch (error) {
        console.error('Error parsing saved scores:', error);
      }
    }
  }, [scores, matchId, onScoresChange]);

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

  const getPointsForPlayerAndHole = (playerId: string, holeNumber: number): number | null => {
    const score = localScores.find(s => s.player_id === playerId && s.hole_number === holeNumber);
    // Only return points if they are greater than 0
    return (score?.points && score.points > 0) ? score.points : null;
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

    // Calculate overall low net (3 points)
    // Group scores by player
    const scoresByPlayer: Record<string, Score[]> = {};
    scores.forEach(score => {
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
    
    // Track low net points for each player
    const lowNetPointsMap: Record<string, number> = {};
    players.forEach(player => {
      lowNetPointsMap[player.player_id] = 0;
    });
    
    // Assign overall low net points (3 points, or 1.5 each if tied)
    if (playerNetTotals.length >= 2) {
      if (playerNetTotals[0].netTotal === playerNetTotals[1].netTotal) {
        // Tie - both get 1.5 points
        lowNetPointsMap[playerNetTotals[0].playerId] = 1.5;
        lowNetPointsMap[playerNetTotals[1].playerId] = 1.5;
      } else {
        // Clear winner - gets 3 points
        lowNetPointsMap[playerNetTotals[0].playerId] = 3;
      }
    }
    
    // Update player scores with totals
    playerScores.forEach(playerScore => {
      const playerHoleScores = scores.filter(score => score.player_id === playerScore.player_id);
      
      playerScore.gross_total = playerHoleScores.reduce((sum, score) => sum + score.gross_score, 0);
      playerScore.net_total = playerHoleScores.reduce((sum, score) => sum + (score.net_score || 0), 0);
      
      // Calculate hole-by-hole points
      const holePoints = playerHoleScores.reduce((sum, score) => sum + (score.points || 0), 0);
      
      // Add low net points to the total
      const lowNetPoints = lowNetPointsMap[playerScore.player_id] || 0;
      
      // Total points is the sum of hole points and low net points
      playerScore.points_total = holePoints + lowNetPoints;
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
      
      // Save to localStorage
      localStorage.setItem(`match_scores_${matchId}`, JSON.stringify(updatedScores));
      console.log('Scores saved to local storage');
      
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

  const renderScorecardTable = (nineType: 'front' | 'back') => {
    const playersForNine = playersByNine[nineType];
    const holesForNine = getAllHolesForNine(nineType);
    
    if (playersForNine.length === 0 || holesForNine.length === 0) return null;
    
    return (
      <TableContainer component={Paper} sx={{ mb: 3, overflowX: 'auto' }}>
        <Typography variant="h6" sx={{ p: 2, bgcolor: 'primary.main', color: 'white' }}>
          {nineType === 'front' ? 'Front Nine (Holes 1-9)' : 'Back Nine (Holes 10-18)'}
        </Typography>
        <Table size="small" sx={{ minWidth: 650 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ minWidth: 100 }}>Player</TableCell>
              <TableCell align="center" sx={{ minWidth: 60 }}>HCP</TableCell>
              {holesForNine.map(hole => (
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
              {holesForNine.map(hole => (
                <TableCell key={`par-${hole.number}`} align="center">
                  {hole.par}
                </TableCell>
              ))}
              <TableCell align="center">
                {holesForNine.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Yardage</TableCell>
              <TableCell align="center"></TableCell>
              {holesForNine.map(hole => (
                <TableCell key={`yardage-${hole.number}`} align="center">
                  {hole.yardage}
                </TableCell>
              ))}
              <TableCell align="center">
                {holesForNine.reduce((sum, hole) => sum + hole.yardage, 0)}
              </TableCell>
              <TableCell align="center"></TableCell>
              <TableCell align="center"></TableCell>
            </TableRow>
            <TableRow>
              <TableCell>S.I.</TableCell>
              <TableCell align="center"></TableCell>
              {holesForNine.map(hole => (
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
            {playersForNine.map(player => {
              const playerScore = matchScores.find(ms => ms.player_id === player.player_id) || {
                gross_total: 0,
                net_total: 0,
                points_total: 0
              };
              
              return (
                <TableRow key={player.player_id}>
                  <TableCell component="th" scope="row">
                    <Tooltip title={`${player.team_name} - Rank ${player.rank}`}>
                      <Typography variant="body2">{player.name}</Typography>
                    </Tooltip>
                  </TableCell>
                  <TableCell align="center">{player.handicap}</TableCell>
                  
                  {holesForNine.map(hole => {
                    const score = getScoreForPlayerAndHole(player.player_id, hole.number);
                    const netScore = getNetScoreForPlayerAndHole(player, hole);
                    const points = getPointsForPlayerAndHole(player.player_id, hole.number);
                    const isEditing = editingScore && 
                      editingScore.playerId === player.player_id && 
                      editingScore.holeNumber === hole.number;
                    
                    return (
                      <TableCell 
                        key={`score-${player.player_id}-${hole.number}`} 
                        align="center"
                        onClick={() => editMode && handleScoreClick(player.player_id, hole.number, score === '' ? null : Number(score))}
                        sx={{
                          cursor: editMode ? 'pointer' : 'default',
                          backgroundColor: isEditing ? 'rgba(0, 0, 0, 0.04)' : 'inherit',
                          position: 'relative'
                        }}
                      >
                        {isEditing ? (
                          <TextField
                            autoFocus
                            variant="standard"
                            type="number"
                            value={editingScore.currentValue === null ? '' : editingScore.currentValue}
                            onChange={(e) => {
                              if (editingScore) {
                                const value = e.target.value === '' ? null : parseInt(e.target.value, 10);
                                setEditingScore({
                                  ...editingScore,
                                  currentValue: isNaN(value as number) ? null : value
                                });
                              }
                            }}
                            onBlur={saveCurrentScore}
                            onKeyDown={handleKeyDown}
                            InputProps={{
                              disableUnderline: true,
                              sx: { textAlign: 'center' }
                            }}
                            sx={{ width: '40px' }}
                          />
                        ) : (
                          <>
                            <Typography 
                              variant="body2" 
                              sx={{ 
                                color: getScoreColor(score ? Number(score) : null, hole.par),
                                fontWeight: 'medium'
                              }}
                            >
                              {score}
                            </Typography>
                            {netScore !== null && (
                              <Typography 
                                variant="caption" 
                                sx={{ 
                                  display: 'block', 
                                  color: 'text.secondary',
                                  fontSize: '0.7rem'
                                }}
                              >
                                {netScore}
                              </Typography>
                            )}
                            {points && Number(points) > 0 && (
                              <Typography 
                                variant="caption" 
                                sx={{ 
                                  position: 'absolute', 
                                  top: 2, 
                                  right: 2, 
                                  fontSize: '0.6rem',
                                  color: 'primary.main',
                                  fontWeight: 'bold'
                                }}
                              >
                                {typeof points === 'number' ? points.toFixed(1) : points}
                              </Typography>
                            )}
                          </>
                        )}
                      </TableCell>
                    );
                  })}
                  
                  <TableCell align="center">
                    <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                      {playerScore.gross_total}
                    </Typography>
                  </TableCell>
                  <TableCell align="center" sx={{ position: 'relative' }}>
                    <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                      {playerScore.net_total}
                    </Typography>
                    {/* Show low net points in the same format as hole columns */}
                    {playerScore.points_total >= 3 && (
                      <Typography 
                        variant="caption" 
                        sx={{ 
                          position: 'absolute', 
                          top: 2, 
                          right: 2, 
                          fontSize: '0.6rem',
                          color: 'primary.main',
                          fontWeight: 'bold'
                        }}
                      >
                        3.0
                      </Typography>
                    )}
                    {playerScore.points_total === 1.5 && (
                      <Typography 
                        variant="caption" 
                        sx={{ 
                          position: 'absolute', 
                          top: 2, 
                          right: 2, 
                          fontSize: '0.6rem',
                          color: 'primary.main',
                          fontWeight: 'bold'
                        }}
                      >
                        1.5
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="center">
                    <Typography 
                      variant="body2" 
                      sx={{ 
                        fontWeight: 'bold', 
                        color: 'primary.main'
                      }}
                    >
                      {playerScore.points_total > 0 && (
                        <span style={{ color: 'blue' }}>
                          {playerScore.points_total.toFixed(1)}
                        </span>
                      )}
                    </Typography>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    );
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
        
        {!editMode && (
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={saveScores}
            disabled={saving}
            sx={{ ml: 2 }}
          >
            {saving ? 'Saving...' : 'Save to Local Storage'}
          </Button>
        )}
      </Box>
      
      {/* Render Front Nine Scorecard if there are players playing the front nine */}
      {renderScorecardTable('front')}
      
      {/* Render Back Nine Scorecard if there are players playing the back nine */}
      {renderScorecardTable('back')}
      
      {saving && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
          <CircularProgress size={24} />
        </Box>
      )}
    </Box>
  );
};

export default Scorecard;
