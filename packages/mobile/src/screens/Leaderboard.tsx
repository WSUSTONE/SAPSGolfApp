import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Colors, Typography, Spacing } from '../styles/theme';
import { createTextStyle, spacing } from '../styles/styleUtils';

interface Player {
  id: string;
  name: string;
  handicap: number;
  totalGross: number;
  totalNet: number;
  totalPoints: number;
  position: number;
  team?: string;
}

interface LeaderboardProps {
  onNavigate: (screen: string) => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ onNavigate }) => {
  const [sortBy, setSortBy] = useState<'gross' | 'net' | 'points'>('net');

  // Sample leaderboard data
  const players: Player[] = [
    { id: '1', name: 'John Smith', handicap: 12, totalGross: 78, totalNet: 66, totalPoints: 32, position: 1, team: 'Team Alpha' },
    { id: '2', name: 'Mike Johnson', handicap: 8, totalGross: 74, totalNet: 66, totalPoints: 30, position: 2, team: 'Team Beta' },
    { id: '3', name: 'Sarah Wilson', handicap: 15, totalGross: 85, totalNet: 70, totalPoints: 28, position: 3, team: 'Team Alpha' },
    { id: '4', name: 'Tom Brown', handicap: 6, totalGross: 76, totalNet: 70, totalPoints: 26, position: 4, team: 'Team Beta' },
    { id: '5', name: 'Alex Turner', handicap: 18, totalGross: 92, totalNet: 74, totalPoints: 24, position: 5, team: 'Team Gamma' },
    { id: '6', name: 'Chris Davis', handicap: 10, totalGross: 82, totalNet: 72, totalPoints: 22, position: 6, team: 'Team Gamma' },
  ];

  const sortedPlayers = [...players].sort((a, b) => {
    switch (sortBy) {
      case 'gross': return a.totalGross - b.totalGross;
      case 'net': return a.totalNet - b.totalNet;
      case 'points': return b.totalPoints - a.totalPoints;
      default: return a.position - b.position;
    }
  });

  const getPositionColor = (position: number) => {
    switch (position) {
      case 1: return Colors.success;
      case 2: return Colors.info;
      case 3: return Colors.warning;
      default: return Colors.textSecondary;
    }
  };

  const getPositionIcon = (position: number) => {
    switch (position) {
      case 1: return '🥇';
      case 2: return '🥈';
      case 3: return '🥉';
      default: return `${position}`;
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('dashboard')} style={styles.backButton}>
          <Text style={styles.backText}>← Dashboard</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.subtitle}>Current tournament standings</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Sort Options */}
        <Card variant="flat" style={styles.section}>
          <Text style={styles.sectionTitle}>Sort by:</Text>
          <View style={styles.sortButtons}>
            <Button
              title="Net Score"
              variant={sortBy === 'net' ? 'primary' : 'outline'}
              size="sm"
              onPress={() => setSortBy('net')}
              style={styles.sortButton}
            />
            <Button
              title="Gross Score"
              variant={sortBy === 'gross' ? 'primary' : 'outline'}
              size="sm"
              onPress={() => setSortBy('gross')}
              style={styles.sortButton}
            />
            <Button
              title="Points"
              variant={sortBy === 'points' ? 'primary' : 'outline'}
              size="sm"
              onPress={() => setSortBy('points')}
              style={styles.sortButton}
            />
          </View>
        </Card>

        {/* Leaderboard */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>Rankings</Text>
          
          {sortedPlayers.map((player, index) => (
            <View key={player.id} style={[
              styles.playerRow,
              index === 0 && styles.firstPlace,
              index === 1 && styles.secondPlace,
              index === 2 && styles.thirdPlace
            ]}>
              <View style={styles.positionContainer}>
                <Text style={[
                  styles.positionText,
                  { color: getPositionColor(index + 1) }
                ]}>
                  {getPositionIcon(index + 1)}
                </Text>
              </View>
              
              <View style={styles.playerInfo}>
                <Text style={styles.playerName}>{player.name}</Text>
                <Text style={styles.playerTeam}>{player.team}</Text>
                <Text style={styles.playerHandicap}>HCP: {player.handicap}</Text>
              </View>
              
              <View style={styles.scoresContainer}>
                <View style={styles.scoreItem}>
                  <Text style={styles.scoreLabel}>Gross</Text>
                  <Text style={styles.scoreValue}>{player.totalGross}</Text>
                </View>
                <View style={styles.scoreItem}>
                  <Text style={styles.scoreLabel}>Net</Text>
                  <Text style={[styles.scoreValue, styles.netScore]}>{player.totalNet}</Text>
                </View>
                <View style={styles.scoreItem}>
                  <Text style={styles.scoreLabel}>Points</Text>
                  <Text style={styles.scoreValue}>{player.totalPoints}</Text>
                </View>
              </View>
            </View>
          ))}
        </Card>

        {/* Team Standings */}
        <Card variant="default" style={styles.section}>
          <Text style={styles.sectionTitle}>Team Standings</Text>
          
          <View style={styles.teamRow}>
            <Text style={styles.teamPosition}>1st</Text>
            <Text style={styles.teamName}>Team Alpha</Text>
            <Text style={styles.teamScore}>158 points</Text>
          </View>
          
          <View style={styles.teamRow}>
            <Text style={styles.teamPosition}>2nd</Text>
            <Text style={styles.teamName}>Team Beta</Text>
            <Text style={styles.teamScore}>156 points</Text>
          </View>
          
          <View style={styles.teamRow}>
            <Text style={styles.teamPosition}>3rd</Text>
            <Text style={styles.teamName}>Team Gamma</Text>
            <Text style={styles.teamScore}>146 points</Text>
          </View>
        </Card>

        {/* Tournament Info */}
        <Card variant="flat" style={styles.section}>
          <Text style={styles.sectionTitle}>Tournament Info</Text>
          <Text style={styles.infoText}>📅 Started: Today, 9:00 AM</Text>
          <Text style={styles.infoText}>⛳ Course: Pine Valley Golf Club</Text>
          <Text style={styles.infoText}>🏌️ Format: Stroke Play</Text>
          <Text style={styles.infoText}>👥 Players: {players.length}</Text>
        </Card>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    backgroundColor: Colors.primary,
    padding: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  backButton: {
    marginBottom: Spacing.sm,
  },
  backText: {
    ...createTextStyle('body', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.medium,
  },
  title: {
    ...createTextStyle('h1', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  subtitle: {
    ...createTextStyle('body', 'textOnPrimary'),
    marginTop: Spacing.xs,
    opacity: 0.9,
  },
  content: {
    flex: 1,
    padding: Spacing.md,
  },
  section: {
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    marginBottom: Spacing.md,
  },
  sortButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sortButton: {
    flex: 1,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  firstPlace: {
    borderColor: Colors.success,
    borderWidth: 2,
    backgroundColor: '#f0f9f0',
  },
  secondPlace: {
    borderColor: Colors.info,
    borderWidth: 2,
    backgroundColor: '#f0f8ff',
  },
  thirdPlace: {
    borderColor: Colors.warning,
    borderWidth: 2,
    backgroundColor: '#fff8f0',
  },
  positionContainer: {
    width: 50,
    alignItems: 'center',
  },
  positionText: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  playerInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  playerName: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  playerTeam: {
    ...createTextStyle('body', 'textSecondary'),
    marginTop: 2,
  },
  playerHandicap: {
    ...createTextStyle('caption', 'textSecondary'),
    marginTop: 2,
  },
  scoresContainer: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  scoreItem: {
    alignItems: 'center',
    minWidth: 40,
  },
  scoreLabel: {
    ...createTextStyle('caption', 'textSecondary'),
    marginBottom: 2,
  },
  scoreValue: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  netScore: {
    color: Colors.primary,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  teamPosition: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    width: 50,
  },
  teamName: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.semibold,
    flex: 1,
  },
  teamScore: {
    ...createTextStyle('h3', 'primary'),
    fontWeight: Typography.fontWeight.bold,
  },
  infoText: {
    ...createTextStyle('body', 'textPrimary'),
    marginBottom: Spacing.xs,
  },
});
