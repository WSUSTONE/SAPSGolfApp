import React from 'react';
import { TableRow, TableCell, TextField, Typography } from '@mui/material';
import { HoleNumber, PlayerScores } from '@saps-golf/shared/types/scoreTypes';
import { formatHandicapForDisplay } from '@saps-golf/shared/utils/handicapUtils';
import { calculateNetScore } from '@saps-golf/shared/utils/scoreCalculations';

interface ScoreRowProps {
  player: {
    id: string;
    name: string;
    handicap?: number;
  };
  fullHandicap?: number; // Full 9-hole handicap for max score calculation (not match differential)
  ninePlayed?: 'front' | 'back'; // Which nine is being played (affects stroke allocation)
  scores: PlayerScores;
  isEditable: boolean;
  isEditing: boolean;
  editingScore: {
    holeNumber: HoleNumber;
    score: string;
    playerId?: string;
  } | null;
  strokeHoles: number[] | Set<number>;
  holes: Array<{ hole_number: number; par: number; stroke_index: number }>;
  total: number | string;
  onScoreClick: (holeNumber: number, score: string, playerId: string) => void;
  onScoreChange: (value: string) => void;
  onScoreSave: (holeNumber: number, score: string, playerId: string) => void;
  onEditCancel: () => void;
}

export const ScoreRow: React.FC<ScoreRowProps> = ({
  player,
  fullHandicap,
  ninePlayed = 'front',
  scores,
  isEditable,
  isEditing,
  editingScore,
  strokeHoles,
  holes,
  total,
  onScoreClick,
  onScoreChange,
  onScoreSave,
  onEditCancel,
}) => {
  const getHoleScore = (holeNumber: HoleNumber): number | null => {
    return scores[holeNumber] ?? null;
  };

  const isStrokeHole = (holeNumber: number, strokeHoles: number[] | Set<number>): boolean => {
    if (Array.isArray(strokeHoles)) {
      return strokeHoles.includes(holeNumber);
    }
    return strokeHoles.has(holeNumber);
  };

  // Get the color for a score based on its relation to par
  // Calculate max score for a hole (Net Double Bogey: par + 2 + handicap strokes)
  // Uses player's full 9-hole handicap, not match differential
  // For 9-hole play: front nine uses odd stroke indexes (1,3,5,7,9,11,13,15,17)
  //                  back nine uses even stroke indexes (2,4,6,8,10,12,14,16,18)
  const getMaxScore = (holeNumber: number): number => {
    const hole = holes.find(h => h.hole_number === holeNumber);
    if (!hole) return 99;
    
    // Use fullHandicap if provided, otherwise fall back to player.handicap
    const playerHcp = fullHandicap ?? player.handicap ?? 0;
    
    // Determine which stroke indexes to use based on nine played
    const isOddStrokeIndex = hole.stroke_index % 2 === 1;
    const useThisHole = (ninePlayed === 'front' && isOddStrokeIndex) || 
                        (ninePlayed === 'back' && !isOddStrokeIndex);
    
    // If this hole's stroke index doesn't match the nine being played, no strokes
    if (!useThisHole) {
      const maxScore = hole.par + 2;
      if (holeNumber === 1) {
        console.log(`[MAX SCORE] ${player.name} - Hole ${holeNumber}: HCP=${playerHcp}, StrokeIdx=${hole.stroke_index} (SKIPPED - wrong nine), Par=${hole.par}, Max=${maxScore}`);
      }
      return maxScore;
    }
    
    // Calculate the effective stroke index for this nine (1-9)
    // For front: stroke indexes 1,3,5,7,9,11,13,15,17 become 1,2,3,4,5,6,7,8,9
    // For back: stroke indexes 2,4,6,8,10,12,14,16,18 become 1,2,3,4,5,6,7,8,9
    const effectiveStrokeIndex = Math.ceil(hole.stroke_index / 2);
    
    // Player gets 1 stroke if their 9-hole handicap >= effective stroke index
    // Player gets 2 strokes if their 9-hole handicap >= (9 + effective stroke index)
    let handicapStrokes = 0;
    if (playerHcp >= effectiveStrokeIndex) {
      handicapStrokes = 1;
      if (playerHcp >= (9 + effectiveStrokeIndex)) {
        handicapStrokes = 2;
      }
    }
    
    const maxScore = hole.par + 2 + handicapStrokes;
    
    // Debug logging for first hole only to avoid spam
    if (holeNumber === 1) {
      console.log(`[MAX SCORE] ${player.name} - Hole ${holeNumber}: HCP=${playerHcp}, StrokeIdx=${hole.stroke_index}, EffectiveIdx=${effectiveStrokeIndex}, Par=${hole.par}, HcpStrokes=${handicapStrokes}, Max=${maxScore}`);
    }
    
    return maxScore;
  };

  const getScoreColor = (score: number | null, holeNumber: number): string => {
    if (score === null) return 'inherit';
    
    const hole = holes.find(h => h.hole_number === holeNumber);
    
    if (!hole) {
      return 'inherit';
    }
    
    const par = hole.par;
    const maxScore = getMaxScore(holeNumber);
    
    // Warn if score exceeds max for handicap calculation
    if (score > maxScore) {
      return 'orange'; // Exceeds max (will be adjusted down)
    } else if (score < par) {
      return 'red'; // Under par (birdie, eagle, etc.)
    } else if (score === par) {
      return 'blue'; // Par
    } else {
      return 'black'; // Over par (bogey, double bogey, etc.)
    }
  };

  const getStrokeCount = (holeNumber: number, strokeHoles: number[] | Set<number>): number => {
    if (strokeHoles instanceof Set) {
      return strokeHoles.has(holeNumber as number) ? 1 : 0;
    }
    // Count occurrences of holeNumber in the array (for multiple strokes)
    return strokeHoles.filter(hole => hole === holeNumber).length;
  };

  return (
    <TableRow>
      <TableCell>
        <Typography 
          variant="caption" 
          sx={{ 
            color: 'text.secondary',
            fontSize: '0.65rem',
            fontStyle: 'italic',
            display: 'block',
            mb: 0.5
          }}
        >
          Max
        </Typography>
        <Typography variant="body2" noWrap>
          {player.name}
          {player.handicap != null && (
            <Typography 
              component="span" 
              variant="caption" 
              sx={{ 
                ml: 1, 
                color: 'text.secondary',
                fontWeight: 'bold'
              }}
            >
              (HCP: {formatHandicapForDisplay(player.handicap)})
            </Typography>
          )}
        </Typography>
      </TableCell>
      {Array.from({ length: 9 }, (_, i) => i + 1).map((holeNumber) => {
        const score = getHoleScore(holeNumber as unknown as HoleNumber);
        const getsStroke = isStrokeHole(holeNumber, strokeHoles);
        const strokeCount = getStrokeCount(holeNumber, strokeHoles);
        const isEditingCurrentCell = isEditing && editingScore?.holeNumber === holeNumber && editingScore?.playerId === player.id;

        // Convert hole number to HoleNumber type for type safety
        const currentHole = holeNumber as unknown as HoleNumber;

        return (
          <TableCell
            key={`${player.id}-${holeNumber}`}
            align="center"
            onClick={() => {
              if (isEditable && !isEditing) {
                onScoreClick(holeNumber, getHoleScore(currentHole)?.toString() || '', player.id);
              }
            }}
            sx={{
              cursor: isEditable && !isEditing ? 'pointer' : 'default',
              '&:hover': isEditable && !isEditing ? { backgroundColor: 'action.hover' } : {},
              ...(getsStroke && { backgroundColor: 'rgba(0, 255, 0, 0.1)' }),
            }}
          >
            {isEditingCurrentCell ? (
              <TextField
                type="number"
                value={editingScore?.score || ''}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onScoreChange(e.target.value)}
                onBlur={() => {
                  if (editingScore) {
                    onScoreSave(editingScore.holeNumber, editingScore.score, editingScore.playerId || '');
                  }
                }}
                onKeyDown={(e: React.KeyboardEvent) => {
                  if (e.key === 'Enter' && editingScore) {
                    onScoreSave(editingScore.holeNumber, editingScore.score, player.id);
                  } else if (e.key === 'Escape') {
                    onEditCancel();
                  }
                }}
                autoFocus
                inputProps={{
                  min: 1,
                  max: 20,
                  step: 1,
                  style: { textAlign: 'center' },
                  onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.target.select(),
                }}
                sx={{ 
                  width: '60px',
                  '& input[type=number]': { MozAppearance: 'textfield' },
                  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                    WebkitAppearance: 'none',
                    margin: 0,
                  },
                }}
              />
            ) : (
              <div style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                alignItems: 'center',
                minHeight: '55px',
                justifyContent: 'center',
                width: '100%'
              }}>
                {/* Max score indicator - at top */}
                <div style={{ 
                  height: '14px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  minWidth: '30px'
                }}>
                  <Typography 
                    variant="caption" 
                    sx={{ 
                      color: 'text.secondary',
                      fontSize: '0.65rem',
                      lineHeight: 1,
                      fontStyle: 'italic'
                    }}
                  >
                    {getMaxScore(holeNumber)}
                  </Typography>
                </div>
                {/* Fixed-height container for stroke indicators */}
                <div style={{ 
                  height: '12px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  minWidth: '20px'
                }}>
                  {strokeCount > 0 && (
                    <Typography 
                      variant="caption" 
                      sx={{ 
                        color: 'green',
                        fontSize: '0.7rem',
                        lineHeight: 1,
                        fontFamily: 'monospace',
                        letterSpacing: '1px'
                      }}
                    >
                      {'*'.repeat(strokeCount)}
                    </Typography>
                  )}
                </div>
                {/* Fixed-height container for scores */}
                <div style={{ 
                  height: '20px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  minWidth: '30px'
                }}>
                  <Typography 
                    variant="body2" 
                    sx={{ 
                      color: score !== null ? getScoreColor(score, holeNumber) : 'inherit',
                      fontWeight: score !== null ? 'bold' : 'normal',
                      fontSize: '0.875rem', // Consistent font size
                      fontFamily: 'monospace', // Monospace for consistent character width
                      textAlign: 'center',
                      lineHeight: 1
                    }}
                  >
                    {score !== null ? (
                      strokeCount > 0 ? 
                        `${score}/${calculateNetScore(score, strokeCount)}` : 
                        score.toString().padStart(1, ' ') // Ensure consistent spacing
                    ) : '0'}
                  </Typography>
                </div>
              </div>
            )}
          </TableCell>
        );
      })}
      <TableCell align="center">
        <Typography variant="body2" fontWeight="bold">
          {(() => {
            // Calculate net total from individual hole net scores
            let netTotal = 0;
            let completedHoles = 0;
            
            for (let holeNumber = 1; holeNumber <= 9; holeNumber++) {
              const grossScore = scores[holeNumber as HoleNumber];
              if (grossScore && grossScore > 0) {
                const strokeCount = strokeHoles instanceof Set 
                  ? (strokeHoles.has(holeNumber) ? 1 : 0)
                  : strokeHoles.filter(hole => hole === holeNumber).length;
                const netScore = calculateNetScore(grossScore, strokeCount);
                netTotal += netScore;
                completedHoles++;
              }
            }
            
            // Show gross/net format if there are completed holes and net is different from gross
            if (completedHoles > 0 && netTotal !== total) {
              return `${total}/${netTotal}`;
            }
            return total;
          })()
          }
        </Typography>
      </TableCell>
    </TableRow>
  );
};

export default ScoreRow;
