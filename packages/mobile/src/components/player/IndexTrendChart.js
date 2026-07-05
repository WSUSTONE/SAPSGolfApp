import React, { useState } from 'react';
import { View, Text } from 'react-native';

// react-native-svg is a native module. Guard the require so a build that
// doesn't yet include it (e.g. before the EAS rebuild that adds it) renders a
// graceful fallback instead of crashing the whole screen that mounts this.
let Svg, Line, Path, Circle, SvgText;
try {
  const RNSvg = require('react-native-svg');
  Svg = RNSvg.default;
  Line = RNSvg.Line;
  Path = RNSvg.Path;
  Circle = RNSvg.Circle;
  SvgText = RNSvg.Text;
} catch (e) {
  Svg = null;
}

// Weekly handicap index trend, standard Cartesian orientation (higher index
// plotted higher; low/negative index toward the bottom). Auto-zooms to each
// player's min/max range. Missing weeks are simply absent from `points`, so
// the line connects across the gap rather than dropping to zero.
//
// Mirrors the web IndexTrendChart. Requires react-native-svg (native module) —
// only renders after an EAS build that includes it.
const IndexTrendChart = ({ points = [], colors, height = 180 }) => {
  const [width, setWidth] = useState(0);

  const sorted = [...points].sort((a, b) => a.week_number - b.week_number);

  if (sorted.length === 0) {
    return (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>
        No weekly index history recorded yet.
      </Text>
    );
  }

  // Native SVG module not present in this build yet — show the numeric summary
  // instead of crashing. Renders properly after the EAS build that includes it.
  if (!Svg) {
    const f = sorted[0];
    const l = sorted[sorted.length - 1];
    return (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>
        Wk {f.week_number}: {f.index_value.toFixed(1)} → Wk {l.week_number}: {l.index_value.toFixed(1)}
        {'  '}(update the app to see the graph)
      </Text>
    );
  }

  const single = sorted.length === 1;
  const lineColor = colors.primary;
  const gridColor = colors.border;
  const labelColor = colors.textSecondary;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const delta = last.index_value - first.index_value;
  const improved = delta < 0; // lower handicap index is better
  const deltaColor = delta === 0 ? colors.textPrimary : improved ? (colors.success || '#2e7d32') : (colors.error || '#c62828');

  // Geometry (only computed once width is known from onLayout)
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = Math.max(0, width - padL - padR);
  const plotH = height - padT - padB;

  const weeks = sorted.map((p) => p.week_number);
  const values = sorted.map((p) => p.index_value);
  const minWeek = Math.min(...weeks);
  const maxWeek = Math.max(...weeks);
  let minVal = Math.min(...values);
  let maxVal = Math.max(...values);
  if (minVal === maxVal) {
    minVal -= 1;
    maxVal += 1;
  } else {
    const pad = (maxVal - minVal) * 0.15;
    minVal -= pad;
    maxVal += pad;
  }

  const xFor = (week) =>
    padL + (maxWeek === minWeek ? plotW / 2 : ((week - minWeek) / (maxWeek - minWeek)) * plotW);
  const yFor = (val) => {
    const t = (val - minVal) / (maxVal - minVal);
    return padT + (1 - t) * plotH; // higher value → smaller y (higher on screen)
  };

  const linePath = sorted
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.week_number).toFixed(1)} ${yFor(p.index_value).toFixed(1)}`)
    .join(' ');

  const yTicks = [minVal, (minVal + maxVal) / 2, maxVal];
  const xStep = Math.ceil(sorted.length / 6);
  const xLabelPoints = sorted.filter((_, i) => i % xStep === 0 || i === sorted.length - 1);

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginBottom: 4 }}>
        <Text style={{ fontSize: 12, color: colors.textSecondary, marginRight: 8 }}>
          Wk {first.week_number}: <Text style={{ fontWeight: '700' }}>{first.index_value.toFixed(1)}</Text>
          {'  →  '}Wk {last.week_number}: <Text style={{ fontWeight: '700' }}>{last.index_value.toFixed(1)}</Text>
        </Text>
        {!single && (
          <Text style={{ fontSize: 12, fontWeight: '700', color: deltaColor }}>
            {delta > 0 ? '+' : ''}{delta.toFixed(1)} {improved ? '(improved)' : delta === 0 ? '(no change)' : '(increased)'}
          </Text>
        )}
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
        {width > 0 && (
          <Svg width={width} height={height}>
            {yTicks.map((v, i) => {
              const y = yFor(v);
              return (
                <React.Fragment key={`y-${i}`}>
                  <Line x1={padL} y1={y} x2={width - padR} y2={y} stroke={gridColor} strokeWidth={1} strokeDasharray="3,3" />
                  <SvgText x={padL - 5} y={y + 3} fontSize={9} fill={labelColor} textAnchor="end">
                    {v.toFixed(1)}
                  </SvgText>
                </React.Fragment>
              );
            })}

            {xLabelPoints.map((p) => (
              <SvgText key={`x-${p.week_number}`} x={xFor(p.week_number)} y={height - 6} fontSize={9} fill={labelColor} textAnchor="middle">
                W{p.week_number}
              </SvgText>
            ))}

            {!single && <Path d={linePath} fill="none" stroke={lineColor} strokeWidth={2} />}

            {sorted.map((p) => (
              <Circle key={`c-${p.week_number}`} cx={xFor(p.week_number)} cy={yFor(p.index_value)} r={3} fill={lineColor} />
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
};

export default IndexTrendChart;
