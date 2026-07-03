import React, { useMemo } from 'react';
import { Box, Typography, useTheme } from '@mui/material';

export type IndexTrendPoint = {
  week_number: number;
  index_value: number;
};

type Props = {
  points: IndexTrendPoint[];
  height?: number;
};

// Lightweight dependency-free SVG line chart. Plots weekly index values with
// week number on the x-axis and handicap index on the y-axis in standard
// Cartesian orientation (higher index higher up, lower/negative index toward
// the bottom). Missing weeks (e.g. a holiday bye) are simply absent from
// `points`, so the line connects across the gap rather than dropping to zero.
const IndexTrendChart: React.FC<Props> = ({ points, height = 180 }) => {
  const theme = useTheme();

  const sorted = useMemo(
    () => [...points].sort((a, b) => a.week_number - b.week_number),
    [points]
  );

  if (sorted.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No weekly index history recorded yet.
      </Typography>
    );
  }

  // A single point can't draw a line — show the value on its own.
  const single = sorted.length === 1;

  // Geometry
  const width = 600; // viewBox width; SVG scales responsively to container
  const padL = 40;   // room for y-axis labels
  const padR = 16;
  const padT = 16;
  const padB = 28;   // room for x-axis (week) labels
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const weeks = sorted.map((p) => p.week_number);
  const values = sorted.map((p) => p.index_value);
  const minWeek = Math.min(...weeks);
  const maxWeek = Math.max(...weeks);
  let minVal = Math.min(...values);
  let maxVal = Math.max(...values);
  // Pad the value range a little so the line isn't flush against the edges;
  // guard the flat-line case where min === max.
  if (minVal === maxVal) {
    minVal -= 1;
    maxVal += 1;
  } else {
    const pad = (maxVal - minVal) * 0.15;
    minVal -= pad;
    maxVal += pad;
  }

  const xFor = (week: number) =>
    padL + (maxWeek === minWeek ? plotW / 2 : ((week - minWeek) / (maxWeek - minWeek)) * plotW);

  const yFor = (val: number) => {
    const t = (val - minVal) / (maxVal - minVal); // 0..1, 0 at minVal
    // Standard orientation: larger value → higher on screen (smaller SVG y).
    // SVG y grows downward, so invert t here (not for handicap semantics).
    return padT + (1 - t) * plotH;
  };

  const linePath = sorted
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.week_number).toFixed(1)} ${yFor(p.index_value).toFixed(1)}`)
    .join(' ');

  const lineColor = theme.palette.primary.main;
  const gridColor = theme.palette.divider;
  const labelColor = theme.palette.text.secondary;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const delta = last.index_value - first.index_value;
  // For handicap index, a decrease is an improvement.
  const improved = delta < 0;
  const deltaColor = delta === 0
    ? theme.palette.text.primary
    : improved
      ? theme.palette.success.main
      : theme.palette.error.main;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary">
          Week {first.week_number}: <strong>{first.index_value.toFixed(1)}</strong>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          → Week {last.week_number}: <strong>{last.index_value.toFixed(1)}</strong>
        </Typography>
        {!single && (
          <Typography variant="body2" sx={{ color: deltaColor, fontWeight: 600 }}>
            {delta > 0 ? '+' : ''}{delta.toFixed(1)} {improved ? '(improved)' : delta === 0 ? '(no change)' : '(increased)'}
          </Typography>
        )}
      </Box>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
        role="img"
        aria-label="Weekly handicap index trend"
      >
        {/* y-axis min/max gridlines + labels */}
        {[minVal, (minVal + maxVal) / 2, maxVal].map((v, i) => {
          const y = yFor(v);
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke={gridColor} strokeWidth={1} strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={10} fill={labelColor}>
                {v.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* x-axis week labels (first, last, and any in between capped to ~8) */}
        {sorted
          .filter((_, i) => {
            const step = Math.ceil(sorted.length / 8);
            return i % step === 0 || i === sorted.length - 1;
          })
          .map((p) => (
            <text
              key={p.week_number}
              x={xFor(p.week_number)}
              y={height - 8}
              textAnchor="middle"
              fontSize={10}
              fill={labelColor}
            >
              W{p.week_number}
            </text>
          ))}

        {/* the trend line */}
        {!single && <path d={linePath} fill="none" stroke={lineColor} strokeWidth={2} />}

        {/* data point dots */}
        {sorted.map((p) => (
          <circle
            key={p.week_number}
            cx={xFor(p.week_number)}
            cy={yFor(p.index_value)}
            r={3}
            fill={lineColor}
          />
        ))}
      </svg>
    </Box>
  );
};

export default IndexTrendChart;
