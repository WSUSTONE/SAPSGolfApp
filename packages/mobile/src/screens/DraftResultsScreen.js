import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { CommonStyles, Colors, Spacing, BorderRadius } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import EnhancedCard from '../components/ui/EnhancedCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { serviceFactory } from '../config/supabase';

const POSITION_LABELS = ['', 'Captain', '#2', '#3', '#4', '#5', '#6'];

function getPositionLabel(bucket) {
  return POSITION_LABELS[bucket] || `#${bucket}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function DraftResultsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draftId } = route.params;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [draftInfo, setDraftInfo] = useState(null);
  const [teamSummaries, setTeamSummaries] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [showTimeline, setShowTimeline] = useState(false);

  const loadResults = useCallback(async (isRefresh = false) => {
    try {
      const draftService = serviceFactory.getDraftService();
      const result = await draftService.getDraftState(draftId, null);

      if (!result.success || !result.data) {
        throw new Error(result.error || 'Failed to load draft results');
      }

      const { draft, teams = [] } = result.data;
      setDraftInfo(draft);

      // Build pick timeline (all picked players, sorted by pick order)
      const allPicks = [];
      teams.forEach(team => {
        (team.picks || []).forEach(pick => {
          if (pick.player_name && pick.picked_at) {
            allPicks.push({
              team_name: team.name,
              player_name: pick.player_name,
              position_bucket: pick.position_bucket,
              round_number: pick.round_number,
              pick_number: pick.pick_number,
              handicap_index: pick.handicap_index ?? 0,
              picked_at: pick.picked_at,
            });
          }
        });
      });
      allPicks.sort((a, b) => {
        if (a.round_number !== b.round_number) return a.round_number - b.round_number;
        return a.pick_number - b.pick_number;
      });
      setTimeline(allPicks);

      // Build team summaries
      const summaries = teams.map(team => {
        const pickedPlayers = (team.picks || []).filter(p => p.player_name);
        const picksByPosition = {};
        pickedPlayers.forEach(p => {
          picksByPosition[p.position_bucket] = {
            player_name: p.player_name,
            handicap_index: p.handicap_index ?? 0,
          };
        });
        return {
          team_name: team.name,
          picks_by_position: picksByPosition,
          total_picks: pickedPlayers.length,
        };
      });
      setTeamSummaries(summaries);
      setError(null);
    } catch (err) {
      console.error('Error loading draft results:', err);
      setError(err.message);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  }, [draftId]);

  useEffect(() => {
    loadResults();
  }, [draftId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadResults(true);
  };

  if (loading && !refreshing) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <LoadingSpinner text="Loading draft results..." color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { padding: Spacing.lg }]}>
        <Text style={CommonStyles.errorText}>{error}</Text>
      </View>
    );
  }

  const completedAt = timeline[timeline.length - 1]?.picked_at;

  return (
    <ScrollView
      style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}
      contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
      }
    >
      {/* Celebration Banner */}
      <View style={styles.banner}>
        <Text style={styles.bannerEmoji}>🏆</Text>
        <Text style={styles.bannerTitle}>Draft Complete!</Text>
        <Text style={styles.bannerSubtitle}>
          {draftInfo?.team_count ?? teamSummaries.length} teams • {timeline.length} picks made
        </Text>
        {completedAt && (
          <Text style={styles.bannerDate}>Completed {formatDate(completedAt)}</Text>
        )}
      </View>

      {/* Team Rosters */}
      <Text style={styles.sectionTitle}>Team Rosters</Text>
      {teamSummaries.map(team => (
        <EnhancedCard key={team.team_name} style={{ marginBottom: Spacing.md }}>
          <Text style={styles.teamName}>{team.team_name}</Text>
          <View style={styles.divider} />
          {[1, 2, 3, 4, 5, 6].map(pos => {
            const pick = team.picks_by_position[pos];
            const isCaptain = pos === 1;
            return (
              <View key={pos} style={styles.rosterRow}>
                <View style={styles.rosterLeft}>
                  {isCaptain && <Text style={styles.captainStar}>★ </Text>}
                  <Text style={[styles.posLabel, isCaptain && styles.captainLabel]}>
                    {getPositionLabel(pos)}:
                  </Text>
                </View>
                <Text style={[styles.playerName, isCaptain && styles.captainPlayerName]}>
                  {pick ? pick.player_name : '—'}
                </Text>
              </View>
            );
          })}
        </EnhancedCard>
      ))}

      {/* Pick Timeline Toggle */}
      <TouchableOpacity
        style={styles.timelineToggle}
        onPress={() => setShowTimeline(!showTimeline)}
      >
        <Text style={styles.timelineToggleText}>
          {showTimeline ? '▲ Hide' : '▼ Show'} Pick-by-Pick Timeline ({timeline.length} picks)
        </Text>
      </TouchableOpacity>

      {showTimeline && (
        <EnhancedCard style={{ marginTop: Spacing.sm }}>
          {/* Header row */}
          <View style={[styles.timelineRow, styles.timelineHeader]}>
            <Text style={[styles.timelineCell, styles.timelineCellRound, styles.timelineHeaderText]}>Rd</Text>
            <Text style={[styles.timelineCell, styles.timelineCellTeam, styles.timelineHeaderText]}>Team</Text>
            <Text style={[styles.timelineCell, styles.timelineCellPlayer, styles.timelineHeaderText]}>Player</Text>
            <Text style={[styles.timelineCell, styles.timelineCellPos, styles.timelineHeaderText]}>Pos</Text>
          </View>
          {timeline.map((pick, idx) => (
            <View
              key={idx}
              style={[styles.timelineRow, idx % 2 === 0 && styles.timelineRowAlt]}
            >
              <Text style={[styles.timelineCell, styles.timelineCellRound]}>
                R{pick.round_number}
              </Text>
              <Text style={[styles.timelineCell, styles.timelineCellTeam]} numberOfLines={1}>
                {pick.team_name}
              </Text>
              <Text style={[styles.timelineCell, styles.timelineCellPlayer]} numberOfLines={1}>
                {pick.player_name}
              </Text>
              <Text style={[styles.timelineCell, styles.timelineCellPos]}>
                {getPositionLabel(pick.position_bucket)}
              </Text>
            </View>
          ))}
        </EnhancedCard>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  banner: {
    backgroundColor: '#2e7d32',
    borderRadius: BorderRadius.lg || 12,
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  bannerEmoji: {
    fontSize: 48,
    marginBottom: Spacing.xs,
  },
  bannerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: Spacing.xs,
  },
  bannerSubtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: Spacing.xs,
  },
  bannerDate: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  teamName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginBottom: Spacing.sm,
  },
  rosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  rosterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 80,
  },
  captainStar: {
    color: '#f59e0b',
    fontSize: 13,
  },
  posLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  captainLabel: {
    fontWeight: '600',
    color: colors.textPrimary,
  },
  playerName: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  captainPlayerName: {
    fontWeight: '600',
  },
  timelineToggle: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: BorderRadius.md || 8,
    padding: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  timelineToggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  timelineRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timelineRowAlt: {
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  timelineHeader: {
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
  },
  timelineHeaderText: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  timelineCell: {
    fontSize: 13,
    color: colors.textPrimary,
  },
  timelineCellRound: {
    width: 32,
  },
  timelineCellTeam: {
    flex: 1.2,
    paddingRight: 4,
  },
  timelineCellPlayer: {
    flex: 1.5,
    paddingRight: 4,
  },
  timelineCellPos: {
    width: 60,
    textAlign: 'right',
  },
});
