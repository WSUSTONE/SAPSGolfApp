import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card } from '../ui/Card';
import { Colors, Typography, Spacing } from '../../styles/theme';
import { createTextStyle, spacing } from '../../styles/styleUtils';

interface PlayerCardProps {
  name: string;
  handicap?: number;
  teamName?: string;
  totalGross?: number;
  totalNet?: number;
  totalPoints?: number;
  isCurrentPlayer?: boolean;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  name,
  handicap,
  teamName,
  totalGross,
  totalNet,
  totalPoints,
  isCurrentPlayer = false,
}) => {
  return (
    <Card 
      variant={isCurrentPlayer ? "elevated" : "default"} 
      style={{
        ...styles.container,
        ...(isCurrentPlayer && styles.currentPlayerCard)
      }}
    >
      <View style={styles.header}>
        <Text style={styles.playerName}>{name}</Text>
        {teamName && (
          <Text style={styles.teamName}>{teamName}</Text>
        )}
      </View>
      
      <View style={styles.stats}>
        {handicap !== undefined && (
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Handicap</Text>
            <Text style={styles.statValue}>{handicap}</Text>
          </View>
        )}
        
        {totalGross !== undefined && (
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Gross</Text>
            <Text style={styles.statValue}>{totalGross}</Text>
          </View>
        )}
        
        {totalNet !== undefined && (
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Net</Text>
            <Text style={styles.statValue}>{totalNet}</Text>
          </View>
        )}
        
        {totalPoints !== undefined && (
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Points</Text>
            <Text style={styles.statValue}>{totalPoints}</Text>
          </View>
        )}
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.sm,
  },
  currentPlayerCard: {
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  header: {
    marginBottom: Spacing.sm,
  },
  playerName: {
    ...createTextStyle('h2', 'textPrimary'),
    marginBottom: Spacing.xs,
  },
  teamName: {
    ...createTextStyle('h3', 'textSecondary'),
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
  },
  statItem: {
    alignItems: 'center',
    minWidth: 60,
    marginBottom: Spacing.xs,
  },
  statLabel: {
    ...createTextStyle('body', 'textSecondary'),
    marginBottom: 4,
  },
  statValue: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
});
