import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { formatPlayerName } from '../utils/playerNameUtils';
import { PlayerAvatar } from '../components/ui/PlayerAvatar';
import { usePlayerPhotos } from '../hooks/usePlayerPhotos';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { serviceFactory, supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { Colors, Spacing, BorderRadius, Typography } from '../styles/CommonStyles';
import TournamentLeaderboard from '../components/golf/TournamentLeaderboard';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { computeTournamentStatus, formatDateLocal, formatDateWithWeekday } from '../utils/dateUtils';
import { lightenColor } from '../services/teamColorService';


// Scoring type labels
const ScoringTypeLabels = {
  'net': 'Individual Net',
  'gross': 'Individual Gross',
  'best_ball_2': '2-Person Best Ball',
  'best_ball_4': '4-Person Best Ball',
  'best_3_of_4_net': 'Best 3 of 4 Net',
  'scramble_2': '2-Person Scramble',
  'scramble_4': '4-Person Scramble',
  'scramble_6': '6-Man Scramble',
  'step_away_scramble': 'Step Away Scramble',
  'stableford_2': '2-Person Stableford',
  'stableford_4': '4-Person Stableford',
  'horse_race': 'Horse Race',
};

// Match format labels for display
const MatchFormatLabels = {
  'singles': 'Singles',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'alternate_shot': 'Alternate Shot',
  'foursome': 'Foursome',
  'foursomes': 'Foursomes',
  'fourball': 'Fourball',
  'scramble': 'Scramble',
};

const SCRAMBLE_TEAM_TYPES = new Set(['scramble_2', 'scramble_4', 'scramble_6']);

// Status badge configuration
const getStatusConfig = (status) => {
  switch (status) {
    case 'scheduled':
      return { label: 'Scheduled', color: colors.info, bgColor: Colors.infoLight };
    case 'in_progress':
      return { label: 'In Progress', color: colors.warning, bgColor: Colors.warningLight };
    case 'completed':
      return { label: 'Completed', color: colors.success, bgColor: Colors.successLight };
    default:
      return { label: status, color: Colors.gray600, bgColor: Colors.gray200 };
  }
};


// Tab definitions
const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'leaderboard', label: 'Leaderboard' },
  { key: 'players', label: 'Players' },
  { key: 'teams', label: 'Teams' },
  { key: 'schedule', label: 'Schedule' },
];

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.md,
    color: colors.error,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },
  header: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  headerIcon: {
    fontSize: 28,
    marginRight: Spacing.sm,
  },
  headerTitleContainer: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  headerTitle: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: 2,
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
  headerDetails: {
    marginTop: Spacing.sm,
  },
  headerDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerDetailIcon: {
    fontSize: 14,
    marginRight: Spacing.sm,
    width: 20,
  },
  headerDetailText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  tabBar: {
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  tabScrollContent: {
    paddingHorizontal: Spacing.sm,
  },
  tab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginRight: Spacing.xs,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  cardText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  teamStandingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  teamStandingsIcon: {
    fontSize: 20,
    marginRight: Spacing.xs,
  },
  teamStandingsTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  teamStandingsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  teamStandingItem: {
    alignItems: 'center',
    minWidth: 100,
  },
  teamAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  teamAvatarText: {
    fontSize: 24,
  },
  teamStandingName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  teamStandingPoints: {
    fontSize: 36,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: colors.primary,
  },
  statLabel: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusMessage: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusMessageIcon: {
    fontSize: 24,
    marginRight: Spacing.sm,
  },
  statusMessageText: {
    flex: 1,
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  emptyTab: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  emptyText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: Typography.md,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  playerDetail: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  positionBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  positionText: {
    color: colors.textOnPrimary,
    fontSize: Typography.xs,
    fontWeight: '600',
  },
  teamCard: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  teamHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  teamName: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  teamPoints: {
    fontSize: Typography.sm,
    color: colors.primary,
    fontWeight: '500',
    marginBottom: Spacing.sm,
  },
  teamPlayers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  teamPlayerName: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  noPlayersText: {
    fontSize: Typography.sm,
    color: colors.textLight,
    fontStyle: 'italic',
  },
  dayCard: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  dayTitle: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: Spacing.md,
  },
  sessionContainer: {
    backgroundColor: colors.backgroundSecondary,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  formatBadge: {
    backgroundColor: Colors.gray200,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  formatBadgeText: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  sessionCourse: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    flex: 1,
  },
  viewMatchesButton: {
    alignSelf: 'flex-end',
  },
  viewMatchesText: {
    fontSize: Typography.sm,
    color: colors.info,
    fontWeight: '500',
  },
  matchLoadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  matchLoadingText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  matchesList: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.cardBackground,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  matchTeams: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  matchTeamName: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: colors.textPrimary,
    flex: 1,
  },
  matchVs: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  matchArrow: {
    fontSize: Typography.md,
    color: colors.primary,
    marginLeft: Spacing.sm,
  },
  roundCard: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  roundHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  roundTitle: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  statusBadgeSmall: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  statusTextSmall: {
    fontSize: Typography.xs,
    fontWeight: '500',
  },
  roundDate: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  roundCourse: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  roundFormat: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 2,
    fontStyle: 'italic',
  },
  roundActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
    flexWrap: 'wrap',
  },
  roundActionBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
  },
  roundActionBtnSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  roundActionBtnText: {
    color: '#fff',
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  roundActionBtnTextSecondary: {
    color: colors.primary,
  },
  handicapTable: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    paddingVertical: Spacing.sm,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  tableRowAlt: {
    backgroundColor: Colors.gray50,
  },
  tableNameCell: {
    width: 120,
    paddingHorizontal: Spacing.sm,
    justifyContent: 'center',
  },
  tableIndexCell: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: colors.borderLight,
  },
  tableCourseCell: {
    width: 90,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    borderLeftWidth: 1,
    borderLeftColor: colors.borderLight,
  },
  tableHeaderText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.white,
    textAlign: 'center',
  },
  tableFormatText: {
    fontSize: 9,
    color: Colors.white,
    opacity: 0.85,
    textAlign: 'center',
    marginTop: 2,
    fontStyle: 'italic',
  },
  tablePlayerName: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  tableTeamName: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 1,
  },
  tableIndexText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.primary,
  },
  tableCourseHcp: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tableTeeLabel: {
    fontSize: 9,
    color: colors.textSecondary,
    marginTop: 1,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  loadingText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: Spacing.sm,
  },
});

/**
 * TournamentDetailsScreen - Displays detailed tournament information with tabs
 */
export default function TournamentDetailsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { tournamentId, tournamentName, initialTab, fromScorecard } = route.params;
  const insets = useSafeAreaInsets();
  const { player } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab || 'overview');
  const [error, setError] = useState(null);
  
  // Data states
  const [tournament, setTournament] = useState(null);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [rounds, setRounds] = useState([]);
  const [teamPoints, setTeamPoints] = useState({}); // { teamId: points }
  const [myTeamId, setMyTeamId] = useState(null); // for scramble_6
  const [roundTeamIds, setRoundTeamIds] = useState({}); // roundId -> teamId[] for scramble_6
  const [hrRoundTeams, setHrRoundTeams] = useState([]); // horse race
  const [hrScores, setHrScores] = useState([]); // horse race
  const [myHrTeamId, setMyHrTeamId] = useState(null); // horse race — current player's team

  // Signup states
  const [mySignup, setMySignup] = useState(null); // null if not signed up
  const [myDecline, setMyDecline] = useState(null); // null if not declined
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState(null);
  const [signups, setSignups] = useState([]); // all active signups for this tournament

  // Check if this is a Team Cup tournament
  const isTeamCupTournament = tournament?.format_subtype === 'team_cup_play';
  const isHorseRace = tournament?.format_subtype === 'horse_race';

  // The Players tab shows the built roster (tournament_players) once it exists;
  // before that, signing up only writes to tournament_signups, so fall back to
  // the signup list so the count reflects who has signed up.
  const signupParticipants = useMemo(
    () =>
      (signups || []).map((s) => ({
        id: s.signup_id,
        player_id: s.player_id,
        player: { id: s.player_id, name: s.player_name },
        paid_in_full: s.paid_in_full,
      })),
    [signups]
  );
  const participants = players.length > 0 ? players : signupParticipants;

  // Check if registration is open and deadline hasn't passed
  const isRegistrationOpen = tournament?.is_registration_open && 
    (!tournament?.registration_deadline || new Date(tournament.registration_deadline) > new Date());

  // Check player's signup + decline status for this tournament
  const checkSignupStatus = useCallback(async (tId) => {
    if (!tId) return;
    try {
      const { data, error } = await supabase
        .from('tournament_signups')
        .select('*')
        .eq('tournament_id', tId)
        .eq('player_id', player?.id)
        .is('withdrawn_at', null)
        .order('signed_up_at', { ascending: false })
        .limit(1)
        .single();
      
      if (error && error.code !== 'PGRST116') {
        console.error('Error checking signup status:', error);
      } else {
        setMySignup(data || null);
      }

      const { data: declineData } = await supabase
        .rpc('get_player_tournament_decline', { p_tournament_id: tId });
      setMyDecline(declineData || null);
    } catch (err) {
      console.error('Error in checkSignupStatus:', err);
    }
  }, [player?.id]);

  // Fetch the full signup list (excludes withdrawn) so the Players count/list
  // reflects sign-ups before an admin builds the roster.
  const fetchSignups = useCallback(async (tId) => {
    if (!tId) return;
    try {
      const { data } = await supabase.rpc('get_tournament_signups', { p_tournament_id: tId });
      setSignups(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching tournament signups:', err);
    }
  }, []);

  // Fetch all tournament data
  const fetchTournamentData = useCallback(async () => {
    try {
      setError(null);
      const tournamentService = serviceFactory.getTournamentService();
      
      // Fetch tournament details
      const { data: tournamentData, error: tournamentError } = 
        await tournamentService.getTournamentById(tournamentId);
      
      if (tournamentError || !tournamentData) {
        setError('Tournament not found');
        return;
      }
      setTournament(tournamentData);

      // Fetch players (built roster) and signups (pre-roster participants)
      const { data: playersData } = await tournamentService.getTournamentPlayers(tournamentId);
      setPlayers(playersData || []);
      await fetchSignups(tournamentId);

      // Fetch teams
      const { data: teamsData } = await tournamentService.getTournamentTeams(tournamentId);
      setTeams(teamsData || []);

      // Fetch team points from tournament_player_points (for Team Cup tournaments)
      if (tournamentData.format_subtype === 'team_cup_play') {
        const { data: pointsData } = await supabase
          .from('tournament_player_points')
          .select('team_id, points')
          .eq('tournament_id', tournamentId);
        
        if (pointsData) {
          const pointsByTeam = {};
          for (const row of pointsData) {
            if (row.team_id) {
              pointsByTeam[row.team_id] = (pointsByTeam[row.team_id] || 0) + (row.points || 0);
            }
          }
          setTeamPoints(pointsByTeam);
        }
      }

      // Fetch schedule (for Team Cup) or rounds (for regular tournaments)
      if (tournamentData.format_subtype === 'team_cup_play') {
        const { data: scheduleData } = await tournamentService.getTournamentSchedule(tournamentId);
        setSchedule(scheduleData || []);
      } else {
        const { data: roundsData } = await tournamentService.getTournamentRounds(tournamentId);
        setRounds(roundsData || []);

        // For scramble_6, fetch round-team assignments and the player's team
        if (tournamentData.scoring_type === 'scramble_6' && roundsData && roundsData.length > 0) {
          const roundIds = roundsData.map(r => r.id);
          const { data: rtRows } = await supabase
            .from('tournament_round_teams')
            .select('round_id, team_id')
            .in('round_id', roundIds);

          const byRound = {};
          for (const row of (rtRows || [])) {
            if (!byRound[row.round_id]) byRound[row.round_id] = [];
            byRound[row.round_id].push(row.team_id);
          }
          setRoundTeamIds(byRound);

          if (player?.id && playersData) {
            const myEntry = playersData.find(p => p.player_id === player.id);
            setMyTeamId(myEntry?.team_id ?? null);
          }
        }

        // For horse race, fetch round teams and scores
        if (tournamentData.format_subtype === 'horse_race' && roundsData && roundsData.length > 0) {
          const roundIds = roundsData.map(r => r.id);
          const [{ data: rtData }, { data: scData }] = await Promise.all([
            supabase
              .from('tournament_round_teams')
              .select('id, round_id, team_id, advanced, advancement_notes, eliminated_at_hole, finishing_position')
              .in('round_id', roundIds),
            supabase
              .from('horse_race_scores')
              .select('id, round_id, team_id, hole_scores, gross_total')
              .in('round_id', roundIds),
          ]);
          setHrRoundTeams(rtData || []);
          setHrScores(scData || []);

          if (player?.id && playersData) {
            const myEntry = playersData.find(p => p.player_id === player.id);
            setMyHrTeamId(myEntry?.team_id ?? null);
          }
        }

        // Check player's signup + decline status
        if (player?.id) {
          await checkSignupStatus(tournamentData.id);
        }
      }

    } catch (err) {
      console.error('Tournament fetch error:', err);
      setError('Failed to load tournament');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tournamentId, checkSignupStatus, fetchSignups, player?.id]);

  // Initial load
  useEffect(() => {
    fetchTournamentData();
  }, [fetchTournamentData]);

  // Update header title
  useEffect(() => {
    if (tournament?.name) {
      navigation.setOptions({ title: tournament.name });
    }
  }, [tournament?.name, navigation]);

  // Handle refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTournamentData();
  }, [fetchTournamentData]);

  // Sign up for tournament
  const handleSignup = async () => {
    if (!player?.id || !tournament?.id) return;
    
    setSignupLoading(true);
    setSignupError(null);
    
    try {
      const { data, error } = await supabase.rpc('sign_up_for_tournament', {
        p_tournament_id: tournament.id
      });
      
      if (error) {
        setSignupError(error.message);
      } else {
        // Refresh signup status + the participants count/list
        await checkSignupStatus(tournament.id);
        await fetchSignups(tournament.id);
      }
    } catch (err) {
      setSignupError(err.message || 'Failed to sign up');
    } finally {
      setSignupLoading(false);
    }
  };

  // Withdraw from tournament
  const handleWithdraw = async () => {
    if (!player?.id || !tournament?.id || !mySignup) return;
    
    setSignupLoading(true);
    setSignupError(null);
    
    try {
      const { error } = await supabase.rpc('withdraw_from_tournament', {
        p_tournament_id: tournament.id
      });
      
      if (error) {
        setSignupError(error.message);
      } else {
        setMySignup(null);
        await fetchSignups(tournament.id);
      }
    } catch (err) {
      setSignupError(err.message || 'Failed to withdraw');
    } finally {
      setSignupLoading(false);
    }
  };

  // Decline tournament
  const handleDecline = async (reason = null) => {
    if (!player?.id || !tournament?.id) return;
    setSignupLoading(true);
    setSignupError(null);
    try {
      const { data, error } = await supabase.rpc('decline_tournament', {
        p_tournament_id: tournament.id,
        p_reason: reason,
      });
      if (error) {
        setSignupError(error.message);
      } else {
        setMyDecline(data);
        setMySignup(null); // decline clears signup
        await fetchSignups(tournament.id);
      }
    } catch (err) {
      setSignupError(err.message || 'Failed to decline');
    } finally {
      setSignupLoading(false);
    }
  };

  // Un-decline (changed mind, back to neutral)
  const handleUndecline = async () => {
    if (!player?.id || !tournament?.id) return;
    setSignupLoading(true);
    setSignupError(null);
    try {
      const { error } = await supabase.rpc('undecline_tournament', {
        p_tournament_id: tournament.id,
      });
      if (error) {
        setSignupError(error.message);
      } else {
        setMyDecline(null);
        await fetchSignups(tournament.id);
      }
    } catch (err) {
      setSignupError(err.message || 'Failed to un-decline');
    } finally {
      setSignupLoading(false);
    }
  };

  // Get available tabs based on tournament data
  const getAvailableTabs = () => {
    const tabs = [{ key: 'overview', label: 'Overview' }];
    if (isHorseRace) {
      tabs.push({ key: 'bracket', label: 'Bracket' });
      if (teams.length > 0) {
        tabs.push({ key: 'teams', label: `Teams (${teams.length})` });
      }
      tabs.push({ key: 'players', label: `Players (${participants.length})` });
    } else if (isTeamCupTournament) {
      tabs.push({ key: 'leaderboard', label: 'Leaderboard' });
      tabs.push({ key: 'players', label: `Players (${participants.length})` });
      if (teams.length > 0) {
        tabs.push({ key: 'teams', label: `Teams (${teams.length})` });
      }
      tabs.push({ key: 'schedule', label: 'Schedule' });
    } else {
      if (rounds.length > 0) {
        tabs.push({ key: 'leaderboard', label: 'Leaderboard' });
        tabs.push({ key: 'rounds', label: `Rounds (${rounds.length})` });
      }
      tabs.push({ key: 'players', label: `Players (${participants.length})` });
      if (teams.length > 0) {
        tabs.push({ key: 'teams', label: `Teams (${teams.length})` });
      }
    }
    return tabs;
  };

  // Render loading state
  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <LoadingSpinner text="Loading tournament..." color={colors.primary} />
      </View>
    );
  }

  // Render error state
  if (error || !tournament) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorText}>{error || 'Tournament not found'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.retryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const computedStatus = tournament.status === 'completed'
    ? 'completed'
    : computeTournamentStatus(tournament.start_date, tournament.end_date);
  const statusConfig = getStatusConfig(computedStatus);
  const availableTabs = getAvailableTabs();

  return (
    <View style={[styles.container, { backgroundColor: colors.backgroundSecondary }]}>
      {/* Draft entry — only for draft-format tournaments */}
      {tournament.uses_draft && (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('TournamentDraft', { tournamentId, tournamentName: tournament.name })}
          style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
            backgroundColor: colors.primary, paddingVertical: 12, marginHorizontal: Spacing.md,
            marginTop: Spacing.sm, borderRadius: 10,
          }}
        >
          <Text style={{ fontSize: 16 }}>🏌️</Text>
          <Text style={{ color: colors.white, fontWeight: '700', fontSize: Typography.md }}>Open Draft Board</Text>
        </TouchableOpacity>
      )}

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}
        >
          {availableTabs.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Tab Content */}
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {activeTab === 'overview' && (
          <OverviewTab
            tournament={tournament}
            players={participants}
            teams={teams}
            teamPoints={teamPoints}
            rounds={rounds}
            navigation={navigation}
            currentPlayerId={player?.id}
            onSwitchToLeaderboard={() => setActiveTab('leaderboard')}
            isRegistrationOpen={isRegistrationOpen}
            mySignup={mySignup}
            myDecline={myDecline}
            signupLoading={signupLoading}
            signupError={signupError}
            onSignup={handleSignup}
            onWithdraw={handleWithdraw}
            onDecline={handleDecline}
            onUndecline={handleUndecline}
            myHrTeamId={myHrTeamId}
            hrRoundTeams={hrRoundTeams}
            hrScores={hrScores}
            onSwitchToBracket={() => setActiveTab('bracket')}
          />
        )}
        {activeTab === 'leaderboard' && (
          <LeaderboardTab
            tournament={tournament}
            players={players}
            teams={teams}
            rounds={rounds}
            currentPlayerId={player?.id}
            navigation={navigation}
            fromScorecard={fromScorecard}
          />
        )}
        {activeTab === 'players' && (
          <PlayersTab players={participants} teams={teams} tournament={tournament} schedule={schedule} />
        )}
        {activeTab === 'teams' && (
          <TeamsTab teams={teams} players={players} tournament={tournament} teamPoints={teamPoints} hrRoundTeams={hrRoundTeams} rounds={rounds} />
        )}
        {activeTab === 'schedule' && (
          <ScheduleTab schedule={schedule} teams={teams} players={players} navigation={navigation} tournament={tournament} />
        )}
        {activeTab === 'bracket' && (
          <HorseRaceBracketTab
            rounds={rounds}
            teams={teams}
            roundTeams={hrRoundTeams}
            scores={hrScores}
            myTeamId={myHrTeamId}
          />
        )}
        {activeTab === 'rounds' && (
          <RoundsTab
            rounds={rounds}
            tournament={tournament}
            navigation={navigation}
            myTeamId={myTeamId}
            roundTeamIds={roundTeamIds}
            onLeaderboardPress={() => setActiveTab('leaderboard')}
            currentPlayerId={player?.id}
          />
        )}
      </ScrollView>
    </View>
  );
}

// Leaderboard Tab Component
function LeaderboardTab({ tournament, players, teams, rounds, currentPlayerId, navigation, fromScorecard }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
      {/* Shown only when the user arrived here from their group scorecard —
          returns to that exact scorecard (preserving in-progress scores). */}
      {fromScorecard && navigation?.canGoBack?.() && (
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}
          accessibilityRole="button"
          accessibilityLabel="Back to scorecard"
        >
          <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 14 }}>← Back to Scorecard</Text>
        </TouchableOpacity>
      )}
      <TournamentLeaderboard
        tournament={tournament}
        players={players}
        teams={teams}
        rounds={rounds}
        currentPlayerId={currentPlayerId}
      />
    </View>
  );
}

// Overview Tab Component
/**
 * Score-entry shortcut card shown on the Overview tab once the tournament has started.
 * Lists every non-completed round and offers a one-tap path to the player's
 * playing-group scorecard (only for scoring formats that route through it).
 */
function ScoreEntryCard({ tournament, rounds, currentPlayerId, navigation, onSwitchToLeaderboard }) {
  const { colors } = useTheme();
  const { isAdmin, adminModeEnabled } = useAuth();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // A session is view-only until its date; admins in admin mode are exempt.
  const isLocked = (round) => !!round?.date && !(isAdmin && adminModeEnabled) &&
    new Date().toLocaleDateString('en-CA') < String(round.date).slice(0, 10);

  // A round's own scoring_type override (e.g. an individual practice round
  // nested in a team tournament) takes precedence over the tournament's —
  // mirrors @saps-golf/core effectiveScoringType (mobile doesn't link core).
  const effectiveRoundScoringType = (round) => {
    const override = round?.scoring_type;
    return (override && String(override).trim() !== '' ? override : tournament?.scoring_type) ?? null;
  };
  const isPlayingGroupType = (scoringType) => !!scoringType && !SCRAMBLE_TEAM_TYPES.has(scoringType);

  const enterableRounds = rounds.filter((r) =>
    r.status !== 'completed' && isPlayingGroupType(effectiveRoundScoringType(r))
  );
  if (enterableRounds.length === 0) return null;

  const handleEnter = async (round) => {
    if (!currentPlayerId || !navigation) return;
    try {
      const { data: groups } = await supabase
        .from('tournament_playing_group_players')
        .select('group_id, tournament_playing_groups(tee_time)')
        .eq('player_id', currentPlayerId)
        .eq('round_id', round.id);
      if (groups?.length > 0) {
        navigation.navigate('PlayingGroupScorecard', {
          groupId: groups[0].group_id,
          tournamentName: tournament.name,
          roundName: round.name || `Round ${round.round_number}`,
          teeTime: groups[0].tournament_playing_groups?.tee_time ?? null,
        });
      } else {
        Alert.alert('Not Assigned', 'You have not been assigned to a playing group for this round yet.');
      }
    } catch {
      Alert.alert('Error', 'Failed to find your playing group.');
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderLeftWidth: 4, borderLeftColor: colors.primary }]}>
      <Text style={[styles.cardTitle, { marginBottom: Spacing.sm }]}>Enter Score</Text>
      {enterableRounds.map((round) => {
        const label = round.name || `Round ${round.round_number}`;
        const cfg = getStatusConfig(round.status);
        return (
          <View key={round.id} style={{ marginBottom: Spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1 }}>
                <Text style={{ fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary }}>{label}</Text>
                <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.sm, backgroundColor: cfg.bgColor }}>
                  <Text style={{ fontSize: Typography.xs, fontWeight: '600', color: cfg.color }}>{cfg.label}</Text>
                </View>
              </View>
              {round.date && (
                <Text style={{ fontSize: Typography.xs, color: colors.textSecondary }}>{formatDateLocal(round.date)}</Text>
              )}
            </View>
            {(() => {
              const roundType = effectiveRoundScoringType(round);
              const formatLabel = ScoringTypeLabels[roundType];
              const isOverride = round?.scoring_type && String(round.scoring_type).trim() !== '' && round.scoring_type !== tournament?.scoring_type;
              if (!formatLabel || !isOverride) return null;
              return (
                <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.xs }}>
                  Format: {formatLabel}
                </Text>
              );
            })()}
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <TouchableOpacity
                onPress={() => handleEnter(round)}
                style={{ flex: 1, backgroundColor: colors.primary, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, alignItems: 'center' }}
              >
                <Text style={{ color: colors.textOnPrimary, fontWeight: '700' }}>
                  {isLocked(round) ? '👁 View Scorecard' : '⛳ Enter Score'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSwitchToLeaderboard?.()}
                style={{ flex: 1, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: colors.primary, alignItems: 'center' }}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>🏆 Leaderboard</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function OverviewTab({
  tournament,
  players,
  teams,
  teamPoints = {},
  rounds = [],
  navigation,
  currentPlayerId,
  onSwitchToLeaderboard,
  isRegistrationOpen,
  mySignup,
  myDecline,
  signupLoading,
  signupError,
  onSignup,
  onWithdraw,
  onDecline,
  onUndecline,
  myHrTeamId = null,
  hrRoundTeams = [],
  hrScores = [],
  onSwitchToBracket,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const computedStatus = tournament.status === 'completed'
    ? 'completed'
    : computeTournamentStatus(tournament.start_date, tournament.end_date);
  const statusConfig = getStatusConfig(computedStatus);
  const isTeamCup = tournament.format_subtype === 'team_cup_play';
  const isHorseRace = tournament.format_subtype === 'horse_race';

  // Derive "My Team" summary for horse race
  const myHrSummary = useMemo(() => {
    if (!isHorseRace || !myHrTeamId) return null;
    const team = teams.find(t => t.id === myHrTeamId);
    if (!team) return null;

    // Build round lookup so we can sort by session
    const roundsById = {};
    for (const r of rounds) roundsById[r.id] = r;

    const myEntries = hrRoundTeams
      .filter(rt => rt.team_id === myHrTeamId)
      .sort((a, b) => {
        const sA = roundsById[a.round_id]?.session_number ?? 0;
        const sB = roundsById[b.round_id]?.session_number ?? 0;
        return sB - sA; // most recent session first
      });

    if (!myEntries.length) return { team, status: 'Pending', statusColor: colors.textSecondary, session: null };

    const latest = myEntries[0];
    const round = roundsById[latest.round_id];
    const score = hrScores.find(s => s.round_id === latest.round_id && s.team_id === myHrTeamId);
    const { label: status, color: statusColor } = hrStatusBadge(latest, colors);

    return { team, status, statusColor, session: round?.session_number, gross: score?.gross_total ?? null };
  }, [isHorseRace, myHrTeamId, teams, rounds, hrRoundTeams, hrScores, colors]);

  // Sort teams by points (descending)
  const sortedTeams = [...teams].sort((a, b) =>
    (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)
  );

  return (
    <View>
      {/* My Team card for Horse Race */}
      {myHrSummary && (
        <View style={[styles.card, { backgroundColor: colors.cardBackground, borderLeftWidth: 4, borderLeftColor: colors.primary }]}>
          <Text style={[styles.cardTitle, { marginBottom: Spacing.xs }]}>My Team</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: Typography.lg, fontWeight: '700', color: colors.textPrimary, flex: 1 }}>
              {myHrSummary.team.name}
            </Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: Typography.md, fontWeight: '700', color: myHrSummary.statusColor }}>
                {myHrSummary.status}
              </Text>
              {myHrSummary.session != null && (
                <Text style={{ fontSize: Typography.xs, color: colors.textSecondary }}>Session {myHrSummary.session}</Text>
              )}
            </View>
          </View>
          {myHrSummary.gross != null && (
            <Text style={{ fontSize: Typography.sm, color: colors.textSecondary, marginTop: 4 }}>
              Score: {myHrSummary.gross}
            </Text>
          )}
          <TouchableOpacity
            onPress={onSwitchToBracket}
            style={{ marginTop: Spacing.sm, alignSelf: 'flex-start' }}
          >
            <Text style={{ fontSize: Typography.sm, color: colors.primary, fontWeight: '600' }}>View full bracket →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Team Standings for Team Cup tournaments */}
      {isTeamCup && teams.length === 2 && (
        <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
          <View style={styles.teamStandingsHeader}>
            <Text style={styles.teamStandingsIcon}>🏆</Text>
            <Text style={styles.teamStandingsTitle}>Team Standings</Text>
          </View>
          <View style={styles.teamStandingsRow}>
            {sortedTeams.map((team, idx) => (
              <View key={team.id} style={styles.teamStandingItem}>
                {(() => {
                  // Use team color from database when available, fallback to home/away theme colors
                  const baseColor = team.color
                    ? team.color
                    : (idx === 0 ? Colors.teamHome : Colors.teamAway);
                  const lightColor = lightenColor(baseColor) || (idx === 0 ? Colors.teamHomeLight : Colors.teamAwayLight);
                  const textColor = baseColor;

                  return (
                    <>
                      <View
                        style={[
                          styles.teamAvatar,
                          { backgroundColor: lightColor, borderColor: baseColor, borderWidth: 2 },
                        ]}
                      >
                        <Text style={styles.teamAvatarText}>👥</Text>
                      </View>
                      <Text style={[styles.teamStandingName, { color: textColor }]}>{team.name}</Text>
                      <Text
                        style={[
                          styles.teamStandingPoints,
                          { color: textColor },
                        ]}
                      >
                        {teamPoints[team.id] || 0}
                      </Text>
                    </>
                  );
                })()}
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Description */}
      {tournament.description && (
        <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
          <Text style={styles.cardTitle}>About</Text>
          <Text style={styles.cardText}>{tournament.description}</Text>
        </View>
      )}

      {/* Quick Stats */}
      <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
        <Text style={styles.cardTitle}>Quick Stats</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{players.length}</Text>
            <Text style={styles.statLabel}>Players</Text>
          </View>
          {teams.length > 0 && (
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{teams.length}</Text>
              <Text style={styles.statLabel}>Teams</Text>
            </View>
          )}
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: statusConfig.color }]}>
              {statusConfig.label}
            </Text>
            <Text style={styles.statLabel}>Status</Text>
          </View>
        </View>
      </View>

      {/* Score-entry shortcut — show once the tournament has started, for any round
          that the signed-in player has been assigned to a playing group for. */}
      {computedStatus !== 'scheduled' && currentPlayerId && rounds.length > 0 && (
        <ScoreEntryCard
          tournament={tournament}
          rounds={rounds}
          currentPlayerId={currentPlayerId}
          navigation={navigation}
          onSwitchToLeaderboard={onSwitchToLeaderboard}
        />
      )}

      {/* Registration / Decline UI — only relevant before the tournament starts. */}
      {computedStatus === 'scheduled' && (tournament.is_registration_open || mySignup || myDecline) && (
        <View style={[styles.card, {
          backgroundColor: mySignup
            ? Colors.successLight
            : myDecline
            ? colors.backgroundSecondary
            : colors.cardBackground,
        }]}>
          {mySignup ? (
            // ── Signed up ──
            <View>
              <View style={styles.statusMessage}>
                <Text style={[styles.statusMessageIcon, { color: colors.success }]}>✓</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statusMessageText, { color: colors.success, fontWeight: '600' }]}>
                    You're signed up!
                  </Text>
                  <Text style={{ fontSize: Typography.xs, color: colors.success, marginTop: 2 }}>
                    Signed up on {formatDateLocal(mySignup.signed_up_at)}
                  </Text>
                  {mySignup.payment_status && (
                    <Text style={{ fontSize: Typography.xs, color: colors.success }}>
                      Payment: {mySignup.payment_status}
                    </Text>
                  )}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md }}>
                <TouchableOpacity
                  onPress={onWithdraw}
                  disabled={signupLoading}
                  style={{ flex: 1, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: colors.error, alignItems: 'center' }}
                >
                  {signupLoading ? (
                    <ActivityIndicator size="small" color={colors.error} />
                  ) : (
                    <Text style={{ color: colors.error, fontWeight: '600' }}>Withdraw</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => onDecline()}
                  disabled={signupLoading}
                  style={{ flex: 1, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: colors.textSecondary, alignItems: 'center' }}
                >
                  {signupLoading ? (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  ) : (
                    <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Can't Make It</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : myDecline ? (
            // ── Declined ──
            <View>
              <View style={styles.statusMessage}>
                <Text style={[styles.statusMessageIcon, { color: colors.textSecondary }]}>✕</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statusMessageText, { color: colors.textSecondary, fontWeight: '600' }]}>
                    You've declined this tournament
                  </Text>
                  {myDecline.reason ? (
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                      Reason: {myDecline.reason}
                    </Text>
                  ) : null}
                </View>
              </View>
              {isRegistrationOpen && (
                <TouchableOpacity
                  onPress={onUndecline}
                  disabled={signupLoading}
                  style={{ marginTop: Spacing.md, padding: Spacing.md, borderRadius: BorderRadius.md, backgroundColor: colors.primary, alignItems: 'center' }}
                >
                  {signupLoading ? (
                    <ActivityIndicator size="small" color={colors.textOnPrimary} />
                  ) : (
                    <Text style={{ color: colors.textOnPrimary, fontWeight: '700' }}>Changed My Mind — Sign Up</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          ) : isRegistrationOpen ? (
            // ── Neutral, registration open ──
            <View>
              <View style={styles.statusMessage}>
                <Text style={[styles.statusMessageIcon, { color: colors.primary }]}>📝</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statusMessageText, { color: colors.textPrimary, fontWeight: '600' }]}>
                    Registration Open
                  </Text>
                  {tournament.registration_deadline && (
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                      Sign up by {formatDateLocal(tournament.registration_deadline)}
                    </Text>
                  )}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md }}>
                <TouchableOpacity
                  onPress={onSignup}
                  disabled={signupLoading}
                  style={{ flex: 2, padding: Spacing.md, borderRadius: BorderRadius.md, backgroundColor: colors.success, alignItems: 'center' }}
                >
                  {signupLoading ? (
                    <ActivityIndicator size="small" color={colors.textOnPrimary} />
                  ) : (
                    <Text style={{ color: colors.textOnPrimary, fontWeight: '700', fontSize: Typography.md }}>Sign Up</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => onDecline()}
                  disabled={signupLoading}
                  style={{ flex: 1, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: colors.textSecondary, alignItems: 'center' }}
                >
                  <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Can't Make It</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            // ── Registration closed ──
            <View style={styles.statusMessage}>
              <Text style={[styles.statusMessageIcon, { color: Colors.gray }]}>🔒</Text>
              <Text style={[styles.statusMessageText, { color: Colors.gray }]}>Registration closed</Text>
            </View>
          )}

          {signupError && (
            <Text style={{ color: colors.error, fontSize: Typography.sm, marginTop: Spacing.sm, textAlign: 'center' }}>
              {signupError}
            </Text>
          )}
        </View>
      )}

      {/* Status Message */}
      <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
        {computedStatus === 'scheduled' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>📅</Text>
            <Text style={styles.statusMessageText}>
              This tournament is scheduled to start on {formatDateLocal(tournament.start_date)}.
            </Text>
          </View>
        )}
        {computedStatus === 'in_progress' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>⛳</Text>
            <Text style={styles.statusMessageText}>
              Tournament is currently in progress. Check the schedule for match details.
            </Text>
          </View>
        )}
        {computedStatus === 'completed' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>🏆</Text>
            <Text style={styles.statusMessageText}>
              This tournament has been completed.
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

// Format match format for display
const formatMatchFormat = (format) => {
  if (!format) return '';
  const formatMap = {
    'singles': 'Singles',
    'best_ball': 'Best Ball',
    'fourball': 'Best Ball',
    'shamble': 'Shamble',
    'scramble': 'Scramble',
    'foursomes': 'Foursomes',
    'alternate_shot': 'Alt Shot',
  };
  return formatMap[format.toLowerCase()] || format;
};

// Get format multiplier for handicap calculation
const getFormatMultiplier = (matchFormat) => {
  switch ((matchFormat || '').toLowerCase()) {
    case 'shamble':
      return 0.75;
    case 'best_ball':
    case 'fourball':
      return 0.85;
    case 'scramble':
      return 0.35;
    case 'singles':
    case 'individual':
    default:
      return 1.0;
  }
};

// Calculate course handicap using USGA formula.
// SAPS 9-hole player indexes are always doubled here. Previously gated on
// matchFormat being best_ball/shamble/scramble — missed singles/fourball/
// foursomes/individual, which are also 18-hole session formats.
const calculateCourseHandicap = (indexOverride, multiplier, slope, rating, par = 72) => {
  if (indexOverride == null || slope == null || rating == null) return null;
  const adjustedIndex = indexOverride * 2 * multiplier;
  return Math.round((adjustedIndex * slope) / 113 + (rating - par));
};

// Players Tab Component with Course Handicap Projection Table
function PlayersTab({ players, teams, tournament, schedule }) {
  const { colors } = useTheme();
  const { getPhotoUrl } = usePlayerPhotos();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [sessionData, setSessionData] = useState([]); // [{ sessionId, courseName, courseId, matchFormat, multiplier }]
  const [playerTeeData, setPlayerTeeData] = useState({}); // { playerId: { courseId: { tee_name, tee_slope, tee_rating, par_total } } }
  const [loading, setLoading] = useState(true);

  // Get session info and player tee assignments from session matches
  useEffect(() => {
    const loadProjectionData = async () => {
      setLoading(true);
      try {
        // Build session info from schedule
        const sessions = [];
        const courseIds = new Set();
        const sessionIds = [];

        schedule?.forEach(day => {
          // Course can be on day level or session level
          const dayCourseId = day.course_id;
          
          day.sessions?.forEach(session => {
            // Use session course_id, fall back to day course_id
            const courseId = session.course_id || dayCourseId;
            
            if (courseId) {
              courseIds.add(courseId);
              sessionIds.push(session.id);
              sessions.push({
                sessionId: session.id,
                courseId: courseId,
                matchFormat: session.match_format || session.format,
                multiplier: getFormatMultiplier(session.match_format || session.format),
                dayNumber: day.day_number,
                sessionNumber: session.session_number,
                sessionName: session.name,
              });
            }
          });
        });

        if (courseIds.size === 0) {
          setLoading(false);
          return;
        }

        // Fetch course names
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('id, name')
          .in('id', Array.from(courseIds));

        if (coursesError) {
          console.error('Error fetching courses:', coursesError);
          setError('Failed to load course information. Pull down to retry.');
          setLoading(false);
          return;
        }

        const courseIdToName = {};
        coursesData?.forEach(c => {
          courseIdToName[c.id] = c.name;
        });

        // Add course names to sessions
        const sessionsWithNames = sessions.map(s => ({
          ...s,
          courseName: courseIdToName[s.courseId] || 'Unknown',
        }));
        setSessionData(sessionsWithNames);

        // Fetch session matches to get player tee assignments from metadata
        const { data: matchesData, error: matchesError } = await supabase
          .from('tournament_session_matches')
          .select('id, tournament_session_id, metadata')
          .in('tournament_session_id', sessionIds);

        if (matchesError) {
          console.error('Error fetching session matches:', matchesError);
          setError('Failed to load match data. Pull down to retry.');
          setLoading(false);
          return;
        }

        // Build session ID to course ID map
        const sessionToCourse = {};
        sessions.forEach(s => {
          sessionToCourse[s.sessionId] = s.courseId;
        });

        // Fetch tees for all courses using RPC
        const { data: teesData, error: teesError } = await supabase
          .rpc('get_tees_by_course_ids', { p_course_ids: Array.from(courseIds) });

        if (teesError) {
          console.error('Error fetching tees:', teesError);
        }

        // Build tee lookup: { teeId: teeData }
        const teeLookup = {};
        teesData?.forEach(tee => {
          teeLookup[tee.id] = tee;
        });
        // Extract player tee assignments from match metadata
        // { playerId: { courseId: { tee_name, tee_slope, tee_rating, par_total } } }
        const playerTees = {};

        matchesData?.forEach(match => {
          const courseId = sessionToCourse[match.tournament_session_id];
          const metadata = match.metadata || {};
          
          // Process home and away players
          const allPlayers = [
            ...(metadata.home_players || []),
            ...(metadata.away_players || []),
          ];

          allPlayers.forEach(p => {
            const playerId = p.player_id;
            if (!playerId) return;

            if (!playerTees[playerId]) {
              playerTees[playerId] = {};
            }

            // Only set if not already set for this course
            if (!playerTees[playerId][courseId]) {
              // Get tee data - prefer fresh data from tees table if we have tee_id
              let teeData;
              
              if (p.tee_id && teeLookup[p.tee_id]) {
                // Use fresh tee data from RPC
                const freshTee = teeLookup[p.tee_id];
                teeData = {
                  tee_name: freshTee.name,
                  tee_slope: freshTee.slope,
                  tee_rating: Number(freshTee.rating),
                  par_total: freshTee.par_total || 72,
                };
              } else {
                // Fall back to metadata snapshot
                teeData = {
                  tee_name: p.tee_name,
                  tee_slope: p.tee_slope,
                  tee_rating: p.tee_rating,
                  par_total: 72,
                };
              }

              playerTees[playerId][courseId] = teeData;
            }
          });
        });

        setPlayerTeeData(playerTees);
      } catch (error) {
        console.error('Error loading projection data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadProjectionData();
  }, [tournament, schedule]);

  if (players.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>👥</Text>
        <Text style={styles.emptyText}>No players registered yet</Text>
      </View>
    );
  }

  return (
    <View>
      {/* Handicap Projection Table */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Loading projection data...</Text>
        </View>
      ) : sessionData.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={styles.handicapTable}>
            {/* Header Row */}
            <View style={styles.tableHeaderRow}>
              <View style={styles.tableNameCell}>
                <Text style={styles.tableHeaderText}>Player</Text>
              </View>
              <View style={styles.tableIndexCell}>
                <Text style={styles.tableHeaderText}>Index</Text>
              </View>
              {sessionData.map((session, idx) => (
                <View key={`${session.courseId}-${idx}`} style={styles.tableCourseCell}>
                  <Text style={styles.tableHeaderText} numberOfLines={2}>
                    {session.courseName.replace(' Golf Course', '').replace(' Course', '')}
                  </Text>
                  {session.matchFormat && (
                    <Text style={styles.tableFormatText}>
                      {formatMatchFormat(session.matchFormat)}
                    </Text>
                  )}
                </View>
              ))}
            </View>

            {/* Player Rows */}
            {players.map((tp, idx) => {
              const playerTeam = teams.find(t => t.id === tp.team_id);
              const indexOverride = tp.index_override ?? tp.player?.index ?? 0;
              const playerId = tp.player_id || tp.player?.id;
              const playerTees = playerTeeData[playerId] || {};

              return (
                <View 
                  key={tp.id} 
                  style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}
                >
                  <View style={[styles.tableNameCell, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                    <PlayerAvatar name={tp.player?.name} photoUrl={getPhotoUrl(playerId)} size={22} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tablePlayerName} numberOfLines={1}>
                        {tp.player?.name || 'Unknown'}
                      </Text>
                      {playerTeam && (
                        <Text style={styles.tableTeamName} numberOfLines={1}>
                          {playerTeam.name}
                        </Text>
                      )}
                    </View>
                  </View>
                  <View style={styles.tableIndexCell}>
                    <Text style={styles.tableIndexText}>
                      {indexOverride?.toFixed(1) || '-'}
                    </Text>
                  </View>
                  {sessionData.map((session, sIdx) => {
                    const teeData = playerTees[session.courseId];
                    // Calculate projected course handicap
                    const projectedHcp = calculateCourseHandicap(
                      indexOverride,
                      session.multiplier,
                      teeData?.tee_slope,
                      teeData?.tee_rating,
                      teeData?.par_total || 72
                    );
                    const teeName = teeData?.tee_name;

                    return (
                      <View key={`${session.courseId}-${sIdx}`} style={styles.tableCourseCell}>
                        <Text style={styles.tableCourseHcp}>
                          {projectedHcp !== null ? projectedHcp : '-'}
                        </Text>
                        {teeName && (
                          <Text style={styles.tableTeeLabel}>{teeName}</Text>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        // Fallback to simple list if no course data
        <View>
          {players.map((tp) => {
            const playerTeam = teams.find(t => t.id === tp.team_id);
            return (
              <View key={tp.id} style={[styles.playerRow, { backgroundColor: colors.cardBackground }]}>
                <PlayerAvatar
                  name={tp.player?.name}
                  photoUrl={getPhotoUrl(tp.player_id || tp.player?.id)}
                  size={32}
                  style={{ marginRight: 10 }}
                />
                <View style={styles.playerInfo}>
                  <Text style={styles.playerName}>{formatPlayerName(tp.player) || 'Unknown Player'}</Text>
                  <Text style={styles.playerDetail}>
                    HCP: {tp.index_override?.toFixed(1) || tp.player?.index?.toFixed(1) || 'N/A'}
                    {playerTeam && ` • ${playerTeam.name}`}
                  </Text>
                </View>
                {tp.position && (
                  <View style={styles.positionBadge}>
                    <Text style={styles.positionText}>#{tp.position}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

// Teams Tab Component
function TeamsTab({ teams, players, tournament, teamPoints = {}, hrRoundTeams = [], rounds = [] }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isHorseRace = tournament?.format_subtype === 'horse_race';

  // For horse race: derive each team's most recent status
  const hrTeamStatus = useMemo(() => {
    if (!isHorseRace) return {};
    const roundsById = {};
    for (const r of rounds) roundsById[r.id] = r;
    const map = {};
    for (const rt of hrRoundTeams) {
      const session = roundsById[rt.round_id]?.session_number ?? 0;
      if (!map[rt.team_id] || session > (roundsById[map[rt.team_id].round_id]?.session_number ?? 0)) {
        map[rt.team_id] = rt;
      }
    }
    return map;
  }, [isHorseRace, hrRoundTeams, rounds]);

  if (teams.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>🛡️</Text>
        <Text style={styles.emptyText}>No teams in this tournament</Text>
      </View>
    );
  }

  // Sort: for horse race, alive teams first then by session desc; otherwise by points
  const sortedTeams = isHorseRace
    ? [...teams].sort((a, b) => {
        const rtA = hrTeamStatus[a.id];
        const rtB = hrTeamStatus[b.id];
        const elimA = rtA?.advanced === false || rtA?.eliminated_at_hole != null;
        const elimB = rtB?.advanced === false || rtB?.eliminated_at_hole != null;
        if (elimA !== elimB) return elimA ? 1 : -1;
        return 0;
      })
    : [...teams].sort((a, b) => (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0));

  return (
    <View>
      {sortedTeams.map((team) => {
        const teamPlayers = players.filter(p => p.team_id === team.id || p.ghost_for_team_id === team.id);
        const hrStatus = isHorseRace ? hrTeamStatus[team.id] : null;

        return (
          <View key={team.id} style={[styles.teamCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.teamHeader}>
              <Text style={styles.teamName}>{team.name}</Text>
              {isHorseRace && hrStatus ? (
                (() => {
                  const { label, color } = hrStatusBadge(hrStatus, colors);
                  return (
                    <Text style={{ fontSize: Typography.sm, fontWeight: '600', color }}>{label}</Text>
                  );
                })()
              ) : (
                team.position && (
                  <View style={styles.positionBadge}>
                    <Text style={styles.positionText}>#{team.position}</Text>
                  </View>
                )
              )}
            </View>
            {!isHorseRace && (
              <Text style={styles.teamPoints}>{teamPoints[team.id] || 0} points</Text>
            )}
            <View style={styles.teamPlayers}>
              {teamPlayers.length > 0 ? (
                teamPlayers.map((tp, idx) => (
                  <Text key={tp.id} style={styles.teamPlayerName}>
                    {tp.player?.name || 'Unknown'}
                    {idx < teamPlayers.length - 1 ? ', ' : ''}
                  </Text>
                ))
              ) : (
                <Text style={styles.noPlayersText}>No players assigned</Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Schedule Tab Component (for Team Cup tournaments)
function ScheduleTab({ schedule, teams, players, navigation, tournament }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [sessionMatches, setSessionMatches] = React.useState({});
  const [loadingMatches, setLoadingMatches] = React.useState({});
  const [matchErrors, setMatchErrors] = React.useState({});

  // Load matches for a session
  const loadSessionMatches = async (sessionId) => {
    if (sessionMatches[sessionId] || loadingMatches[sessionId]) return;

    setLoadingMatches(prev => ({ ...prev, [sessionId]: true }));
    setMatchErrors(prev => ({ ...prev, [sessionId]: null }));
    try {
      const tournamentService = serviceFactory.getTournamentService();
      const { data } = await tournamentService.getSessionMatches(sessionId);
      setSessionMatches(prev => ({ ...prev, [sessionId]: data || [] }));
    } catch (err) {
      console.error('Error loading session matches:', err);
      setMatchErrors(prev => ({ ...prev, [sessionId]: 'Failed to load matches' }));
    } finally {
      setLoadingMatches(prev => ({ ...prev, [sessionId]: false }));
    }
  };

  // Get team name by ID (fallback)
  const getTeamName = (teamId) => {
    const team = teams.find(t => t.id === teamId);
    return team?.name || 'Unknown Team';
  };

  // Get player name - check metadata first, then look up from players list
  const getPlayerName = (playerMeta) => {
    // First check if name is directly in metadata
    if (playerMeta.name) return playerMeta.name;
    if (playerMeta.player_name) return playerMeta.player_name;
    
    // Look up from players list using player_id or tournament_player_id
    const playerId = playerMeta.player_id;
    const tournamentPlayerId = playerMeta.tournament_player_id;
    
    if (playerId) {
      const tp = players.find(p => p.player_id === playerId);
      if (tp?.player?.name) return tp.player.name;
    }
    
    if (tournamentPlayerId) {
      const tp = players.find(p => p.id === tournamentPlayerId);
      if (tp?.player?.name) return tp.player.name;
    }
    
    return null;
  };

  // Get display name for a match side - prefer player names over team names
  const getMatchDisplayName = (match, isHome) => {
    const metadata = match.metadata || {};
    const playersList = isHome ? metadata.home_players : metadata.away_players;
    
    // If we have players in metadata, show their names
    if (playersList && playersList.length > 0) {
      if (playersList.length === 1) {
        const playerName = getPlayerName(playersList[0]);
        return playerName || getTeamName(isHome ? match.home_team_id : match.away_team_id);
      } else {
        // Multiple players - show first names joined with &
        const names = playersList.map(p => {
          const fullName = getPlayerName(p);
          if (!fullName) return null;
          return fullName.split(' ')[0];
        }).filter(Boolean);
        
        if (names.length > 0) {
          return names.join(' & ');
        }
      }
    }
    
    // Fallback to team name
    const teamId = isHome ? match.home_team_id : match.away_team_id;
    return getTeamName(teamId);
  };

  if (schedule.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>📅</Text>
        <Text style={styles.emptyText}>No schedule configured yet</Text>
      </View>
    );
  }

  return (
    <View>
      {schedule.map((day) => (
        <View key={day.id} style={[styles.dayCard, { backgroundColor: colors.cardBackground }]}>
          <Text style={styles.dayTitle}>
            {day.date ? formatDateWithWeekday(day.date) : `Day ${day.day_number}`}
          </Text>
          
          {(day.sessions || []).map((session) => {
            const matches = sessionMatches[session.id] || [];
            const isLoading = loadingMatches[session.id];
            const matchError = matchErrors[session.id];
            const isExpanded = matches.length > 0 || isLoading || !!matchError;
            const formatLabel = MatchFormatLabels[session.match_format] || session.match_format;
            // Get course name - session course overrides day course overrides tournament course
            const courseName = session.course?.name || day.course?.name || tournament.course?.name;

            return (
              <View key={session.id} style={styles.sessionContainer}>
                <View style={styles.sessionHeader}>
                  <View style={styles.formatBadge}>
                    <Text style={styles.formatBadgeText}>{formatLabel}</Text>
                  </View>
                  {courseName && (
                    <Text style={styles.sessionCourse}>{courseName}</Text>
                  )}
                </View>
                
                {/* Load/Show Matches Button */}
                {!isExpanded && (
                  <TouchableOpacity 
                    style={styles.viewMatchesButton}
                    onPress={() => loadSessionMatches(session.id)}
                  >
                    <Text style={styles.viewMatchesText}>View Matches →</Text>
                  </TouchableOpacity>
                )}

                {/* Loading indicator */}
                {isLoading && (
                  <View style={styles.matchLoadingContainer}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.matchLoadingText}>Loading matches...</Text>
                  </View>
                )}

                {/* Match load error */}
                {matchError && !isLoading && (
                  <TouchableOpacity
                    style={styles.viewMatchesButton}
                    onPress={() => {
                      setSessionMatches(prev => { const n = { ...prev }; delete n[session.id]; return n; });
                      loadSessionMatches(session.id);
                    }}
                  >
                    <Text style={[styles.viewMatchesText, { color: colors.error || '#c0392b' }]}>
                      ⚠️ {matchError} — Tap to retry
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Matches list */}
                {matches.length > 0 && (
                  <View style={styles.matchesList}>
                    {matches.map((match, idx) => (
                      <TouchableOpacity
                        key={match.id}
                        style={[styles.matchRow, { backgroundColor: colors.cardBackground }]}
                        onPress={() => {
                          navigation.navigate('TournamentScorecard', {
                            sessionMatchId: match.id,
                            tournamentId: tournament.id,
                            tournamentName: tournament.name,
                          });
                        }}
                      >
                        <View style={styles.matchTeams}>
                          <Text style={styles.matchTeamName} numberOfLines={1}>
                            {getMatchDisplayName(match, true)}
                          </Text>
                          <Text style={styles.matchVs}>vs</Text>
                          <Text style={styles.matchTeamName} numberOfLines={1}>
                            {getMatchDisplayName(match, false)}
                          </Text>
                        </View>
                        <Text style={styles.matchArrow}>→</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// Returns English ordinal: 1 → "1st", 2 → "2nd", etc.
function hrOrdinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Derives the most meaningful status label + color for a round-team entry.
function hrStatusBadge(rt, colors) {
  if (rt.finishing_position != null) {
    return { label: hrOrdinal(rt.finishing_position), color: colors.success };
  }
  if (rt.eliminated_at_hole != null) {
    return { label: `Out H${rt.eliminated_at_hole}`, color: colors.textSecondary };
  }
  if (rt.advanced === true) return { label: 'Advanced', color: colors.success };
  if (rt.advanced === false) return { label: 'Eliminated', color: colors.textSecondary };
  return { label: 'Pending', color: colors.textSecondary };
}

// Horse Race Bracket Tab — read-only live view of sessions and advancement
function HorseRaceBracketTab({ rounds, teams, roundTeams, scores, myTeamId }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const teamsById = useMemo(() => {
    const map = {};
    for (const t of teams) map[t.id] = t;
    return map;
  }, [teams]);

  // Group rounds by session_number (null → 'unassigned')
  const sessions = useMemo(() => {
    const map = new Map();
    for (const r of rounds) {
      const key = r.session_number ?? 'unassigned';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }
    return Array.from(map.entries()).sort((a, b) => {
      if (a[0] === 'unassigned') return 1;
      if (b[0] === 'unassigned') return -1;
      return a[0] - b[0];
    });
  }, [rounds]);

  const roundTeamsByRound = useMemo(() => {
    const map = {};
    for (const rt of roundTeams) {
      if (!map[rt.round_id]) map[rt.round_id] = [];
      map[rt.round_id].push(rt);
    }
    return map;
  }, [roundTeams]);

  const scoreByRoundTeam = useMemo(() => {
    const map = {};
    for (const s of scores) map[`${s.round_id}.${s.team_id}`] = s;
    return map;
  }, [scores]);

  if (rounds.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>🏇</Text>
        <Text style={styles.emptyText}>Bracket will appear once sessions are set up</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ flexDirection: 'row', gap: Spacing.md, paddingBottom: Spacing.md }}>
      {sessions.map(([sessionKey, sessionRounds]) => (
        <View key={String(sessionKey)} style={{ width: 320 }}>
          <Text style={{ fontSize: Typography.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: Spacing.sm }}>
            {sessionKey === 'unassigned' ? 'Unassigned' : `Session ${sessionKey}`}
          </Text>
          {sessionRounds.map(round => {
            const rTeams = roundTeamsByRound[round.id] ?? [];
            const holes = round.hole_numbers ?? [];
            return (
              <View key={round.id} style={[styles.card, { backgroundColor: colors.cardBackground, marginBottom: Spacing.sm, padding: 0, overflow: 'hidden' }]}>
                {/* Round header */}
                <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xs }}>
                  <Text style={{ fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary }}>
                    {round.name || `Round ${round.round_number}`}
                  </Text>
                  {holes.length > 0 && (
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                      Holes: {holes.join(', ')}
                    </Text>
                  )}
                </View>

                {rTeams.length === 0 ? (
                  <Text style={{ fontSize: Typography.xs, color: colors.textLight, fontStyle: 'italic', paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm }}>
                    No teams assigned
                  </Text>
                ) : (
                  /* Scrollable score table */
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      {/* Table header */}
                      <View style={{ flexDirection: 'row', backgroundColor: colors.primary, paddingVertical: 4 }}>
                        <Text style={{ width: 110, paddingHorizontal: Spacing.sm, fontSize: Typography.xs, fontWeight: '700', color: Colors.white }}>Team</Text>
                        {holes.map(h => (
                          <Text key={h} style={{ width: 30, textAlign: 'center', fontSize: Typography.xs, fontWeight: '700', color: Colors.white }}>{h}</Text>
                        ))}
                        <Text style={{ width: 44, textAlign: 'center', fontSize: Typography.xs, fontWeight: '700', color: Colors.white }}>Tot</Text>
                        <Text style={{ width: 72, textAlign: 'center', fontSize: Typography.xs, fontWeight: '700', color: Colors.white }}>Status</Text>
                      </View>

                      {/* Team rows */}
                      {rTeams.map((rt, idx) => {
                        const team = teamsById[rt.team_id];
                        const score = scoreByRoundTeam[`${rt.round_id}.${rt.team_id}`];
                        const isOut = rt.eliminated_at_hole != null || rt.advanced === false;
                        const isMe = rt.team_id === myTeamId;
                        const { label: statusLabel, color: statusColor } = hrStatusBadge(rt, colors);
                        const rowBg = isMe
                          ? (colors.primaryLight ?? colors.primary + '22')
                          : idx % 2 === 1
                          ? colors.backgroundSecondary
                          : colors.cardBackground;

                        return (
                          <View key={rt.id} style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: rowBg,
                            paddingVertical: 5,
                            opacity: isOut ? 0.6 : 1,
                            borderLeftWidth: isMe ? 3 : 0,
                            borderLeftColor: colors.primary,
                          }}>
                            <Text style={{ width: 110, paddingHorizontal: Spacing.sm, fontSize: Typography.xs, fontWeight: isMe ? '700' : '500', color: colors.textPrimary }} numberOfLines={1}>
                              {team?.name ?? 'Unknown'}
                            </Text>
                            {holes.map(h => {
                              const lockedOut = rt.eliminated_at_hole != null && h > rt.eliminated_at_hole;
                              const val = score?.hole_scores?.[String(h)];
                              return (
                                <Text key={h} style={{ width: 30, textAlign: 'center', fontSize: Typography.xs, color: colors.textPrimary }}>
                                  {lockedOut ? '—' : val != null ? val : '—'}
                                </Text>
                              );
                            })}
                            <Text style={{ width: 44, textAlign: 'center', fontSize: Typography.xs, fontWeight: '700', color: colors.textPrimary }}>
                              {score?.gross_total != null ? score.gross_total : '—'}
                            </Text>
                            <Text style={{ width: 72, textAlign: 'center', fontSize: 10, fontWeight: '600', color: statusColor }}>
                              {statusLabel}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </ScrollView>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

// Rounds Tab Component (for regular tournaments)
function RoundsTab({ rounds, tournament, navigation, myTeamId, roundTeamIds = {}, onLeaderboardPress, currentPlayerId }) {
  const { colors } = useTheme();
  const { isAdmin, adminModeEnabled } = useAuth();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // A session is view-only until its date; admins in admin mode are exempt.
  const isLocked = (round) => !!round?.date && !(isAdmin && adminModeEnabled) &&
    new Date().toLocaleDateString('en-CA') < String(round.date).slice(0, 10);
  // A round's own scoring_type override (e.g. an individual practice round
  // nested in a team tournament) takes precedence over the tournament's —
  // mirrors @saps-golf/core effectiveScoringType (mobile doesn't link core).
  const effectiveRoundScoringType = (round) => {
    const override = round?.scoring_type;
    return (override && String(override).trim() !== '' ? override : tournament?.scoring_type) ?? null;
  };

  if (rounds.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>⛳</Text>
        <Text style={styles.emptyText}>No rounds configured yet</Text>
      </View>
    );
  }

  return (
    <View>
      {rounds.map((round) => {
        const statusConfig = getStatusConfig(round.status);
        const roundLabel = round.name || `Round ${round.round_number}`;
        const roundScoringType = effectiveRoundScoringType(round);
        const isScrambleTeam = SCRAMBLE_TEAM_TYPES.has(roundScoringType);
        // Every other format routes through PlayingGroupScorecard; scramble team
        // types (2/4/6) have their own dedicated team-score screen (TeamScorecardScreen).
        const isPlayingGroup = !!roundScoringType && !SCRAMBLE_TEAM_TYPES.has(roundScoringType);
        const assignedIds = roundTeamIds[round.id] || [];
        const canEnterScore = isScrambleTeam && myTeamId &&
          (assignedIds.length === 0 || assignedIds.includes(myTeamId));

        const handleEnterBestBall = async () => {
          if (!currentPlayerId || !navigation) return;
          try {
            const { data: groups } = await supabase
              .from('tournament_playing_group_players')
              .select('group_id, tournament_playing_groups(tee_time)')
              .eq('player_id', currentPlayerId)
              .eq('round_id', round.id);
            if (groups?.length > 0) {
              navigation.navigate('PlayingGroupScorecard', {
                groupId: groups[0].group_id,
                tournamentName: tournament.name,
                roundName: roundLabel,
                teeTime: groups[0].tournament_playing_groups?.tee_time ?? null,
              });
            } else {
              Alert.alert('Not Assigned', 'You have not been assigned to a playing group for this round yet.');
            }
          } catch {
            Alert.alert('Error', 'Failed to find your playing group.');
          }
        };

        return (
          <View key={round.id} style={[styles.roundCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.roundHeader}>
              <Text style={styles.roundTitle}>{roundLabel}</Text>
              <View style={[styles.statusBadgeSmall, { backgroundColor: statusConfig.bgColor }]}>
                <Text style={[styles.statusTextSmall, { color: statusConfig.color }]}>
                  {statusConfig.label}
                </Text>
              </View>
            </View>
            {round.date && (
              <Text style={styles.roundDate}>{formatDateLocal(round.date)}</Text>
            )}
            {round.course?.name && (
              <Text style={styles.roundCourse}>{round.course.name}</Text>
            )}
            {(() => {
              const isOverride = round?.scoring_type && String(round.scoring_type).trim() !== '' && round.scoring_type !== tournament?.scoring_type;
              const formatLabel = isOverride ? ScoringTypeLabels[roundScoringType] : null;
              if (!formatLabel) return null;
              return (
                <Text style={styles.roundFormat}>Format: {formatLabel}</Text>
              );
            })()}
            {isPlayingGroup && navigation && (
              <View style={styles.roundActions}>
                <TouchableOpacity
                  style={styles.roundActionBtn}
                  onPress={handleEnterBestBall}
                >
                  <Text style={styles.roundActionBtnText}>
                    {isLocked(round) ? '👁 View Scorecard' : '⛳ Enter Score'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.roundActionBtn, styles.roundActionBtnSecondary]}
                  onPress={() => onLeaderboardPress?.()}
                >
                  <Text style={[styles.roundActionBtnText, styles.roundActionBtnTextSecondary]}>
                    🏆 Leaderboard
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            {isScrambleTeam && navigation && (
              <View style={styles.roundActions}>
                {canEnterScore && (
                  <TouchableOpacity
                    style={styles.roundActionBtn}
                    onPress={() =>
                      navigation.navigate('TeamScorecard', {
                        tournamentId: tournament.id,
                        roundId: round.id,
                        tournamentName: tournament.name,
                        roundName: roundLabel,
                      })
                    }
                  >
                    <Text style={styles.roundActionBtnText}>⛳ Enter Score</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.roundActionBtn, styles.roundActionBtnSecondary]}
                  onPress={() => onLeaderboardPress?.()}
                >
                  <Text style={[styles.roundActionBtnText, styles.roundActionBtnTextSecondary]}>
                    🏆 Leaderboard
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

