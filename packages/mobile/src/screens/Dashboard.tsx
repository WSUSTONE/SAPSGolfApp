import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Colors, Typography, Spacing } from '../styles/theme';
import { createTextStyle, spacing } from '../styles/styleUtils';

interface Match {
  id: string;
  title: string;
  date: string;
  time: string;
  status: 'upcoming' | 'in-progress' | 'completed';
  players: string[];
  course: string;
}

interface DashboardProps {
  onNavigate: (screen: string) => void;
  onStartMatch?: (matchId: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate, onStartMatch }) => {
  // Sample match data
  const matches: Match[] = [
    {
      id: '1',
      title: 'Weekly Tournament',
      date: 'Today',
      time: '2:00 PM',
      status: 'upcoming',
      players: ['John Smith', 'Mike Johnson', 'Sarah Wilson', 'Tom Brown'],
      course: 'Pine Valley Golf Club'
    },
    {
      id: '2',
      title: 'Team Championship',
      date: 'Tomorrow',
      time: '9:00 AM',
      status: 'upcoming',
      players: ['Team Alpha', 'Team Beta'],
      course: 'Oak Ridge Country Club'
    },
    {
      id: '3',
      title: 'Monthly Match Play',
      date: 'In Progress',
      time: 'Started 1:30 PM',
      status: 'in-progress',
      players: ['Alex Turner', 'Chris Davis'],
      course: 'Meadow Creek Golf Course'
    }
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'upcoming': return Colors.info;
      case 'in-progress': return Colors.success;
      case 'completed': return Colors.textSecondary;
      default: return Colors.textPrimary;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'upcoming': return 'Upcoming';
      case 'in-progress': return 'In Progress';
      case 'completed': return 'Completed';
      default: return status;
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>SAPS Golf Dashboard</Text>
        <Text style={styles.subtitle}>Welcome back! Here's your golf overview</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Quick Actions */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActions}>
            <Button
              title="📊 Leaderboard"
              onPress={() => onNavigate('leaderboard')}
              style={styles.quickActionButton}
            />
            <Button
              title="👥 Teams"
              variant="secondary"
              onPress={() => onNavigate('teams')}
              style={styles.quickActionButton}
            />
          </View>
        </Card>

        {/* Matches Section */}
        <Card variant="default" style={styles.section}>
          <Text style={styles.sectionTitle}>Matches</Text>
          
          {matches.map(match => (
            <TouchableOpacity
              key={match.id}
              style={styles.matchCard}
              onPress={() => {
                if (match.status === 'in-progress') {
                  onStartMatch?.(match.id);
                }
              }}
            >
              <View style={styles.matchHeader}>
                <Text style={styles.matchTitle}>{match.title}</Text>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(match.status) }]}>
                  <Text style={styles.statusText}>{getStatusText(match.status)}</Text>
                </View>
              </View>
              
              <Text style={styles.matchCourse}>{match.course}</Text>
              
              <View style={styles.matchDetails}>
                <Text style={styles.matchDateTime}>{match.date} • {match.time}</Text>
              </View>
              
              <View style={styles.playersContainer}>
                <Text style={styles.playersLabel}>Players:</Text>
                <Text style={styles.playersText}>
                  {match.players.join(', ')}
                </Text>
              </View>
              
              {match.status === 'upcoming' && (
                <Button
                  title="Start Match"
                  size="sm"
                  onPress={() => onStartMatch?.(match.id)}
                  style={styles.startButton}
                />
              )}
              
              {match.status === 'in-progress' && (
                <Button
                  title="Continue Match"
                  variant="secondary"
                  size="sm"
                  onPress={() => onStartMatch?.(match.id)}
                  style={styles.startButton}
                />
              )}
            </TouchableOpacity>
          ))}
        </Card>

        {/* Recent Activity */}
        <Card variant="flat" style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <View style={styles.activityItem}>
            <Text style={styles.activityText}>🏆 John Smith won the Weekly Tournament</Text>
            <Text style={styles.activityTime}>2 hours ago</Text>
          </View>
          <View style={styles.activityItem}>
            <Text style={styles.activityText}>⛳ New course added: Sunset Hills Golf Club</Text>
            <Text style={styles.activityTime}>1 day ago</Text>
          </View>
          <View style={styles.activityItem}>
            <Text style={styles.activityText}>👥 Team Beta leads the monthly championship</Text>
            <Text style={styles.activityTime}>2 days ago</Text>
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
  quickActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  quickActionButton: {
    flex: 1,
  },
  matchCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  matchTitle: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: 12,
  },
  statusText: {
    ...createTextStyle('caption', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  matchCourse: {
    ...createTextStyle('body', 'textSecondary'),
    marginBottom: Spacing.sm,
  },
  matchDetails: {
    marginBottom: Spacing.sm,
  },
  matchDateTime: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.medium,
  },
  playersContainer: {
    marginBottom: Spacing.sm,
  },
  playersLabel: {
    ...createTextStyle('caption', 'textSecondary'),
    marginBottom: 2,
  },
  playersText: {
    ...createTextStyle('body', 'textPrimary'),
  },
  startButton: {
    alignSelf: 'flex-start',
  },
  activityItem: {
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  activityText: {
    ...createTextStyle('body', 'textPrimary'),
    marginBottom: 2,
  },
  activityTime: {
    ...createTextStyle('caption', 'textSecondary'),
  },
});
