import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';

// Match format labels
const MatchFormatLabels = {
  'singles': 'Singles',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'alternate_shot': 'Alternate Shot',
  'foursome': 'Foursome',
};

/**
 * Format date for display
 */
const formatDate = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

/**
 * Format time for display
 */
const formatTime = (timeString) => {
  if (!timeString) return '';
  // Handle both "HH:MM:SS" and "HH:MM" formats
  const [hours, minutes] = timeString.split(':');
  const hour = parseInt(hours, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

/**
 * TournamentMatchCard - Displays a tournament match for the dashboard
 * 
 * @param {Object} match - The tournament session match data
 * @param {Function} onPress - Callback when card is pressed
 */
export default function TournamentMatchCard({ match, onPress }) {
  if (!match) return null;

  const tournament = match.tournament;
  const day = match.day;
  const session = match.session;
  const matchFormat = MatchFormatLabels[match.match_format || session?.match_format] || match.match_format;
  
  // Determine opponent based on whether player is home or away
  const isHome = match.is_home;
  const opponentName = isHome ? match.away_team_name : match.home_team_name;
  const yourTeamName = isHome ? match.home_team_name : match.away_team_name;

  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Tournament badge */}
      <View style={styles.tournamentBadge}>
        <Text style={styles.tournamentIcon}>🏆</Text>
        <Text style={styles.tournamentName} numberOfLines={1}>
          {tournament?.name || 'Tournament'}
        </Text>
      </View>

      {/* Match info */}
      <View style={styles.matchInfo}>
        <View style={styles.teamsContainer}>
          <Text style={styles.yourTeam}>{yourTeamName}</Text>
          <Text style={styles.vsText}>vs</Text>
          <Text style={styles.opponentTeam}>{opponentName}</Text>
        </View>

        {/* Match details */}
        <View style={styles.detailsRow}>
          {day?.date && (
            <View style={styles.detailItem}>
              <Text style={styles.detailIcon}>📅</Text>
              <Text style={styles.detailText}>
                Day {day.day_number} • {formatDate(day.date)}
              </Text>
            </View>
          )}
          {session?.tee_time && (
            <View style={styles.detailItem}>
              <Text style={styles.detailIcon}>⏰</Text>
              <Text style={styles.detailText}>{formatTime(session.tee_time)}</Text>
            </View>
          )}
        </View>

        <View style={styles.detailsRow}>
          {matchFormat && (
            <View style={styles.formatBadge}>
              <Text style={styles.formatText}>{matchFormat}</Text>
            </View>
          )}
          {session?.name && (
            <Text style={styles.sessionName}>{session.name}</Text>
          )}
        </View>

        {/* Course info */}
        {tournament?.course?.name && (
          <View style={styles.courseRow}>
            <Text style={styles.detailIcon}>📍</Text>
            <Text style={styles.courseText}>{tournament.course.name}</Text>
          </View>
        )}
      </View>

      {/* Arrow indicator */}
      <View style={styles.arrowContainer}>
        <Text style={styles.arrow}>→</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderLeftWidth: 4,
    borderLeftColor: Colors.warning, // Gold/yellow for tournament matches
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  // Tournament badge
  tournamentBadge: {
    position: 'absolute',
    top: -8,
    left: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.warningLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  tournamentIcon: {
    fontSize: 10,
  },
  tournamentName: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.warning,
    maxWidth: 150,
  },

  // Match info
  matchInfo: {
    flex: 1,
    marginTop: Spacing.sm,
  },
  teamsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  yourTeam: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.primary,
  },
  vsText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  opponentTeam: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },

  // Details
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailIcon: {
    fontSize: 12,
  },
  detailText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  formatBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  formatText: {
    fontSize: Typography.xs,
    fontWeight: '500',
    color: Colors.primary,
  },
  sessionName: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },

  // Course
  courseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  courseText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },

  // Arrow
  arrowContainer: {
    paddingLeft: Spacing.sm,
  },
  arrow: {
    fontSize: Typography.xl,
    color: Colors.primary,
  },
});
