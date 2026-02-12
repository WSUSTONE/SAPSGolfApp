import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  StyleSheet,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import StatusBadge from '../components/ui/StatusBadge';
import { serviceFactory } from '../config/supabase';

const SCREEN_WIDTH = Dimensions.get('window').width;
const TEAM_CARD_WIDTH = SCREEN_WIDTH * 0.75;

export default function DraftBoardScreen({ navigation, route }) {
  const { player } = useAuth();
  const { draftId, draftState: initialDraftState } = route.params || {};

const styles = StyleSheet.create({
  bannerCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.card,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'stretch',
  },
  teamScrollContent: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  teamHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  teamBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.button,
  },
  teamBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  bannerMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerLabel: {
    color: '#fff',
    fontSize: 12,
    letterSpacing: 1,
  },
  bannerMeta: {
    color: '#fff',
    fontSize: 12,
    opacity: 0.85,
  },
  bannerTeam: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: Spacing.xs,
  },
});
  
  const [draftState, setDraftState] = useState(initialDraftState);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);

  // Find my team
  const myTeam = draftState?.teams.find(team =>
    team.picks.some(pick => pick.player_id === player?.id)
  );

  // Load draft state
  const loadDraftState = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      
      const draftService = serviceFactory.getDraftService();
      
      const result = await draftService.getDraftState(draftId);
      if (result.success && result.data) {
        setDraftState(result.data);
      }
    } catch (err) {
      console.error('Error loading draft:', err);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!initialDraftState) {
      loadDraftState();
    }
  }, [draftId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDraftState(true);
  };

  if (loading) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={[CommonStyles.bodyText, { marginTop: Spacing.md }]}>
          Loading draft board...
        </Text>
      </View>
    );
  }

  if (!draftState) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <Text style={CommonStyles.errorText}>No draft data available</Text>
        <TouchableOpacity
          style={{ marginTop: Spacing.lg }}
          onPress={() => navigation.goBack()}
        >
          <Text style={[CommonStyles.bodyText, { color: Colors.primary }]}>← Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isCurrentTeam = (team) => draftState.current_team?.id === team.id;
  const isMyTeamColumn = (team) => myTeam?.id === team.id;

  return (
    <View style={CommonStyles.container}>
      {/* Current Pick Banner */}
      {draftState.draft.status !== 'completed' && draftState.current_team && (
        <View
          style={[styles.bannerCard, { backgroundColor: Colors.info }]}
        >
          <View style={styles.bannerMetaRow}>
            <Text style={styles.bannerLabel}>CURRENT PICK</Text>
            <Text style={styles.bannerMeta}>
              Round {draftState.draft.current_round} · Pick {draftState.draft.current_pick_index + 1} / {draftState.teams.length}
            </Text>
          </View>
          <Text style={styles.bannerTeam}>{draftState.current_team.name}</Text>
        </View>
      )}

      {draftState.draft.status === 'completed' && (
        <View
          style={[styles.bannerCard, { backgroundColor: Colors.success }]}
        >
          <Text style={[CommonStyles.title, { color: '#fff' }]}>
            🎉 Draft Complete!
          </Text>
        </View>
      )}

      {/* Horizontal Scrolling Team Columns */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={TEAM_CARD_WIDTH + Spacing.md}
        decelerationRate="fast"
        contentContainerStyle={styles.teamScrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        {draftState.teams.map((team, index) => {
          const isCurrent = isCurrentTeam(team);
          const isMine = isMyTeamColumn(team);
          
          return (
            <View
              key={team.id}
              style={{
                width: TEAM_CARD_WIDTH,
                marginLeft: index === 0 ? Spacing.md : 0,
                marginRight: Spacing.md,
              }}
            >
              <EnhancedCard
                style={{
                  borderWidth: 2,
                  borderColor: isMine ? Colors.success : (isCurrent ? Colors.primary : Colors.border),
                  backgroundColor: isMine ? Colors.successLight : (isCurrent ? Colors.primaryLight : '#fff'),
                }}
              >
                {/* Team Header */}
                <View
                  style={{
                    backgroundColor: isMine ? Colors.success : (isCurrent ? Colors.primary : Colors.lightGray),
                    marginHorizontal: -Spacing.md,
                    marginTop: -Spacing.md,
                    marginBottom: Spacing.md,
                    padding: Spacing.md,
                    borderTopLeftRadius: 8,
                    borderTopRightRadius: 8,
                  }}
                >
                  <View style={styles.teamHeaderRow}>
                    <Text
                      style={[
                        CommonStyles.subtitle,
                        {
                          color: (isMine || isCurrent) ? '#fff' : Colors.text,
                          fontWeight: 'bold',
                        },
                      ]}
                    >
                      {team.name}
                      {isMine && ' (You)'}
                    </Text>
                    {(isMine || isCurrent) && (
                      <View style={styles.teamBadge}>
                        <Text style={styles.teamBadgeText}>
                          {isCurrent ? 'Currently Picking' : 'Your Team'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Team Picks - 6 Rounds */}
                {[1, 2, 3, 4, 5, 6].map(posNum => {
                  const pick = team.picks.find(p => p.position_bucket === posNum);
                  const isPicked = !!pick;

                  return (
                    <View
                      key={posNum}
                      style={{
                        backgroundColor: isPicked ? Colors.successLight : Colors.background,
                        padding: Spacing.md,
                        borderRadius: 8,
                        marginBottom: Spacing.sm,
                        minHeight: 70,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs }}>
                        <View
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 10,
                            backgroundColor: isPicked ? Colors.success : Colors.gray,
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: Spacing.sm,
                          }}
                        >
                          <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>
                            {isPicked ? '✓' : posNum}
                          </Text>
                        </View>
                        <Text style={CommonStyles.caption}>
                          {isPicked ? `Drafted Rd ${pick.round_number}` : `Position ${posNum}`}
                        </Text>
                      </View>

                      {pick ? (
                        <View>
                          <Text style={[CommonStyles.bodyText, { fontWeight: 'bold' }]}>
                            {pick.player_name || 'Unknown Player'}
                          </Text>
                          <Text style={[CommonStyles.caption, { marginTop: Spacing.xs }]}>
                            Position {pick.position_bucket}
                          </Text>
                        </View>
                      ) : (
                        <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: Colors.textSecondary }]}>
                          Not picked yet
                        </Text>
                      )}
                    </View>
                  );
                })}
              </EnhancedCard>
            </View>
          );
        })}
      </ScrollView>

      {/* Swipe Hint */}
      <View
        style={{
          position: 'absolute',
          bottom: Spacing.lg,
          left: 0,
          right: 0,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            backgroundColor: 'rgba(0,0,0,0.7)',
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.sm,
            borderRadius: 20,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 12 }}>
            ← Swipe to view all teams →
          </Text>
        </View>
      </View>
    </View>
  );
}
