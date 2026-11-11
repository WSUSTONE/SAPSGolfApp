import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { serviceFactory } from '../config/supabase';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge, { MATCH_STATUS, getStatusBadgeProps } from '../components/ui/StatusBadge';
import OpponentContactInline from '../components/golf/OpponentContactInline';
import { formatDateLocal, formatTeeTime } from '../utils/dateUtils';

const getMatchPerspective = (match, currentPlayerId) => {
  const iAmOpponent = !!(currentPlayerId && match.opponent_id === currentPlayerId);
  return {
    iAmOpponent,
    myHandicap:    iAmOpponent ? match.opponent_handicap : match.player_handicap,
    theirName:     iAmOpponent ? match.player_name       : match.opponent_name,
    theirHandicap: iAmOpponent ? match.player_handicap   : match.opponent_handicap,
    theirTeamName: iAmOpponent ? match.player_team_name  : match.opponent_team_name,
  };
};

export default function PlayScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { player, playerData } = useAuth();
  const [isStartingMatch, setIsStartingMatch] = useState(false);

  const match = useMemo(() => {
    const list = playerData?.upcomingMatches || [];
    return list.find(m => m.status !== 'completed' && m.status !== 'Completed') ?? null;
  }, [playerData?.upcomingMatches]);

  const openScoringScreen = (m) => {
    navigation.navigate('ScoringScreen', {
      match: { ...m, tee_id: m.player_tee_id || m.tee_id },
    });
  };

  const startMatch = async (m) => {
    try {
      setIsStartingMatch(true);
      const matchesService = serviceFactory.getMatchesService();
      if (!matchesService) throw new Error('Service not available');
      const matchId = m.match_id || m.id;
      const updated = await matchesService.updateMatchStatus(matchId, MATCH_STATUS.IN_PROGRESS);
      if (updated) {
        Alert.alert(
          'Match Started!',
          `${m.match_name || m.name || 'Match'} is ready. Let\'s go!`,
          [
            { text: 'Enter Scores', onPress: () => openScoringScreen({ ...m, status: MATCH_STATUS.IN_PROGRESS }) },
            { text: 'Later', style: 'cancel' },
          ]
        );
      } else {
        Alert.alert('Error', 'Failed to start the match. Please try again.');
      }
    } catch {
      Alert.alert('Error', 'Failed to start the match. Check your connection and try again.');
    } finally {
      setIsStartingMatch(false);
    }
  };

  const calculateStrokesGiven = (playerHcp, opponentHcp) => {
    if (playerHcp == null || opponentHcp == null) return null;
    const diff = playerHcp - opponentHcp;
    if (diff === 0) return { value: 0, isAdvantage: false };
    return { value: Math.abs(diff), isAdvantage: diff > 0 };
  };

  if (!match) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>⛳</Text>
        <Text style={styles.emptyTitle}>No match scheduled</Text>
        <Text style={styles.emptySubtitle}>
          Check the Tournaments tab for upcoming play days
        </Text>
        <View style={{ marginTop: Spacing.md, width: '100%' }}>
          <EnhancedButton
            title="📋 Weekly Tee Sheet"
            onPress={() => navigation.navigate('WeeklyTeeSheet')}
            variant="secondary"
            fullWidth={true}
          />
        </View>
      </View>
    );
  }

  const { label: statusLabel, variant: statusVariant } = getStatusBadgeProps(match.status);
  const { iAmOpponent, myHandicap, theirName, theirHandicap, theirTeamName } = getMatchPerspective(match, player?.id);
  const strokesResult = calculateStrokesGiven(myHandicap, theirHandicap);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <EnhancedCard
        priority={true}
        size="md"
        style={styles.matchCard}
        headerRight={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <StatusBadge
              status={match.status}
              text={statusLabel}
              variant={statusVariant}
              size="sm"
            />
            {match.status === MATCH_STATUS.IN_PROGRESS && (
              <View style={styles.liveIndicator}>
                <View style={styles.pulseDot} />
                <Text style={styles.liveText}>Live</Text>
              </View>
            )}
          </View>
        }
      >
        {/* Location + Date */}
        <View style={styles.infoRow}>
          <Text style={styles.infoItem}>
            {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} at {match.course_name || 'TBD'}
          </Text>
          <Text style={[styles.infoItem, styles.infoItemSecondary]}>
            {match.date ? formatDateLocal(match.date) : 'Date TBD'}
            {match.tee_time ? ` at ${formatTeeTime(match.tee_time)}` : ''}
          </Text>
        </View>

        {/* Opponent */}
        <View style={styles.opponentBlock}>
          {theirTeamName && (
            <Text style={styles.opponentTeam}>{theirTeamName}</Text>
          )}
          <Text style={styles.opponentName}>
            {theirName || 'TBD'}
            {theirHandicap != null ? `  (${theirHandicap})` : ''}
          </Text>
          {strokesResult && (
            <Text style={[
              styles.strokesLine,
              {
                color: strokesResult.value === 0
                  ? colors.textSecondary
                  : strokesResult.isAdvantage ? Colors.success : Colors.error,
              },
            ]}>
              {strokesResult.value === 0
                ? 'Even match'
                : strokesResult.isAdvantage
                  ? `Receiving ${strokesResult.value} stroke${strokesResult.value !== 1 ? 's' : ''}`
                  : `Giving ${strokesResult.value} stroke${strokesResult.value !== 1 ? 's' : ''}`}
            </Text>
          )}
        </View>

        {/* Contact */}
        <OpponentContactInline match={match} isOpponentPerspective={iAmOpponent} />

        {/* Action */}
        <View style={{ marginTop: Spacing.md }}>
          {match.status === MATCH_STATUS.IN_PROGRESS && (
            <EnhancedButton
              title="🚀 Continue Match"
              onPress={() => openScoringScreen(match)}
              variant="primary"
              fullWidth={true}
            />
          )}
          {match.status === MATCH_STATUS.SCHEDULED && (
            <EnhancedButton
              title="🚀 Start Match"
              onPress={() => startMatch(match)}
              loading={isStartingMatch}
              disabled={isStartingMatch}
              variant="primary"
              fullWidth={true}
            />
          )}
        </View>
      </EnhancedCard>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  content: {
    padding: Spacing.md,
  },
  matchCard: {
    borderLeftWidth: 0,
    borderWidth: 0,
    backgroundColor: colors.cardBackground,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  infoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  infoItem: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  infoItemSecondary: {
    color: colors.textSecondary,
  },
  opponentBlock: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  opponentTeam: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  opponentName: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  strokesLine: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.success + '15',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveText: {
    color: Colors.success,
    fontWeight: '600',
    fontSize: 12,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    backgroundColor: colors.backgroundSecondary,
  },
  emptyIcon: {
    fontSize: 56,
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
