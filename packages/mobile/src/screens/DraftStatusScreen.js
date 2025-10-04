import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';

export default function DraftStatusScreen({ navigation, route }) {
  const { player } = useAuth();
  const { draftId } = route.params || {};
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draftState, setDraftState] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [error, setError] = useState(null);

  // Load draft state
  const loadDraftState = async (isRefresh = false) => {
    if (!draftId) {
      setError('No draft ID provided');
      setLoading(false);
      return;
    }

    try {
      if (!isRefresh) setLoading(true);
      
      const { serviceFactory } = await import('../config/supabase');
      const draftService = serviceFactory.getDraftService();
      
      const result = await draftService.getDraftState(draftId);
      
      if (result.success && result.data) {
        setDraftState(result.data);
        
        // Find my team if I'm a captain
        const playerTeam = result.data.teams.find(team =>
          team.picks.some(pick => pick.player_id === player?.id)
        );
        setMyTeam(playerTeam || null);
        setError(null);
      } else {
        setError(result.error || 'Failed to load draft');
      }
    } catch (err) {
      console.error('Error loading draft:', err);
      setError(err.message);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDraftState();
    
    // Auto-refresh every 5 seconds
    const interval = setInterval(() => loadDraftState(true), 5000);
    return () => clearInterval(interval);
  }, [draftId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDraftState(true);
  };

  // Calculate picks until my turn
  const calculatePicksUntilMyTurn = () => {
    if (!myTeam || !draftState || draftState.draft.status === 'completed') return null;
    
    const myTeamIndex = draftState.teams.findIndex(t => t.id === myTeam.id);
    const currentPickIndex = draftState.draft.current_pick_index;
    
    let myPositionThisRound;
    if (draftState.draft.snake_direction === 'forward') {
      myPositionThisRound = myTeamIndex;
    } else {
      myPositionThisRound = draftState.teams.length - 1 - myTeamIndex;
    }
    
    if (myPositionThisRound > currentPickIndex) {
      return myPositionThisRound - currentPickIndex;
    } else if (myPositionThisRound === currentPickIndex) {
      return 0; // It's my turn!
    } else {
      return null; // Turn has passed
    }
  };

  const picksUntilMyTurn = calculatePicksUntilMyTurn();
  const isMyTurn = picksUntilMyTurn === 0;
  const isCompleted = draftState?.draft.status === 'completed';

  if (loading && !refreshing) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={[CommonStyles.bodyText, { marginTop: Spacing.md }]}>
          Loading draft...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { padding: Spacing.lg }]}>
        <TouchableOpacity
          style={CommonStyles.headerButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={CommonStyles.headerButtonText}>← Back</Text>
        </TouchableOpacity>
        
        <View style={CommonStyles.centerContent}>
          <Text style={CommonStyles.errorText}>{error}</Text>
          <EnhancedButton
            title="Try Again"
            onPress={() => loadDraftState()}
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={CommonStyles.container}>
      {/* Header */}
      <View style={[CommonStyles.header, { paddingHorizontal: Spacing.md }]}>
        <TouchableOpacity
          style={CommonStyles.headerButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={CommonStyles.headerButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={CommonStyles.headerTitle}>Draft - Round {draftState?.draft.current_round}/6</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Draft Status Card */}
        {isCompleted ? (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={[CommonStyles.title, { color: Colors.success, textAlign: 'center' }]}>
              🎉 Draft Complete!
            </Text>
            <Text style={[CommonStyles.bodyText, { textAlign: 'center', marginTop: Spacing.sm }]}>
              All teams have been filled. Good luck in the season!
            </Text>
          </EnhancedCard>
        ) : myTeam && (
          <EnhancedCard
            style={{
              marginBottom: Spacing.md,
              backgroundColor: isMyTurn ? Colors.success : Colors.info,
            }}
          >
            <Text style={[CommonStyles.caption, { color: '#fff', opacity: 0.9 }]}>
              {isMyTurn ? 'YOUR TURN!' : 'Your Next Pick'}
            </Text>
            <Text style={[CommonStyles.largeTitle, { color: '#fff', marginVertical: Spacing.sm }]}>
              {isMyTurn ? 'NOW' : picksUntilMyTurn === null ? 'Next Round' : `${picksUntilMyTurn} pick${picksUntilMyTurn !== 1 ? 's' : ''}`}
            </Text>
            <Text style={[CommonStyles.caption, { color: '#fff', opacity: 0.9 }]}>
              Round {draftState.draft.current_round} of 6
            </Text>
          </EnhancedCard>
        )}

        {/* Current Team Picking */}
        {!isCompleted && draftState?.current_team && (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={CommonStyles.caption}>Current Pick</Text>
            <Text style={[CommonStyles.subtitle, { marginTop: Spacing.xs }]}>
              {draftState.current_team.name}
            </Text>
            <Text style={[CommonStyles.bodyText, { marginTop: Spacing.xs }]}>
              Pick {draftState.draft.current_pick_index + 1} of {draftState.teams.length}
            </Text>
          </EnhancedCard>
        )}

        {/* My Team Roster */}
        {myTeam && (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={CommonStyles.subtitle}>{myTeam.name} - Your Roster</Text>
            <View style={{ marginTop: Spacing.md }}>
              {[1, 2, 3, 4, 5, 6].map(roundNum => {
                const pick = myTeam.picks.find(p => p.round_number === roundNum);
                const playerName = pick?.player_name || 'TBD';
                const isPicked = !!pick;
                
                return (
                  <View
                    key={roundNum}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: Spacing.sm,
                      borderBottomWidth: roundNum < 6 ? 1 : 0,
                      borderBottomColor: Colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: isPicked ? Colors.success : Colors.lightGray,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: Spacing.md,
                      }}
                    >
                      <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                        {isPicked ? '✓' : roundNum}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[CommonStyles.bodyText, { fontWeight: isPicked ? 'bold' : 'normal' }]}>
                        Round {roundNum}
                      </Text>
                      <Text style={[CommonStyles.caption, { color: isPicked ? Colors.text : Colors.textSecondary }]}>
                        {playerName}
                      </Text>
                    </View>
                    {pick && (
                      <StatusBadge
                        label={`Pos ${pick.position_bucket}`}
                        status="success"
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </EnhancedCard>
        )}

        {/* Action Buttons */}
        {!isCompleted && (
          <View style={{ marginTop: Spacing.md }}>
            {myTeam && isMyTurn && (
              <EnhancedButton
                title="🎯 Make Your Pick"
                onPress={() => navigation.navigate('DraftPicker', { draftId, myTeam, draftState })}
                style={{ marginBottom: Spacing.md }}
              />
            )}
            
            <EnhancedButton
              title="👁️ View Full Draft Board"
              onPress={() => navigation.navigate('DraftBoard', { draftId, draftState })}
              variant="secondary"
            />
          </View>
        )}

        {/* Observer Message */}
        {!myTeam && !isCompleted && (
          <EnhancedCard>
            <Text style={[CommonStyles.bodyText, { textAlign: 'center', fontStyle: 'italic' }]}>
              You're spectating this draft
            </Text>
          </EnhancedCard>
        )}
      </ScrollView>
    </View>
  );
}
