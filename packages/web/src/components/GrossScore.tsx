import React from 'react';
import { Box, Typography } from '@mui/material';
import { getScoreVsPar, SCORE_VS_PAR_COLORS, ScoreVsPar } from '@saps-golf/core/utils/scoreVsPar';

type Variant = 'inherit' | 'body1' | 'body2' | 'caption' | 'h6' | 'subtitle1' | 'subtitle2';

interface GrossScoreProps {
  score: number | null | undefined;
  par: number | null | undefined;
  /** Optional suffix appended to the score inside the shape (e.g. "/4" for net). */
  suffix?: string;
  variant?: Variant;
  fontWeight?: number | string;
  /** Override the placeholder shown when score is null/0. */
  emptyPlaceholder?: React.ReactNode;
  /** Disable shape decoration; just color the number. */
  colorOnly?: boolean;
  sx?: object;
}

const shapeStyles = (vsPar: ScoreVsPar, color: string): object => {
  const base = {
    minWidth: '1.7em',
    minHeight: '1.7em',
    padding: '0 0.25em',
    boxSizing: 'border-box' as const,
  };
  switch (vsPar) {
    case 'birdie':
      return {
        ...base,
        border: `1.5px solid ${color}`,
        borderRadius: '999px',
      };
    case 'eagle-or-better':
      return {
        ...base,
        border: `1.5px solid ${color}`,
        borderRadius: '999px',
        outline: `1.5px solid ${color}`,
        outlineOffset: '1.5px',
      };
    case 'bogey':
      return {
        ...base,
        border: `1.5px solid ${color}`,
      };
    case 'double-or-worse':
      return {
        ...base,
        border: `1.5px solid ${color}`,
        outline: `1.5px solid ${color}`,
        outlineOffset: '1.5px',
      };
    case 'par':
    default:
      return {};
  }
};

export const GrossScore: React.FC<GrossScoreProps> = ({
  score,
  par,
  suffix,
  variant = 'body2',
  fontWeight = 700,
  emptyPlaceholder = '–',
  colorOnly = false,
  sx,
}) => {
  const hasScore = score != null && Number(score) > 0;
  const vsPar = getScoreVsPar(score, par);
  const color = vsPar ? SCORE_VS_PAR_COLORS[vsPar] : undefined;

  if (!hasScore) {
    return (
      <Typography variant={variant} component="span" sx={{ color: 'text.disabled', ...sx }}>
        {emptyPlaceholder}
      </Typography>
    );
  }

  const text = suffix ? `${score}${suffix}` : String(score);

  if (colorOnly || !vsPar || vsPar === 'par') {
    return (
      <Typography
        variant={variant}
        component="span"
        sx={{ color: color ?? 'text.primary', fontWeight, ...sx }}
      >
        {text}
      </Typography>
    );
  }

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        lineHeight: 1,
        ...shapeStyles(vsPar, color!),
        ...sx,
      }}
    >
      <Typography
        variant={variant}
        component="span"
        sx={{ color, fontWeight, lineHeight: 1 }}
      >
        {text}
      </Typography>
    </Box>
  );
};

export default GrossScore;
