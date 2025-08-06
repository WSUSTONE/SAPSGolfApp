import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Colors, Typography, Spacing } from '../styles/theme';
import { createTextStyle } from '../styles/styleUtils';
import useTeams, { Team } from '../hooks/useTeams';
import { ActivityIndicator } from 'react-native-paper';

type ButtonVariant = 'primary' | 'secondary' | 'text' | 'outlined';

interface TeamsProps {
  onNavigate: (screen: string) => void;
}

export const Teams: React.FC<TeamsProps> = ({ onNavigate }) => {
  const { teams, loading, error, refresh } = useTeams();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    refresh().finally(() => setRefreshing(false));
  }, [refresh]);

  // Generate a color for each team based on its ID
  const getTeamColor = (teamId: string) => {
    const colors = [
      Colors.success || '#4CAF50',
      Colors.info || '#2196F3',
      Colors.warning || '#FFC107',
      Colors.error || '#F44336',
      Colors.primary || '#6200EE'
    ];
    const index = teamId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
    return colors[index];
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Error loading teams: {error.message}</Text>
        <Button onPress={onRefresh} style={styles.retryButton}>
          Retry
        </Button>
      </View>
    );
  }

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

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Team Overview */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>Team Rankings</Text>
          
          {teams.length === 0 ? (
            <Text style={styles.emptyState}>No teams found</Text>
          ) : (
            teams.map((team, index) => (
              <View key={team.id} style={[styles.teamOverview, { borderLeftColor: getTeamColor(team.id) }]}>
                <View style={styles.teamHeader}>
                <Text style={[styles.teamRank, { color: getTeamColor(team.id) }]}>#{index + 1}</Text>
                <View style={styles.teamInfo}>
                  <Text style={styles.teamName}>{team.name}</Text>
                  <Text style={styles.memberCount}>{team.team_players.length} members</Text>
                </View>
                </View>
                
                {/* Team Members */}
                {team.team_players.length > 0 && (
                  <View style={styles.teamMembersList}>
                    {team.team_players.map(player => (
                      <View key={player.id} style={styles.memberRow}>
                        <View style={styles.memberPosition}>
                          <Text style={[styles.positionText, { color: getTeamColor(team.id) }]}>
                            {player.position}
                          </Text>
                        </View>
                        <View style={styles.memberInfo}>
                          <Text style={styles.memberName}>{player.player_name}</Text>
                          <Text style={styles.memberIndex}>Index: {player.player_index}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))
          )}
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
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Team Management</Text>
          <View style={styles.actionButtons}>
            <Button
              onPress={() => onNavigate('leaderboard')}
              style={[styles.actionButton, { backgroundColor: Colors.primary }]}
            >
              <Text style={{ color: 'white' }}>📊 View Leaderboard</Text>
            </Button>
            <Button
              onPress={() => onNavigate('scorecard')}
              style={[styles.actionButton, { backgroundColor: Colors.secondary }]}
            >
              <Text>🏌️ Start New Match</Text>
            </Button>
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
    padding: Spacing.md,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    ...createTextStyle('body', 'regular'),
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  retryButton: {
    marginTop: Spacing.md,
    alignSelf: 'center',
  },
  emptyState: {
    ...createTextStyle('body', 'regular'),
    color: Colors.text.secondary,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
  header: {
    marginBottom: Spacing.lg,
  },
  backButton: {
    marginBottom: Spacing.sm,
  },
  backText: {
    ...createTextStyle('body', 'medium'),
    color: Colors.primary,
  },
  title: {
    ...createTextStyle('title', 'bold'),
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...createTextStyle('body', 'regular'),
    color: Colors.text.secondary,
  },
  content: {
    flex: 1,
  },
  section: {
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...createTextStyle('subtitle', 'semiBold'),
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },
  teamOverview: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderLeftWidth: 4,
  },
  teamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  teamRank: {
    ...createTextStyle('display1', 'bold'),
    marginRight: Spacing.sm,
  },
  teamInfo: {
    flex: 1,
  },
  teamName: {
    ...createTextStyle('subtitle', 'semiBold'),
    color: Colors.text.primary,
  },
  memberCount: {
    ...createTextStyle('caption', 'regular'),
    color: Colors.text.secondary,
    marginTop: Spacing.xxs,
  },
  teamMembersList: {
    marginTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  memberPosition: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.backgroundLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  positionText: {
    ...createTextStyle('caption', 'semiBold'),
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    ...createTextStyle('body', 'medium'),
    color: Colors.text.primary,
    marginBottom: Spacing.xxs,
  },
  memberIndex: {
    ...createTextStyle('caption', 'regular'),
    color: Colors.text.secondary,
  },
  teamMembers: {
    padding: Spacing.md,
  },
  membersTitle: {
    ...createTextStyle('subtitle', 'semiBold'),
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  memberName: {
    ...createTextStyle('body', 'regular'),
    color: Colors.text.primary,
    fontWeight: '600',
  },
  captainBadge: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: Spacing.sm,
  },
  captainText: {
    ...createTextStyle('caption', 'regular'),
    color: 'white',
    fontWeight: 'bold',
    fontSize: 10,
  },
  memberHandicap: {
    ...createTextStyle('caption', 'regular'),
    color: Colors.text.secondary,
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
    ...createTextStyle('subtitle', 'semiBold'),
    color: Colors.text.primary,
  },
  memberStatLabel: {
    ...createTextStyle('caption', 'regular'),
    color: Colors.text.secondary,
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
    ...createTextStyle('h3', 'semiBold'),
    color: Colors.primary,
  },
  seasonStatLabel: {
    ...createTextStyle('caption', 'regular'),
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
});
