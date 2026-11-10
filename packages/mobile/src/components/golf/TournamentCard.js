import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { computeTournamentStatus, formatDateLocal } from '../../utils/dateUtils';
import { useTheme } from '../../contexts/ThemeContext';

// Scoring type labels matching web app
const ScoringTypeLabels = {
  'net': 'Individual Net',
  'gross': 'Individual Gross',
  'best_ball_2': '2-Person Best Ball',
  'best_ball_4': '4-Person Best Ball',
  'best_3_of_4_net': 'Best 3 of 4 Net',
  'scramble_2': '2-Person Scramble',
  'scramble_4': '4-Person Scramble',
  'step_away_scramble': 'Step Away Scramble',
  'stableford_2': '2-Person Stableford',
  'stableford_4': '4-Person Stableford',
  'horse_race': 'Horse Race',
};

// Status badge configuration
const getStatusConfig = (status, colors) => {
  switch (status) {
    case 'scheduled':
      return { label: 'Scheduled', color: Colors.info, bgColor: colors.infoLight || Colors.infoLight };
    case 'in_progress':
      return { label: 'In Progress', color: Colors.warning, bgColor: colors.warningLight || Colors.warningLight };
    case 'completed':
      return { label: 'Completed', color: Colors.success, bgColor: colors.successLight || Colors.successLight };
    default:
      return { label: status, color: colors.textSecondary, bgColor: colors.backgroundSecondary };
  }
};

/**
 * TournamentCard - Displays a tournament summary card
 * 
 * @param {Object} tournament - Tournament data object
 * @param {Function} onPress - Callback when card is pressed
 */
export default function TournamentCard({ tournament, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  
  const computedStatus = tournament.status === 'completed'
    ? 'completed'
    : computeTournamentStatus(tournament.start_date, tournament.end_date);
  const statusConfig = getStatusConfig(computedStatus, colors);
  const scoringLabel = ScoringTypeLabels[tournament.scoring_type] || tournament.scoring_type;
  
  return (
    <TouchableOpacity 
      style={styles.card}
      onPress={() => onPress?.(tournament)}
      activeOpacity={0.7}
    >
      {/* Header with name and status */}
      <View style={styles.header}>
        <View style={styles.titleContainer}>
          <Text style={styles.icon}>🏆</Text>
          <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
            {tournament.name}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusConfig.bgColor }]}>
          <Text style={[styles.statusText, { color: statusConfig.color }]}>
            {statusConfig.label}
          </Text>
        </View>
      </View>

      {/* Season */}
      {tournament.season?.name && (
        <View style={styles.infoRow}>
          <Text style={styles.label}>Season</Text>
          <Text style={styles.value}>{tournament.season.name}</Text>
        </View>
      )}

      {/* Divider */}
      <View style={styles.divider} />

      {/* Details */}
      <View style={styles.detailsContainer}>
        {/* Dates */}
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>📅</Text>
          <Text style={styles.detailText}>
            {formatDateLocal(tournament.start_date)} – {formatDateLocal(tournament.end_date)}
          </Text>
        </View>

        {/* Signup Deadline */}
        {tournament.is_registration_open && tournament.registration_deadline && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailIcon, { color: Colors.success }]}>✓</Text>
            <Text style={[styles.detailText, { color: Colors.success }]}>
              Signup by {formatDateLocal(tournament.registration_deadline)}
            </Text>
          </View>
        )}

        {/* Scoring Type - hide for Team Cup tournaments (scoring is per match, not tournament-level) */}
        {tournament.format_subtype !== 'team_cup_play' && (
          <View style={styles.detailRow}>
            <Text style={styles.detailIcon}>🎯</Text>
            <Text style={styles.detailText}>{scoringLabel}</Text>
          </View>
        )}

        {/* Course */}
        {tournament.course?.name && (
          <View style={styles.detailRow}>            
            <Text style={styles.detailText} numberOfLines={1} ellipsizeMode="tail">
              {tournament.course.name}
            </Text>
          </View>
        )}
      </View>

      {/* Tap indicator */}
      <View style={styles.tapIndicator}>
        <Text style={styles.tapText}>Tap for details →</Text>
      </View>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.cardBackground || Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.cardPadding,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight || Colors.borderLight,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.sm,
  },
  icon: {
    fontSize: 20,
    marginRight: Spacing.sm,
  },
  title: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: colors.textPrimary || Colors.textPrimary,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  statusText: {
    fontSize: Typography.xs,
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: Spacing.xs,
  },
  label: {
    fontSize: Typography.xs,
    color: colors.textSecondary || Colors.textSecondary,
    marginRight: Spacing.xs,
  },
  value: {
    fontSize: Typography.sm,
    color: colors.textPrimary || Colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight || Colors.borderLight,
    marginVertical: Spacing.sm,
  },
  detailsContainer: {
    gap: Spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailIcon: {
    fontSize: 14,
    marginRight: Spacing.sm,
    width: 20,
    textAlign: 'center',
  },
  detailText: {
    fontSize: Typography.sm,
    color: colors.textSecondary || Colors.textSecondary,
    flex: 1,
  },
  tapIndicator: {
    marginTop: Spacing.md,
    alignItems: 'flex-end',
  },
  tapText: {
    fontSize: Typography.xs,
    color: colors.textTertiary || Colors.textTertiary,
    fontStyle: 'italic',
  },
});
