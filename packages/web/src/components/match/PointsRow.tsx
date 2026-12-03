import React from 'react';
import { TableRow, TableCell, Typography } from '@mui/material';
import { HoleNumber, PlayerScores } from '@saps-golf/core/types/scoreTypes';
import { calculateHolePoints, calculateNetScore, calculateTotalPoints } from '@saps-golf/core/utils/scoreCalculations';

interface PointsRowProps {
  playerName: string;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  playerStrokeHoles: number[] | Set<number>;
  opponentStrokeHoles: number[] | Set<number>;
  holes: Array<{ hole_number: number; par: number; stroke_index: number }>; // Currently unused but kept for future extensibility
  isPlayerRow: boolean; // true for player, false for opponent
  /** For completed matches, show the authoritative stored total instead of recalculating. */
  storedTotal?: number | null;
  /** Classic seasons add 3 for low net; 9 and 9 seasons score hole points only. */
  lowNetBonus?: boolean;
}

export const PointsRow: React.FC<PointsRowProps> = ({
  playerName: _playerName,
  playerScores,
  opponentScores,
  playerStrokeHoles,
  opponentStrokeHoles,
  holes: _holes,
  isPlayerRow,
  storedTotal,
  lowNetBonus = true,
}) => {
  const getStrokeCount = (holeNumber: number, strokeHoles: number[] | Set<number>): number => {
    if (strokeHoles instanceof Set) {
      return strokeHoles.has(holeNumber) ? 1 : 0;
    }
    // Count occurrences of holeNumber in the array (for multiple strokes)
    return strokeHoles.filter(hole => hole === holeNumber).length;
  };

  const getHoleScore = (scores: PlayerScores, holeNumber: HoleNumber): number | null => {
    return scores[holeNumber] ?? null;
  };

  // Calculate total points for this player
  const calculateMatchPoints = (): number => {
    const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
    let playerNetTotal = 0;
    let opponentNetTotal = 0;
    
    for (let holeNumber = 1; holeNumber <= 9; holeNumber++) {
      const playerGross = getHoleScore(playerScores, holeNumber as HoleNumber);
      const opponentGross = getHoleScore(opponentScores, holeNumber as HoleNumber);
      
      if (playerGross !== null && opponentGross !== null) {
        const playerStrokes = getStrokeCount(holeNumber, playerStrokeHoles);
        const opponentStrokes = getStrokeCount(holeNumber, opponentStrokeHoles);
        
        const playerNet = calculateNetScore(playerGross, playerStrokes);
        const opponentNet = calculateNetScore(opponentGross, opponentStrokes);
        
        // Add to net totals
        playerNetTotal += playerNet;
        opponentNetTotal += opponentNet;
        
        // Calculate hole points
        const holePoints = calculateHolePoints(playerNet, opponentNet);
        holePointsArray.push(holePoints);
      } else {
        // No points for incomplete holes
        holePointsArray.push({ player1Points: 0, player2Points: 0 });
      }
    }
    
    // Total match points (with the 3-point low-net bonus in classic seasons)
    const totalPoints = calculateTotalPoints(holePointsArray, playerNetTotal, opponentNetTotal, lowNetBonus);
    return isPlayerRow ? totalPoints.player1Points : totalPoints.player2Points;
  };

  return (
    <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.02)' }}>
      <TableCell>
        <Typography variant="caption" color="primary" fontWeight="bold">
          Points
        </Typography>
      </TableCell>
      {Array.from({ length: 9 }, (_, i) => i + 1).map((holeNumber) => {
        const playerGross = getHoleScore(playerScores, holeNumber as HoleNumber);
        const opponentGross = getHoleScore(opponentScores, holeNumber as HoleNumber);
        
        let points = 0;
        
        // Only calculate points if both players have scores for this hole
        if (playerGross !== null && opponentGross !== null) {
          const playerStrokes = getStrokeCount(holeNumber, playerStrokeHoles);
          const opponentStrokes = getStrokeCount(holeNumber, opponentStrokeHoles);
          
          const playerNet = calculateNetScore(playerGross, playerStrokes);
          const opponentNet = calculateNetScore(opponentGross, opponentStrokes);
          
          // Always calculate from the perspective of player vs opponent
          // playerNet is always first argument, opponentNet is always second
          const holePoints = calculateHolePoints(playerNet, opponentNet);
          
          // The key fix: this row shows points for the "player" in this row's context
          // If this is the player row (isPlayerRow=true), show player1Points
          // If this is the opponent row (isPlayerRow=false), show player2Points
          points = isPlayerRow ? holePoints.player1Points : holePoints.player2Points;
        }

        return (
          <TableCell key={`points-${holeNumber}`} align="center">
            <Typography 
              variant="caption" 
              sx={{ 
                color: points > 0.5 ? 'success.main' : points === 0.5 ? 'warning.main' : 'text.secondary',
                fontWeight: points > 0 ? 'bold' : 'normal',
                fontSize: '0.75rem'
              }}
            >
              {playerGross !== null && opponentGross !== null ? points : '-'}
            </Typography>
          </TableCell>
        );
      })}
      <TableCell align="center">
        <Typography
          variant="caption"
          fontWeight="bold"
          sx={{
            color: 'primary.main',
            fontSize: '0.8rem'
          }}
        >
          {storedTotal != null ? storedTotal : calculateMatchPoints()}
        </Typography>
      </TableCell>
    </TableRow>
  );
};

export default PointsRow;
