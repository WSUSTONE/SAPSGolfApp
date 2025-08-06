import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Typography, Spacing } from '../../styles/theme';
import { createTextStyle } from '../../styles/styleUtils';

interface ScoreDisplayProps {
  score: number;
  par: number;
  size?: 'sm' | 'md' | 'lg';
  showRelativeToPar?: boolean;
}

export const ScoreDisplay: React.FC<ScoreDisplayProps> = ({
  score,
  par,
  size = 'md',
  showRelativeToPar = true,
}) => {
  const getScoreColor = (score: number, par: number) => {
    const diff = score - par;
    if (diff <= -2) return Colors.success; // Eagle or better
    if (diff === -1) return Colors.info;   // Birdie
    if (diff === 0) return Colors.textPrimary; // Par
    if (diff === 1) return Colors.warning; // Bogey
    return Colors.error; // Double bogey or worse
  };

  const getScoreText = (score: number, par: number) => {
    const diff = score - par;
    if (diff <= -2) return `${score} (${diff})`;
    if (diff === -1) return `${score} (-1)`;
    if (diff === 0) return `${score}`;
    if (diff >= 1) return `${score} (+${diff})`;
    return `${score}`;
  };

  const getScoreName = (score: number, par: number) => {
    const diff = score - par;
    if (diff <= -3) return 'Albatross';
    if (diff === -2) return 'Eagle';
    if (diff === -1) return 'Birdie';
    if (diff === 0) return 'Par';
    if (diff === 1) return 'Bogey';
    if (diff === 2) return 'Double';
    if (diff >= 3) return 'Triple+';
    return '';
  };

  const sizeStyles = {
    sm: styles.smallScore,
    md: styles.mediumScore,
    lg: styles.largeScore,
  };

  const scoreColor = getScoreColor(score, par);
  const scoreText = showRelativeToPar ? getScoreText(score, par) : score.toString();
  const scoreName = getScoreName(score, par);

  return (
    <View style={styles.container}>
      <Text style={[
        sizeStyles[size],
        { color: scoreColor }
      ]}>
        {scoreText}
      </Text>
      {showRelativeToPar && scoreName && size !== 'sm' && (
        <Text style={[styles.scoreName, { color: scoreColor }]}>
          {scoreName}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 40,
  },
  smallScore: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  mediumScore: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  largeScore: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  scoreName: {
    ...createTextStyle('caption', 'textSecondary'),
    marginTop: 2,
    fontWeight: Typography.fontWeight.medium,
  },
});
