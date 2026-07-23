import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../config/supabase';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import EnhancedCard from './ui/EnhancedCard';

// Dashboard entry for a player's non-playoff best-ball match(es). Best-ball
// games are real matches (is_best_ball = true) scored via the standard
// scorecard, so this card links to ScoringScreen with the match object.
const BestBallCard = ({ navigation }) => {
  const { colors } = useTheme();
  const [matchups, setMatchups] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.rpc('get_player_best_ball_matchups');
        if (active && data?.exists) setMatchups(data.matchups || []);
      } catch (err) {
        console.error('[BestBallCard] load failed:', err);
      }
    })();
    return () => { active = false; };
  }, []);

  if (!matchups || matchups.length === 0) return null;

  const openScorecard = (m) => {
    navigation.navigate('ScoringScreen', {
      match: {
        match_id: m.match_id,
        id: m.player_match_id,
        status: m.status,
        week_number: m.week,
        team_name: m.my_team_name,
        opponent_team_name: m.opponent_team_name,
        course_id: m.course_id,
        nine_played: m.nine_played,
        is_best_ball: true,
        pairing_set: m.pairing_set,
      },
    });
  };

  return (
    <EnhancedCard title="⛳ Best Ball">
      <Text style={[CommonStyles.caption, { color: colors.textSecondary, marginBottom: Spacing.sm }]}>
        Enter your 2-man net best-ball scores for the playoff weeks.
      </Text>
      {matchups.map((m) => (
        <TouchableOpacity
          key={m.match_id}
          style={[styles.row, { borderColor: colors.border }]}
          onPress={() => openScorecard(m)}
          activeOpacity={0.7}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.vs, { color: colors.textPrimary }]} numberOfLines={1}>
              {m.my_team_name} vs {m.opponent_team_name}
            </Text>
            <Text style={[CommonStyles.caption, { color: colors.textSecondary }]}>Week {m.week}</Text>
          </View>
          <Text style={[styles.enter, { color: colors.primary }]}>Enter scores ›</Text>
        </TouchableOpacity>
      ))}
    </EnhancedCard>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, borderTopWidth: 1,
  },
  vs: { fontSize: Typography.sm, fontWeight: '700' },
  enter: { fontSize: Typography.sm, fontWeight: '700' },
});

export default BestBallCard;
