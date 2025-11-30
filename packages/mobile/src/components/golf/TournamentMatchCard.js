import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { parseDateLocal } from '../../utils/dateUtils';

// Match format labels
const MatchFormatLabels = {
  'singles': 'Singles',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'alternate_shot': 'Alternate Shot',
  'foursome': 'Foursome',
};

/**
 * Format time for display (e.g., "10:30 AM")
 */
const formatTime = (timeString) => {
  if (!timeString) return '';
  const [hours, minutes] = timeString.split(':');
  const hour = parseInt(hours, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

/**
 * Format date with weekday (e.g., "Wed, Dec 3")
 */
const formatDateShort = (dateString) => {
  if (!dateString) return '';
  const date = parseDateLocal(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
};

/**
 * Get opponent names from match metadata
 */
const getOpponentNames = (match) => {
  const isHome = match.is_home;
  const opponentPlayers = isHome ? match.metadata?.away_players : match.metadata?.home_players;
  
  if (!opponentPlayers || opponentPlayers.length === 0) {
    return isHome ? match.away_team_name : match.home_team_name;
  }
  
  // Get first names for cleaner display
  const names = opponentPlayers.map(p => {
    const fullName = p.player_name || p.name || '';
    const firstName = fullName.split(' ')[0];
    return firstName;
  });
  
  if (names.length === 1) {
    return opponentPlayers[0].player_name || opponentPlayers[0].name;
  }
  return names.join(' & ');
};

/**
 * Get partner names (for team formats)
 */
const getPartnerNames = (match) => {
  const isHome = match.is_home;
  const teamPlayers = isHome ? match.metadata?.home_players : match.metadata?.away_players;
  
  if (!teamPlayers || teamPlayers.length <= 1) {
    return null;
  }
  
  // Get partner names (excluding the current player would require player ID)
  const names = teamPlayers.map(p => {
    const fullName = p.player_name || p.name || '';
    const firstName = fullName.split(' ')[0];
    return firstName;
  });
  
  return names.join(' & ');
};

/**
 * TournamentMatchCard - Displays a tournament match for the dashboard
 * Matches web design: Tournament name, format badge, date/time, course, opponent info
 */
export default function TournamentMatchCard({ match, onPress }) {
  if (!match) return null;

  const tournament = match.tournament;
  const day = match.day;
  const session = match.session;
  const matchFormat = MatchFormatLabels[match.match_format || session?.match_format] || match.match_format;
  
  // Get course name - check match override first, then session, then day, then tournament
  const courseName = match.match_course?.name || session?.course?.name || day?.course?.name || tournament?.course?.name;
  
  // Build date/time string - tee_time is on the match itself, not the session
  const dateStr = day?.date ? formatDateShort(day.date) : '';
  const timeStr = match.tee_time ? formatTime(match.tee_time) : '';
  const dateTimeStr = dateStr && timeStr ? `${dateStr} @ ${timeStr}` : dateStr || timeStr;
  
  // Get opponent info
  const opponentNames = getOpponentNames(match);
  const partnerNames = getPartnerNames(match);

  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Header row: Tournament name + Format badge */}
      <View style={styles.headerRow}>
        <View style={styles.tournamentInfo}>
          <Text style={styles.tournamentName} numberOfLines={1}>
            {tournament?.name || 'Tournament'}
          </Text>
        </View>
        {matchFormat && (
          <View style={styles.formatBadge}>
            <Text style={styles.formatText}>{matchFormat}</Text>
          </View>
        )}
      </View>

      {/* Date/Time and Course row */}
      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>📅</Text>
        <Text style={styles.detailText}>
          {dateTimeStr}{courseName ? ` • ${courseName}` : ''}
        </Text>
      </View>

      {/* Opponent info */}
      <View style={styles.opponentRow}>
        <Text style={styles.opponentIcon}>⛳</Text>
        <Text style={styles.opponentText}>
          vs {opponentNames}
          {partnerNames ? ` (with ${partnerNames})` : ''}
        </Text>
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
    borderLeftColor: Colors.warning,
  },
  
  // Header row with tournament name and format badge
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  tournamentInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  tournamentName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  formatBadge: {
    backgroundColor: Colors.gray200,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  formatText: {
    fontSize: Typography.xs,
    fontWeight: '500',
    color: Colors.textSecondary,
  },

  // Detail row (date/time/course)
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  detailIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  detailText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    flex: 1,
  },

  // Opponent row
  opponentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  opponentIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  opponentText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    flex: 1,
  },
});
