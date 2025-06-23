import React, { useMemo } from 'react';
import { 
  Box, 
  Typography, 
  TableContainer, 
  Table, 
  TableHead, 
  TableRow, 
  TableCell, 
  TableBody, 
  Paper
} from '@mui/material';
import { Hole, Score, UpcomingMatch, InProgressMatch } from '@saps-golf/shared';
import { 
  getPlayerStrokeCountForHole,
  calculateNetScore
} from '@saps-golf/shared';
import { NinePlayed } from '@saps-golf/shared';

interface ScorecardProps {
  match: UpcomingMatch;
  playerMatch: InProgressMatch;
  holes: Hole[];
  scores: Score[];
}

const Scorecard: React.FC<ScorecardProps> = ({
  match,
  playerMatch,
  holes,
  scores
}) => {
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
    
    return result;
  }, [holes]);
  
 
  
  // Get the score for a player on a specific hole used for both player and opponent
  const getScoreForHole = (playerId: string, holeNumber: number): number | null => {
    const score = scores.find(s => s.player_id === playerId && s.hole_number === holeNumber);
    return score?.score || null;
  };
  
  // Calculate total score for a player on a set of holes used for both player and opponent
  const calculateTotalScore = (playerId: string, holesToCalculate: Hole[]): number => {
    return holesToCalculate.reduce((total, hole) => {
      const score = getScoreForHole(playerId, hole.number);
      return total + (score || 0);
    }, 0);
  };
  
  // Render a score cell for a player on a specific hole used for both player and opponent
  const renderScoreCell = (playerId: string, playerHcp: number, hole: Hole) => {
    const score = getScoreForHole(playerId, hole.number);
    const strokeCount = hole.strokeIndex ? 
      getPlayerStrokeCountForHole(playerHcp, hole.strokeIndex) : 0;
    const netScore = score !== null ? calculateNetScore(score, strokeCount) : null;
    
    return (
      <TableCell key={`${playerId}-${hole.number}`} align="center">
        {score || ''}
        {netScore !== null && netScore !== score && (
          <Typography variant="caption" display="block" color="text.secondary">
            ({netScore})
          </Typography>
        )}
      </TableCell>
    );
  };
  
  // Get holes for a specific player based on their tee and nine played
  const getHolesForPlayer = (playerId: string) => {
    const teeId = playerMatch.tee_id;
    const nine = playerMatch.nine_played || NinePlayed.Front;
    return holesByTeeAndNine[teeId]?.[nine as 'front' | 'back'] || [];
  };
  
  const nineHolesFB = playerMatch.nine_played === NinePlayed.Front ? holesByTeeAndNine[playerMatch.tee_id]?.front : holesByTeeAndNine[playerMatch.tee_id]?.back;
  
  // Render the scorecard
  return (
    <Box sx={{ width: '100%', overflowX: 'auto' }}>
      {Object.entries(holesByTeeAndNine).map(([teeId, nineHoles]) => (
        <Box key={teeId} mb={4}>
          <Typography variant="h6" gutterBottom>
            {teeId === 'default' ? 'Main Course' : `Tee ${teeId}`}
          </Typography>
          
          {/* Front Nine */}
          {nineHolesFB.length > 0 && (
            <Box mb={4}>
              <Typography variant="subtitle1" gutterBottom>Front Nine</Typography>
              <TableContainer component={Paper} elevation={2}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Player</TableCell>
                      <TableCell>HCP</TableCell>
                      {nineHolesFB.map(hole => (
                        <TableCell key={hole.number} align="center">
                          {hole.number}
                        </TableCell>
                      ))}
                      <TableCell align="center">Total</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Par</TableCell>
                      <TableCell></TableCell>
                      {nineHolesFB.map(hole => (
                        <TableCell key={`par-${hole.number}`} align="center">
                          {hole.par}
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        {nineHoles.front.reduce((sum, hole) => sum + (hole.par || 0), 0)}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>  
                      <TableRow key={playerMatch.player_id}>
                        <TableCell>{playerMatch.player_name}</TableCell>
                        <TableCell align="center">{match.player_hcp}</TableCell>
                        {nineHoles.front.map(hole => renderScoreCell(playerMatch.player_id, match.player_hcp, hole))}
                        <TableCell align="center">
                          {calculateTotalScore(playerMatch.player_id, nineHoles.front)}
                        </TableCell>
                      </TableRow>

                      <TableRow key={playerMatch.opponent_id}>
                        <TableCell>{playerMatch.opponent_name}</TableCell>
                        <TableCell align="center">{match.opponent_hcp}</TableCell>
                        {nineHoles.back.map(hole => renderScoreCell(playerMatch.opponent_id, match.opponent_hcp, hole))}
                        <TableCell align="center">
                          {calculateTotalScore(playerMatch.opponent_id, nineHoles.back)}
                        </TableCell>
                      </TableRow>

                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </Box>
      ))}
    </Box>
  );
};

export default Scorecard;
