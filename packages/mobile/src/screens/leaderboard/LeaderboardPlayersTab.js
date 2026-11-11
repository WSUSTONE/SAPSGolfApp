import React from 'react';
import { View, Text, ScrollView, Platform, TouchableOpacity } from 'react-native';
import { CommonStyles, Spacing, Typography, Colors } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import { PlayerLink } from '../../components/PlayerLink';
import RankedPlayerAvatar from '../../components/ui/RankedPlayerAvatar';
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos';
import { useTheme } from '../../contexts/ThemeContext';

export default function LeaderboardPlayersTab({
  currentSeason,
  leaderboardData,
  selectedPosition,
  onSelectPosition,
  error,
  filteredLeaderboard,
  sortedLeaderboard,
  playerSortField,
  playerSortDirection,
  onChangePlayerSort,
  onChangePlayerSortDirection,
  navigation,
  rookiePlayerIds,
  halfSeasonView,
}) {
  const { colors } = useTheme();
  const { getPhotoUrl } = usePlayerPhotos();
  const handleSort = (field) => {
    if (playerSortField === field) {
      onChangePlayerSortDirection(playerSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      onChangePlayerSort(field);
      onChangePlayerSortDirection('asc');
    }
  };

  const sortArrow = (field) => {
    if (playerSortField !== field) return '';
    return playerSortDirection === 'asc' ? ' ▲' : ' ▼';
  };

  const renderSortHeader = () => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: Spacing.sm,
        paddingHorizontal: Spacing.xs,
      }}
    >
      <TouchableOpacity onPress={() => handleSort('overall_rank')} style={{ flex: 0.7, paddingVertical: 4 }}>
        <Text style={{ fontSize: Typography.xs, fontWeight: '700', color: colors.primary }}>
          Rank{sortArrow('overall_rank')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => handleSort('player_name')} style={{ flex: 1.4, paddingVertical: 4 }}>
        <Text style={{ fontSize: Typography.xs, fontWeight: '700', color: colors.primary }}>
          Player{sortArrow('player_name')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => handleSort('total_points')} style={{ flex: 0.8, alignItems: 'flex-end', paddingVertical: 4 }}>
        <Text style={{ fontSize: Typography.xs, fontWeight: '700', color: colors.primary }}>
          Pts{sortArrow('total_points')}
        </Text>
      </TouchableOpacity>
      {currentSeason?.season_type !== 'individual' && (
        <TouchableOpacity onPress={() => handleSort('team_position')} style={{ flex: 0.7, alignItems: 'flex-end', paddingVertical: 4 }}>
          <Text style={{ fontSize: Typography.xs, fontWeight: '700', color: colors.primary }}>
            Pos{sortArrow('team_position')}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <>
      {currentSeason?.season_type !== 'individual' && leaderboardData.length > 0 && (
        <View style={[CommonStyles.filterContainer, { marginBottom: Spacing.md }]}>
          <Text style={CommonStyles.filterLabel}>Position:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
            {['All', '1', '2', '3', '4', '5', '6'].map((pos) => (
              <TouchableOpacity
                key={pos}
                onPress={() => onSelectPosition(pos)}
                style={{
                  marginRight: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  minWidth: 36,
                  borderRadius: 6,
                  backgroundColor: selectedPosition === pos ? colors.primary : 'transparent',
                  borderWidth: 1,
                  borderColor: selectedPosition === pos ? colors.primary : colors.border,
                }}
              >
                <Text style={{
                  color: selectedPosition === pos ? 'white' : Colors.text,
                  fontSize: Typography.xs,
                  fontWeight: '600',
                  textAlign: 'center',
                }}>
                  {pos}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {error ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>Something went wrong</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
        </View>
      ) : filteredLeaderboard.length === 0 && leaderboardData.length === 0 ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>🏌️ No Data Yet</Text>
          <Text style={CommonStyles.emptyText}>
            The leaderboard will populate as players complete matches and earn points.
          </Text>
        </View>
      ) : filteredLeaderboard.length === 0 ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>No Players at Position {selectedPosition}</Text>
          <Text style={CommonStyles.emptyText}>No players found for this position. Try a different filter.</Text>
        </View>
      ) : (
        <>
          {renderSortHeader()}
          {sortedLeaderboard.map((player, index) => (
          <EnhancedCard
            key={`${player.player_id}-${index}`}
            style={[
              { marginBottom: Spacing.sm },
              Platform.OS === 'ios' ? { backgroundColor: 'rgba(255,255,255,0.62)' } : null,
            ]}
          >
            <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
              <View style={[CommonStyles.row, { flex: 1 }]}>
                <View style={{ marginRight: Spacing.md }}>
                  <RankedPlayerAvatar
                    name={player.player_name}
                    photoUrl={getPhotoUrl(player.player_id)}
                    rank={player.rank != null && player.rank > 0 ? player.rank : index + 1}
                    size={44}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <PlayerLink
                    showAvatar={false}
                    playerId={player.player_id}
                    playerName={player.player_name || 'Unknown Player'}
                    navigation={navigation}
                    isRookie={rookiePlayerIds.has(player.player_id)}
                  />
                  <Text style={CommonStyles.listItemDetails}>
                    {player.team_name ? `${player.team_name}` : ''}
                    {player.team_position ? ` · Pos ${player.team_position}` : ''}
                  </Text>
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>
                    {player.matches_played || 0} played · {player.matches_won || 0} wins
                    {(() => {
                      const absText = (halfSeasonView === 'combined' || !halfSeasonView)
                        ? ((player.times_absent || 0) > 0 ? `${player.times_absent} abs` : '')
                        : halfSeasonView === 'first'
                          ? ((player.first_half_absences || 0) > 0 ? `${player.first_half_absences} 1st abs` : '')
                          : ((player.second_half_absences || 0) > 0 ? `${player.second_half_absences} 2nd abs` : '');
                      return absText ? (
                        <Text style={{ color: colors.error || '#ef4444' }}> · {absText}</Text>
                      ) : null;
                    })()}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                  {player.total_points || 0}
                </Text>
                <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>pts</Text>
              </View>
            </View>
          </EnhancedCard>
        ))}
      </>
    )}
  </>
);
}
