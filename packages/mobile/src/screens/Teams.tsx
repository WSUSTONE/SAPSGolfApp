import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Colors, Typography, Spacing } from '../styles/theme';
import { createTextStyle, spacing } from '../styles/styleUtils';

interface TeamMember {
  id: string;
  name: string;
  handicap: number;
  role: 'captain' | 'member';
  totalPoints: number;
  matchesPlayed: number;
}

interface Team {
  id: string;
  name: string;
  color: string;
  totalPoints: number;
  members: TeamMember[];
  wins: number;
  losses: number;
  ties: number;
}

interface TeamsProps {
  onNavigate: (screen: string) => void;
}

export const Teams: React.FC<TeamsProps> = ({ onNavigate }) => {
  // Sample team data
  const teams: Team[] = [
    {
      id: '1',
      name: 'Team Alpha',
      color: Colors.success,
      totalPoints: 158,
      wins: 8,
      losses: 2,
      ties: 1,
      members: [
        { id: '1', name: 'John Smith', handicap: 12, role: 'captain', totalPoints: 85, matchesPlayed: 11 },
        { id: '2', name: 'Sarah Wilson', handicap: 15, role: 'member', totalPoints: 73, matchesPlayed: 10 },
      ]
    },
    {
      id: '2',
      name: 'Team Beta',
      color: Colors.info,
      totalPoints: 156,
      wins: 7,
      losses: 3,
      ties: 1,
      members: [
        { id: '3', name: 'Mike Johnson', handicap: 8, role: 'captain', totalPoints: 88, matchesPlayed: 11 },
        { id: '4', name: 'Tom Brown', handicap: 6, role: 'member', totalPoints: 68, matchesPlayed: 9 },
      ]
    },
    {
      id: '3',
      name: 'Team Gamma',
      color: Colors.warning,
      totalPoints: 146,
      wins: 6,
      losses: 4,
      ties: 1,
      members: [
        { id: '5', name: 'Alex Turner', handicap: 18, role: 'captain', totalPoints: 76, matchesPlayed: 11 },
        { id: '6', name: 'Chris Davis', handicap: 10, role: 'member', totalPoints: 70, matchesPlayed: 10 },
      ]
    }
  ];

  const getWinPercentage = (team: Team) => {
    const totalMatches = team.wins + team.losses + team.ties;
    return totalMatches > 0 ? Math.round((team.wins / totalMatches) * 100) : 0;
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('dashboard')} style={styles.backButton}>
          <Text style={styles.backText}>← Dashboard</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Teams</Text>
        <Text style={styles.subtitle}>Team standings and member details</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Team Overview */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>Team Rankings</Text>
          
          {teams.map((team, index) => (
            <View key={team.id} style={[styles.teamOverview, { borderLeftColor: team.color }]}>
              <View style={styles.teamHeader}>
                <Text style={[styles.teamRank, { color: team.color }]}>#{index + 1}</Text>
                <Text style={styles.teamName}>{team.name}</Text>
                <Text style={styles.teamPoints}>{team.totalPoints} pts</Text>
              </View>
              
              <View style={styles.teamStats}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{team.wins}</Text>
                  <Text style={styles.statLabel}>Wins</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{team.losses}</Text>
                  <Text style={styles.statLabel}>Losses</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{team.ties}</Text>
                  <Text style={styles.statLabel}>Ties</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: team.color }]}>{getWinPercentage(team)}%</Text>
                  <Text style={styles.statLabel}>Win Rate</Text>
                </View>
              </View>
            </View>
          ))}
        </Card>

        {/* Detailed Team Info */}
        {teams.map(team => (
          <Card key={team.id} variant="default" style={styles.section}>
            <View style={[styles.teamDetailHeader, { backgroundColor: team.color }]}>
              <Text style={styles.teamDetailName}>{team.name}</Text>
              <Text style={styles.teamDetailPoints}>{team.totalPoints} Total Points</Text>
            </View>
            
            <View style={styles.teamMembers}>
              <Text style={styles.membersTitle}>Team Members</Text>
              
              {team.members.map(member => (
                <View key={member.id} style={styles.memberRow}>
                  <View style={styles.memberInfo}>
                    <View style={styles.memberHeader}>
                      <Text style={styles.memberName}>{member.name}</Text>
                      {member.role === 'captain' && (
                        <View style={styles.captainBadge}>
                          <Text style={styles.captainText}>Captain</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.memberHandicap}>Handicap: {member.handicap}</Text>
                  </View>
                  
                  <View style={styles.memberStats}>
                    <View style={styles.memberStatItem}>
                      <Text style={styles.memberStatValue}>{member.totalPoints}</Text>
                      <Text style={styles.memberStatLabel}>Points</Text>
                    </View>
                    <View style={styles.memberStatItem}>
                      <Text style={styles.memberStatValue}>{member.matchesPlayed}</Text>
                      <Text style={styles.memberStatLabel}>Matches</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </Card>
        ))}

        {/* Quick Actions */}
        <Card variant="flat" style={styles.section}>
          <Text style={styles.sectionTitle}>Team Management</Text>
          <View style={styles.actionButtons}>
            <Button
              title="📊 View Leaderboard"
              onPress={() => onNavigate('leaderboard')}
              style={styles.actionButton}
            />
            <Button
              title="🏌️ Start New Match"
              variant="secondary"
              onPress={() => onNavigate('scorecard')}
              style={styles.actionButton}
            />
          </View>
        </Card>

        {/* Season Stats */}
        <Card variant="flat" style={styles.section}>
          <Text style={styles.sectionTitle}>Season Statistics</Text>
          <View style={styles.seasonStats}>
            <View style={styles.seasonStatItem}>
              <Text style={styles.seasonStatValue}>33</Text>
              <Text style={styles.seasonStatLabel}>Total Matches</Text>
            </View>
            <View style={styles.seasonStatItem}>
              <Text style={styles.seasonStatValue}>18</Text>
              <Text style={styles.seasonStatLabel}>Active Players</Text>
            </View>
            <View style={styles.seasonStatItem}>
              <Text style={styles.seasonStatValue}>3</Text>
              <Text style={styles.seasonStatLabel}>Teams</Text>
            </View>
            <View style={styles.seasonStatItem}>
              <Text style={styles.seasonStatValue}>5</Text>
              <Text style={styles.seasonStatLabel}>Courses</Text>
            </View>
          </View>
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
  teamOverview: {
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  teamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  teamRank: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    width: 40,
  },
  teamName: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    flex: 1,
  },
  teamPoints: {
    ...createTextStyle('h3', 'primary'),
    fontWeight: Typography.fontWeight.bold,
  },
  teamStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  statLabel: {
    ...createTextStyle('caption', 'textSecondary'),
    marginTop: 2,
  },
  teamDetailHeader: {
    padding: Spacing.md,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    alignItems: 'center',
  },
  teamDetailName: {
    ...createTextStyle('h2', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  teamDetailPoints: {
    ...createTextStyle('body', 'textOnPrimary'),
    marginTop: Spacing.xs,
    opacity: 0.9,
  },
  teamMembers: {
    padding: Spacing.md,
  },
  membersTitle: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    marginBottom: Spacing.md,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  memberInfo: {
    flex: 1,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  memberName: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  captainBadge: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: Spacing.sm,
  },
  captainText: {
    ...createTextStyle('caption', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
    fontSize: 10,
  },
  memberHandicap: {
    ...createTextStyle('caption', 'textSecondary'),
  },
  memberStats: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  memberStatItem: {
    alignItems: 'center',
    minWidth: 50,
  },
  memberStatValue: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  memberStatLabel: {
    ...createTextStyle('caption', 'textSecondary'),
    marginTop: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
  seasonStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
  },
  seasonStatItem: {
    alignItems: 'center',
    marginBottom: Spacing.md,
    minWidth: '45%',
  },
  seasonStatValue: {
    ...createTextStyle('h1', 'primary'),
    fontWeight: Typography.fontWeight.bold,
  },
  seasonStatLabel: {
    ...createTextStyle('body', 'textSecondary'),
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
});
