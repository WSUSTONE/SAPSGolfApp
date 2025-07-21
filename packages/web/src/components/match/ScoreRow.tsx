import React from 'react';
import { TableRow, TableCell, TextField, Typography, Tooltip } from '@mui/material';
import { HoleNumber, PlayerScores } from '@saps-golf/shared/types/scoreTypes';
import { formatHandicapForDisplay } from '@saps-golf/shared/utils/handicapUtils';

interface ScoreRowProps {
  player: {
    id: string;
    name: string;
    handicap?: number;
  };
  scores: PlayerScores;
  isEditable: boolean;
  isEditing: boolean;
  editingScore: {
    holeNumber: number;
    score: string;
    playerId?: string;
  } | null;
  strokeHoles: number[] | Set<number>;
  total: number | string;
  onScoreClick: (holeNumber: number, score: string, playerId: string) => void;
  onScoreChange: (value: string) => void;
  onScoreSave: (holeNumber: number, score: string, playerId: string) => void;
  onEditCancel: () => void;
}

export const ScoreRow: React.FC<ScoreRowProps> = ({
  player,
  scores,
  isEditable,
  isEditing,
  editingScore,
  strokeHoles,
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
    return strokeHoles instanceof Set 
      ? strokeHoles.has(holeNumber as number) 
      : strokeHoles.includes(holeNumber as number);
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
        <Tooltip title={`${player.name} ${player.handicap != null ? `(HCP: ${formatHandicapForDisplay(player.handicap)})` : ''}`}>
          <Typography variant="body2" noWrap>
            {player.name}
          </Typography>
        </Tooltip>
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
                sx={{ width: '60px' }}
              />
            ) : score !== null ? (
              score
            ) : (
              '0'
            )}
            {strokeCount > 0 ? '*'.repeat(strokeCount) : ''}
          </TableCell>
        );
      })}
      <TableCell align="center">
        <Typography variant="body2" fontWeight="bold">
          {total}
        </Typography>
      </TableCell>
    </TableRow>
  );
};

export default ScoreRow;
