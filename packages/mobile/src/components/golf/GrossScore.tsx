import React from 'react';
import { View, Text, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { getScoreVsPar, SCORE_VS_PAR_COLORS } from '../../utils/scoreVsPar';

type ScoreVsPar = 'eagle-or-better' | 'birdie' | 'par' | 'bogey' | 'double-or-worse';

interface GrossScoreProps {
  score: number | null | undefined;
  par: number | null | undefined;
  suffix?: string;
  textStyle?: TextStyle | TextStyle[];
  /** Approximate diameter of the shape decoration in pixels. Default 24. */
  size?: number;
  /** Skip shape decoration; just color the text. */
  colorOnly?: boolean;
  emptyPlaceholder?: string;
  emptyStyle?: TextStyle;
}

export const GrossScore: React.FC<GrossScoreProps> = ({
  score,
  par,
  suffix,
  textStyle,
  size = 24,
  colorOnly = false,
  emptyPlaceholder = '–',
  emptyStyle,
}) => {
  const hasScore = score != null && Number(score) > 0;
  const vsPar = getScoreVsPar(score, par);
  const color = vsPar ? SCORE_VS_PAR_COLORS[vsPar] : undefined;

  if (!hasScore) {
    return <Text style={[styles.empty, emptyStyle]}>{emptyPlaceholder}</Text>;
  }

  const text = suffix ? `${score}${suffix}` : String(score);
  const coloredText = (
    <Text style={[{ color, fontWeight: '700' }, textStyle]}>{text}</Text>
  );

  if (colorOnly || !vsPar || vsPar === 'par') {
    return coloredText;
  }

  const isCircle = vsPar === 'birdie' || vsPar === 'eagle-or-better';
  const isDouble = vsPar === 'eagle-or-better' || vsPar === 'double-or-worse';

  const inner: ViewStyle = {
    width: size,
    height: size,
    borderWidth: 1.5,
    borderColor: color,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: isCircle ? size / 2 : 0,
  };

  if (!isDouble) {
    return <View style={inner}>{coloredText}</View>;
  }

  const outerSize = size + 6;
  const outer: ViewStyle = {
    width: outerSize,
    height: outerSize,
    borderWidth: 1.5,
    borderColor: color,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: isCircle ? outerSize / 2 : 0,
  };

  return (
    <View style={outer}>
      <View style={inner}>{coloredText}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  empty: {
    color: '#999',
  },
});

export default GrossScore;
