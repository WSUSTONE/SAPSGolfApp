import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { CommonStyles, Colors, Spacing } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { PlayerLink } from '../../components/PlayerLink';
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos';
import { useTheme } from '../../contexts/ThemeContext';

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export default function LeaderboardGamesTab({
  isLoadingGames,
  gamesWeeks,
  gamesSelectedWeek,
  onSelectWeek,
  gamesPositionGroup,
  onSelectPositionGroup,
  gamesKpWinners,
  grossGamesLeaderboard,
  netGamesLeaderboard,
  styles,
}) {
  const { colors } = useTheme();
  const { getPhotoUrl } = usePlayerPhotos();
  if (isLoadingGames) {
    return <LoadingSpinner text="Loading pot games..." color={colors.primary} />;
  }

  return (
    <>
      {gamesWeeks.length > 0 && (
        <View style={styles.weekSelector}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {gamesWeeks.map((week) => (
              <TouchableOpacity
                key={week.week_number}
                style={[styles.weekButton, gamesSelectedWeek === week.week_number && styles.weekButtonActive]}
                onPress={() => onSelectWeek(week.week_number)}
              >
                <Text style={[styles.weekButtonText, gamesSelectedWeek === week.week_number && styles.weekButtonTextActive]}>
                  {week.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.positionGroupSelector}>
        {[
          { key: 'all', label: 'All' },
          { key: 'top3', label: '1-2-3' },
          { key: 'bottom3', label: '4-5-6' },
        ].map((option) => (
          <TouchableOpacity
            key={option.key}
            style={[
              styles.positionGroupButton,
              gamesPositionGroup === option.key && styles.positionGroupButtonActive,
            ]}
            onPress={() => onSelectPositionGroup(option.key)}
          >
            <Text
              style={[
                styles.positionGroupButtonText,
                gamesPositionGroup === option.key && styles.positionGroupButtonTextActive,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {gamesKpWinners.length > 0 && (
        <EnhancedCard style={[styles.kpCard, { marginBottom: Spacing.sm }]}> 
          <Text style={styles.kpTitle}>KP Winners</Text>
          <View style={styles.kpChips}>
            {gamesKpWinners.map(w => (
              <View key={`${w.hole_number}-${w.player_id ?? 'none'}`} style={styles.kpChip}>
                <Text style={styles.kpChipText}>Hole {w.hole_number} - </Text>
                <PlayerLink playerId={w.player_id} playerName={w.player_name} textStyle={styles.kpChipText} />
              </View>
            ))}
          </View>
        </EnhancedCard>
      )}

      {grossGamesLeaderboard.length === 0 && netGamesLeaderboard.length === 0 ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>No Weekly Results Yet</Text>
          <Text style={CommonStyles.emptyText}>
            {gamesSelectedWeek ? 'No pot game scores recorded for this week yet.' : 'Select a week to view results.'}
          </Text>
        </View>
      ) : (
        <EnhancedCard style={styles.leaderboardCard}>
          <View style={styles.dualRow}>
            <View style={styles.rankCol}>
              <Text style={styles.colHeader}>#</Text>
            </View>
            <View style={styles.nameCol}>
              <Text style={styles.colHeader}>Low Gross</Text>
            </View>
            <View style={styles.scoreCol}>
              <Text style={[styles.colHeader, { textAlign: 'right' }]}>Gross</Text>
            </View>
            <View style={styles.centerDivider} />
            <View style={styles.rankCol}>
              <Text style={styles.colHeader}>#</Text>
            </View>
            <View style={styles.nameCol}>
              <Text style={styles.colHeader}>Low Net</Text>
            </View>
            <View style={styles.scoreCol}>
              <Text style={[styles.colHeader, { textAlign: 'right' }]}>Net</Text>
            </View>
          </View>
          <View style={styles.headerDivider} />

          {Array.from({ length: Math.max(grossGamesLeaderboard.length, netGamesLeaderboard.length) }).map((_, i) => {
            const g = grossGamesLeaderboard[i];
            const n = netGamesLeaderboard[i];
            return (
              <View key={i} style={styles.dualRow}>
                <View style={styles.rankCol}>
                  <Text style={styles.rankText}>{g?.gross_position != null ? ordinal(g.gross_position) : ''}</Text>
                </View>
                <View style={styles.nameCol}>
                  {g ? <PlayerLink showAvatar avatarSize={20} photoUrl={getPhotoUrl(g.player_id)} playerId={g.player_id} playerName={g.player_name ?? ''} textStyle={styles.entryName} /> : <Text style={styles.entryName} />}
                </View>
                <View style={styles.scoreCol}>
                  <Text style={styles.scoreValue}>{g?.gross_score ?? ''}</Text>
                </View>
                <View style={styles.centerDivider} />
                <View style={styles.rankCol}>
                  <Text style={styles.rankText}>{n?.net_position != null ? ordinal(n.net_position) : ''}</Text>
                </View>
                <View style={styles.nameCol}>
                  {n ? <PlayerLink showAvatar avatarSize={20} photoUrl={getPhotoUrl(n.player_id)} playerId={n.player_id} playerName={n.player_name ?? ''} textStyle={styles.entryName} /> : <Text style={styles.entryName} />}
                </View>
                <View style={styles.scoreCol}>
                  <Text style={styles.scoreValue}>{n?.net_score ?? ''}</Text>
                </View>
              </View>
            );
          })}
        </EnhancedCard>
      )}
    </>
  );
}
