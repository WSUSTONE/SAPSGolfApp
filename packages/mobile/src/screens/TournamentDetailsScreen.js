import React, { useState, useEffect, useCallback } from 'react';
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
  'scramble_2': '2-Person Scramble',
  'scramble_4': '4-Person Scramble',
  'scramble_6': '6-Man Scramble',
  'step_away_scramble': 'Step Away Scramble',
  'stableford_2': '2-Person Stableford',
  'stableford_4': '4-Person Stableford'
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

// Status badge configuration
const getStatusConfig = (status) => {
  switch (status) {
    case 'scheduled':
      return { label: 'Scheduled', color: Colors.info, bgColor: Colors.infoLight };
    case 'in_progress':
      return { label: 'In Progress', color: Colors.warning, bgColor: Colors.warningLight };
    case 'completed':
      return { label: 'Completed', color: Colors.success, bgColor: Colors.successLight };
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

/**
 * TournamentDetailsScreen - Displays detailed tournament information with tabs
 */
export default function TournamentDetailsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const { tournamentId, tournamentName, initialTab } = route.params;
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

  // Check if this is a Team Cup tournament
  const isTeamCupTournament = tournament?.format_subtype === 'team_cup_play';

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

      // Fetch players
      const { data: playersData } = await tournamentService.getTournamentPlayers(tournamentId);
      setPlayers(playersData || []);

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
      }

    } catch (err) {
      console.error('Tournament fetch error:', err);
      setError('Failed to load tournament');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tournamentId]);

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

  // Get available tabs based on tournament data
  const getAvailableTabs = () => {
    const tabs = [{ key: 'overview', label: 'Overview' }];
    if (isTeamCupTournament) {
      tabs.push({ key: 'leaderboard', label: 'Leaderboard' });
      tabs.push({ key: 'players', label: `Players (${players.length})` });
      if (teams.length > 0) {
        tabs.push({ key: 'teams', label: `Teams (${teams.length})` });
      }
      tabs.push({ key: 'schedule', label: 'Schedule' });
    } else {
      if (rounds.length > 0) {
        tabs.push({ key: 'leaderboard', label: 'Leaderboard' });
        tabs.push({ key: 'rounds', label: `Rounds (${rounds.length})` });
      }
      tabs.push({ key: 'players', label: `Players (${players.length})` });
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
        <LoadingSpinner text="Loading tournament..." color={Colors.primary} />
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

  const computedStatus = computeTournamentStatus(tournament.start_date, tournament.end_date);
  const statusConfig = getStatusConfig(computedStatus);
  const availableTabs = getAvailableTabs();

  return (
    <View style={[styles.container, { backgroundColor: colors.backgroundSecondary }]}>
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
              <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === tab.key && styles.tabTextActive]}>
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
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        {activeTab === 'overview' && (
          <OverviewTab tournament={tournament} players={players} teams={teams} teamPoints={teamPoints} />
        )}
        {activeTab === 'leaderboard' && (
          <LeaderboardTab 
            tournament={tournament} 
            players={players} 
            teams={teams} 
            rounds={rounds}
            currentPlayerId={player?.id}
          />
        )}
        {activeTab === 'players' && (
          <PlayersTab players={players} teams={teams} tournament={tournament} schedule={schedule} />
        )}
        {activeTab === 'teams' && (
          <TeamsTab teams={teams} players={players} tournament={tournament} teamPoints={teamPoints} />
        )}
        {activeTab === 'schedule' && (
          <ScheduleTab schedule={schedule} teams={teams} players={players} navigation={navigation} tournament={tournament} />
        )}
        {activeTab === 'rounds' && (
          <RoundsTab
            rounds={rounds}
            tournament={tournament}
            navigation={navigation}
            myTeamId={myTeamId}
            roundTeamIds={roundTeamIds}
            onLeaderboardPress={() => setActiveTab('leaderboard')}
          />
        )}
      </ScrollView>
    </View>
  );
}

// Leaderboard Tab Component
function LeaderboardTab({ tournament, players, teams, rounds, currentPlayerId }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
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
function OverviewTab({ tournament, players, teams, teamPoints = {} }) {
  const { colors } = useTheme();
  const computedStatus = computeTournamentStatus(tournament.start_date, tournament.end_date);
  const statusConfig = getStatusConfig(computedStatus);
  const isTeamCup = tournament.format_subtype === 'team_cup_play';
  
  // Sort teams by points (descending)
  const sortedTeams = [...teams].sort((a, b) => 
    (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)
  );
  
  return (
    <View>
      {/* Team Standings for Team Cup tournaments */}
      {isTeamCup && teams.length === 2 && (
        <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
          <View style={styles.teamStandingsHeader}>
            <Text style={styles.teamStandingsIcon}>🏆</Text>
            <Text style={[styles.teamStandingsTitle, { color: colors.textPrimary }]}>Team Standings</Text>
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
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>About</Text>
          <Text style={[styles.cardText, { color: colors.textSecondary }]}>{tournament.description}</Text>
        </View>
      )}

      {/* Quick Stats */}
      <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Quick Stats</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{players.length}</Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Players</Text>
          </View>
          {teams.length > 0 && (
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{teams.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Teams</Text>
            </View>
          )}
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: statusConfig.color }]}>
              {statusConfig.label}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Status</Text>
          </View>
        </View>
      </View>

      {/* Status Message */}
      <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
        {computedStatus === 'scheduled' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>📅</Text>
            <Text style={[styles.statusMessageText, { color: colors.textSecondary }]}>
              This tournament is scheduled to start on {formatDateLocal(tournament.start_date)}.
            </Text>
          </View>
        )}
        {computedStatus === 'in_progress' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>⛳</Text>
            <Text style={[styles.statusMessageText, { color: colors.textSecondary }]}>
              Tournament is currently in progress. Check the schedule for match details.
            </Text>
          </View>
        )}
        {computedStatus === 'completed' && (
          <View style={styles.statusMessage}>
            <Text style={styles.statusMessageIcon}>🏆</Text>
            <Text style={[styles.statusMessageText, { color: colors.textSecondary }]}>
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

// Calculate course handicap using USGA formula
const calculateCourseHandicap = (indexOverride, multiplier, slope, rating, par = 72) => {
  if (indexOverride == null || slope == null || rating == null) return null;
  const adjustedIndex = indexOverride * multiplier;
  return Math.round((adjustedIndex * slope) / 113 + (rating - par));
};

// Players Tab Component with Course Handicap Projection Table
function PlayersTab({ players, teams, tournament, schedule }) {
  const { colors } = useTheme();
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
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No players registered yet</Text>
      </View>
    );
  }

  return (
    <View>
      {/* Handicap Projection Table */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading projection data...</Text>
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
                  <View style={styles.tableNameCell}>
                    <Text style={[styles.tablePlayerName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {tp.player?.name || 'Unknown'}
                    </Text>
                    {playerTeam && (
                      <Text style={[styles.tableTeamName, { color: colors.textSecondary }]} numberOfLines={1}>
                        {playerTeam.name}
                      </Text>
                    )}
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
                        <Text style={[styles.tableCourseHcp, { color: colors.textPrimary }]}>
                          {projectedHcp !== null ? projectedHcp : '-'}
                        </Text>
                        {teeName && (
                          <Text style={[styles.tableTeeLabel, { color: colors.textSecondary }]}>{teeName}</Text>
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
                <View style={styles.playerInfo}>
                  <Text style={[styles.playerName, { color: colors.textPrimary }]}>{tp.player?.name || 'Unknown Player'}</Text>
                  <Text style={[styles.playerDetail, { color: colors.textSecondary }]}>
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
function TeamsTab({ teams, players, tournament, teamPoints = {} }) {
  const { colors } = useTheme();
  if (teams.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>🛡️</Text>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No teams in this tournament</Text>
      </View>
    );
  }

  // Sort teams by points (descending)
  const sortedTeams = [...teams].sort((a, b) => 
    (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)
  );

  return (
    <View>
      {sortedTeams.map((team) => {
        const teamPlayers = players.filter(p => p.team_id === team.id);
        const points = teamPoints[team.id] || 0;
        return (
          <View key={team.id} style={[styles.teamCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.teamHeader}>
              <Text style={[styles.teamName, { color: colors.textPrimary }]}>{team.name}</Text>
              {team.position && (
                <View style={styles.positionBadge}>
                  <Text style={styles.positionText}>#{team.position}</Text>
                </View>
              )}
            </View>
            <Text style={styles.teamPoints}>{points} points</Text>
            <View style={styles.teamPlayers}>
              {teamPlayers.length > 0 ? (
                teamPlayers.map((tp, idx) => (
                  <Text key={tp.id} style={[styles.teamPlayerName, { color: colors.textSecondary }]}>
                    {tp.player?.name || 'Unknown'}
                    {idx < teamPlayers.length - 1 ? ', ' : ''}
                  </Text>
                ))
              ) : (
                <Text style={[styles.noPlayersText, { color: colors.textLight }]}>No players assigned</Text>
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
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No schedule configured yet</Text>
      </View>
    );
  }

  return (
    <View>
      {schedule.map((day) => (
        <View key={day.id} style={[styles.dayCard, { backgroundColor: colors.cardBackground }]}>
          <Text style={[styles.dayTitle, { color: colors.textPrimary }]}>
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
                    <Text style={[styles.sessionCourse, { color: colors.textSecondary }]}>📍 {courseName}</Text>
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
                    <ActivityIndicator size="small" color={Colors.primary} />
                    <Text style={[styles.matchLoadingText, { color: colors.textSecondary }]}>Loading matches...</Text>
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
                    <Text style={[styles.viewMatchesText, { color: Colors.error || '#c0392b' }]}>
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
                          <Text style={[styles.matchTeamName, { color: colors.textPrimary }]} numberOfLines={1}>
                            {getMatchDisplayName(match, true)}
                          </Text>
                          <Text style={[styles.matchVs, { color: colors.textSecondary }]}>vs</Text>
                          <Text style={[styles.matchTeamName, { color: colors.textPrimary }]} numberOfLines={1}>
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

// Rounds Tab Component (for regular tournaments)
function RoundsTab({ rounds, tournament, navigation, myTeamId, roundTeamIds = {}, onLeaderboardPress }) {
  const { colors } = useTheme();
  const isScramble6 = tournament?.scoring_type === 'scramble_6';

  if (rounds.length === 0) {
    return (
      <View style={styles.emptyTab}>
        <Text style={styles.emptyIcon}>⛳</Text>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No rounds configured yet</Text>
      </View>
    );
  }

  return (
    <View>
      {rounds.map((round) => {
        const statusConfig = getStatusConfig(round.status);
        const roundLabel = round.name || `Round ${round.round_number}`;
        const assignedIds = roundTeamIds[round.id] || [];
        const canEnterScore = isScramble6 && myTeamId &&
          (assignedIds.length === 0 || assignedIds.includes(myTeamId));

        return (
          <View key={round.id} style={[styles.roundCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.roundHeader}>
              <Text style={[styles.roundTitle, { color: colors.textPrimary }]}>{roundLabel}</Text>
              <View style={[styles.statusBadgeSmall, { backgroundColor: statusConfig.bgColor }]}>
                <Text style={[styles.statusTextSmall, { color: statusConfig.color }]}>
                  {statusConfig.label}
                </Text>
              </View>
            </View>
            {round.date && (
              <Text style={[styles.roundDate, { color: colors.textSecondary }]}>📅 {formatDateLocal(round.date)}</Text>
            )}
            {round.course?.name && (
              <Text style={[styles.roundCourse, { color: colors.textSecondary }]}>📍 {round.course.name}</Text>
            )}
            {isScramble6 && navigation && (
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.md,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },
  
  // Header
  header: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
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
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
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
    color: Colors.textSecondary,
  },

  // Tab Bar
  tabBar: {
    backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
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
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  tabTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },

  // Content
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },

  // Cards
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  cardText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },

  // Team Standings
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
    color: Colors.textPrimary,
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
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  teamStandingPoints: {
    fontSize: 36,
    fontWeight: '700',
  },

  // Stats Grid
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
    color: Colors.primary,
  },
  statLabel: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  // Status Message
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
    color: Colors.textSecondary,
  },

  // Empty Tab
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
    color: Colors.textSecondary,
  },

  // Player Row
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: Typography.md,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  playerDetail: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  positionBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  positionText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.xs,
    fontWeight: '600',
  },

  // Team Card
  teamCard: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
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
    color: Colors.textPrimary,
  },
  teamPoints: {
    fontSize: Typography.sm,
    color: Colors.primary,
    fontWeight: '500',
    marginBottom: Spacing.sm,
  },
  teamPlayers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  teamPlayerName: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  noPlayersText: {
    fontSize: Typography.sm,
    color: Colors.textTertiary,
    fontStyle: 'italic',
  },

  // Day/Session Cards
  dayCard: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  dayTitle: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  sessionContainer: {
    backgroundColor: Colors.backgroundSecondary,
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
    color: Colors.textSecondary,
  },
  sessionCourse: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    flex: 1,
  },
  viewMatchesButton: {
    alignSelf: 'flex-end',
  },
  viewMatchesText: {
    fontSize: Typography.sm,
    color: Colors.info,
    fontWeight: '500',
  },

  // Match loading
  matchLoadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  matchLoadingText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },

  // Matches list
  matchesList: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.cardBackground,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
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
    color: Colors.textPrimary,
    flex: 1,
  },
  matchVs: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  matchArrow: {
    fontSize: Typography.md,
    color: Colors.primary,
    marginLeft: Spacing.sm,
  },

  // Round Card
  roundCard: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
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
    color: Colors.textPrimary,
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
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  roundCourse: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  roundActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
    flexWrap: 'wrap',
  },
  roundActionBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
  },
  roundActionBtnSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  roundActionBtnText: {
    color: '#fff',
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  roundActionBtnTextSecondary: {
    color: Colors.primary,
  },

  // Handicap Table
  handicapTable: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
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
    borderLeftColor: Colors.borderLight,
  },
  tableCourseCell: {
    width: 90,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    borderLeftWidth: 1,
    borderLeftColor: Colors.borderLight,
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
    color: Colors.textPrimary,
  },
  tableTeamName: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  tableIndexText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  tableCourseHcp: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tableTeeLabel: {
    fontSize: 9,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  loadingText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
});
