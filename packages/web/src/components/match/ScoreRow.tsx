import React, { useState, useEffect } from 'react';
import { TableRow, TableCell, TextField, Typography, Tooltip, Box } from '@mui/material';
import { HoleNumber, PlayerScores } from '@saps-golf/core/types/scoreTypes';
import { formatHandicapForDisplay } from '@saps-golf/core/utils/handicapUtils';
import { calculateNetScore } from '@saps-golf/core/utils/scoreCalculations';
import { getScoreColor as getScoreVsParColor } from '@saps-golf/core/utils/scoreVsPar';
import GrossScore from '../GrossScore';
import TeeBadge from './TeeBadge';

interface ScoreRowProps {
  player: {
    id: string;
    name: string;
    handicap?: number;
    teeName?: string | null;
  };
  fullHandicap?: number;
  ninePlayed?: 'front' | 'back';
  scores: PlayerScores;
  isEditable: boolean;
  /** Tab order base. Player row = 1 (inputs 1–9), opponent row = 10 (inputs 10–18). */
  tabIndexBase?: number;
  strokeHoles: number[] | Set<number>;
  holes: Array<{ hole_number: number; par: number; stroke_index: number }>;
  total: number | string;
  onScoreSave: (holeNumber: number, score: string, playerId: string) => void;
  // Legacy single-cell props — kept for interface compatibility, not used in edit mode
  isEditing?: boolean;
  editingScore?: { holeNumber: HoleNumber; score: string; playerId?: string } | null;
  onScoreClick?: (holeNumber: number, score: string, playerId: string) => void;
  onScoreChange?: (value: string) => void;
  onEditCancel?: () => void;
  sx?: object;
}

export const ScoreRow: React.FC<ScoreRowProps> = ({
  player,
  fullHandicap,
  ninePlayed = 'front',
  scores,
  isEditable,
  tabIndexBase = 1,
  strokeHoles,
  holes,
  total,
  onScoreSave,
  sx,
}) => {
  // Local draft values for all 9 inputs — avoids requiring a round-trip to save before
  // the user can type in the next cell.
  const [localScores, setLocalScores] = useState<Record<number, string>>(() =>
    Object.fromEntries(Array.from({ length: 9 }, (_, i) => {
      const h = i + 1;
      const v = scores[h as HoleNumber];
      return [h, v != null && v > 0 ? String(v) : ''];
    }))
  );

  // Fill in cells that are still empty when the prop loads (e.g. existing scores on page load).
  // Never overwrites a cell the user has already typed into.
  useEffect(() => {
    setLocalScores(prev => {
      let changed = false;
      const next = { ...prev };
      for (let h = 1; h <= 9; h++) {
        const v = scores[h as HoleNumber];
        const incoming = v != null && v > 0 ? String(v) : '';
        if (prev[h] === '' && incoming !== '') {
          next[h] = incoming;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [scores]);

  const isStrokeHole = (holeNumber: number): boolean => {
    if (Array.isArray(strokeHoles)) return strokeHoles.includes(holeNumber);
    return (strokeHoles as Set<number>).has(holeNumber);
  };

  const getStrokeCount = (holeNumber: number): number => {
    if (strokeHoles instanceof Set) return strokeHoles.has(holeNumber) ? 1 : 0;
    return (strokeHoles as number[]).filter(h => h === holeNumber).length;
  };

  const getMaxScore = (holeNumber: number): number => {
    const hole = holes.find(h => h.hole_number === holeNumber);
    if (!hole) return 99;
    const playerHcp = fullHandicap ?? player.handicap ?? 0;
    const isOddStrokeIndex = hole.stroke_index % 2 === 1;
    const useThisHole =
      (ninePlayed === 'front' && isOddStrokeIndex) ||
      (ninePlayed === 'back' && !isOddStrokeIndex);
    if (!useThisHole) return hole.par + 2;
    const effectiveStrokeIndex = Math.ceil(hole.stroke_index / 2);
    let handicapStrokes = 0;
    if (playerHcp >= effectiveStrokeIndex) {
      handicapStrokes = 1;
      if (playerHcp >= 9 + effectiveStrokeIndex) handicapStrokes = 2;
    }
    return hole.par + 2 + handicapStrokes;
  };

  const getScoreColor = (score: number | null, holeNumber: number): string => {
    if (score === null) return 'inherit';
    const hole = holes.find(h => h.hole_number === holeNumber);
    if (!hole) return 'inherit';
    if (score > getMaxScore(holeNumber)) return 'orange';
    return getScoreVsParColor(score, hole.par) ?? 'inherit';
  };

  const focusNext = (currentHolePosition: number) => {
    // holePosition is 0-based (0–8). Current tabIndex = tabIndexBase + holePosition.
    const nextIdx = tabIndexBase + currentHolePosition + 1;
    const next = document.querySelector<HTMLInputElement>(`[data-score-idx="${nextIdx}"]`);
    next?.focus();
  };

  const totalNode = (() => {
    const grossTotal = typeof total === 'number' ? total : parseInt(total as string, 10);
    if (!grossTotal || grossTotal <= 0) return total;
    const hcp = Number(fullHandicap ?? 0);
    return hcp > 0 ? `${grossTotal}/${grossTotal - hcp}` : total;
  })();

  return (
    <TableRow sx={sx}>
      {/* Player name + tee + handicap */}
      <TableCell>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
          {player.teeName && <TeeBadge teeName={player.teeName} size="small" />}
          <Typography variant="body2" component="span" noWrap>
            {player.name}
          </Typography>
          {player.handicap != null && (
            <Typography component="span" variant="caption" sx={{ color: 'text.secondary', fontWeight: 'bold' }}>
              (HCP: {formatHandicapForDisplay(player.handicap)})
            </Typography>
          )}
        </Box>
      </TableCell>

      {Array.from({ length: 9 }, (_, i) => {
        const holeNumber = i + 1;
        const getsStroke = isStrokeHole(holeNumber);
        const strokeCount = getStrokeCount(holeNumber);
        const score = scores[holeNumber as HoleNumber] ?? null;
        const tabIdx = tabIndexBase + i;

        return (
          <TableCell
            key={`${player.id}-${holeNumber}`}
            align="center"
            sx={{
              p: isEditable ? '4px 2px' : undefined,
              ...(getsStroke && { backgroundColor: 'rgba(0, 255, 0, 0.1)' }),
            }}
          >
            {isEditable ? (
              <Tooltip title={`Max: ${getMaxScore(holeNumber)}`} placement="top" arrow>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                  {strokeCount > 0 && (
                    <Typography variant="caption" sx={{ color: 'success.main', fontSize: '0.65rem', lineHeight: 1, letterSpacing: '1px' }}>
                      {'●'.repeat(strokeCount)}
                    </Typography>
                  )}
                  <TextField
                    type="number"
                    size="small"
                    value={localScores[holeNumber] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setLocalScores(prev => ({ ...prev, [holeNumber]: v }));
                    }}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => {
                      onScoreSave(holeNumber, localScores[holeNumber] ?? '', player.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        (e.target as HTMLInputElement).blur();
                        focusNext(i);
                      }
                    }}
                    inputProps={{
                      min: 1,
                      max: 20,
                      step: 1,
                      tabIndex: tabIdx,
                      'data-score-idx': tabIdx,
                      style: { textAlign: 'center', padding: '4px 2px' },
                    }}
                    sx={{
                      width: 48,
                      '& input[type=number]': { MozAppearance: 'textfield' },
                      '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                      '& .MuiOutlinedInput-root': {
                        borderRadius: 1,
                        ...(score !== null && score > 0 && {
                          '& fieldset': { borderColor: getScoreColor(Number(localScores[holeNumber]) || null, holeNumber) },
                        }),
                      },
                    }}
                  />
                  {strokeCount > 0 && Number(localScores[holeNumber]) > 0 && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem', lineHeight: 1 }}>
                      net {calculateNetScore(Number(localScores[holeNumber]), strokeCount)}
                    </Typography>
                  )}
                </div>
              </Tooltip>
            ) : (
              <Tooltip title={`Max: ${getMaxScore(holeNumber)}`} placement="top" arrow>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '36px', gap: 2 }}>
                  {strokeCount > 0 && (
                    <Typography variant="caption" sx={{ color: 'success.main', fontSize: '0.65rem', lineHeight: 1, letterSpacing: '1px' }}>
                      {'●'.repeat(strokeCount)}
                    </Typography>
                  )}
                  {score !== null && score > getMaxScore(holeNumber) ? (
                    <Typography variant="body2" sx={{ color: 'orange', fontWeight: 700, fontSize: '0.875rem', lineHeight: 1.2 }}>
                      {strokeCount > 0 ? `${score}/${calculateNetScore(score, strokeCount)}` : score}
                    </Typography>
                  ) : (
                    <GrossScore
                      score={score}
                      par={holes.find(h => h.hole_number === holeNumber)?.par}
                      suffix={score !== null && strokeCount > 0 ? `/${calculateNetScore(score, strokeCount)}` : undefined}
                    />
                  )}
                </div>
              </Tooltip>
            )}
          </TableCell>
        );
      })}

      {/* Total */}
      <TableCell align="center">
        <Typography variant="body2" fontWeight="bold">{totalNode}</Typography>
      </TableCell>
    </TableRow>
  );
};

export default ScoreRow;
