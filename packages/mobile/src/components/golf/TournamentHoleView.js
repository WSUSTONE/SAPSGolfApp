import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import ScorePad from './ScorePad';

/**
 * Get handicap format from match format string
 */
const getHandicapFormat = (matchFormat) => {
  const lower = (matchFormat || '').toLowerCase();
  if (lower === 'shamble') return 'shamble';
  if (lower.includes('scramble')) return 'scramble';
  if (lower.includes('best_ball') || lower.includes('fourball')) return 'best_ball';
  return 'individual';
};

/**
 * Get format display label
 */
const getFormatLabel = (matchFormat) => {
  const format = getHandicapFormat(matchFormat);
  switch (format) {
    case 'best_ball': return 'Best Ball (Best Net Wins)';
    case 'shamble': return 'Shamble (Best Drive, Individual Play)';
    case 'scramble': return 'Scramble (Team Score)';
    default: return 'Individual Match Play';
  }
};

/**
 * Get score color based on relation to par
 */
const getScoreColor = (score, par) => {
  if (!score || !par) return Colors.textPrimary;
  const diff = score - par;
  if (diff < 0) return Colors.error;     // Under par = red (good)
  if (diff === 0) return Colors.info;    // Par = blue
  return Colors.textPrimary;             // Over par = black
};

/**
 * Calculate handicap strokes for a hole
 */
const getHandicapStrokes = (strokeIndex, courseHandicap) => {
  if (!strokeIndex || courseHandicap === undefined) return 0;
  let strokes = courseHandicap >= strokeIndex ? 1 : 0;
  if (courseHandicap > 18 && strokeIndex <= (courseHandicap - 18)) {
    strokes += 1;
  }
  return strokes;
};

/**
 * Format tee time for display
 */
const formatTeeTime = (teeTime) => {
  if (!teeTime) return null;
  if (typeof teeTime === 'string' && teeTime.match(/^\d{1,2}:\d{2}/)) {
    const [hours, minutes] = teeTime.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  }
  const date = new Date(teeTime);
  if (isNaN(date.getTime())) return teeTime;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

/**
 * TournamentHoleView - Hole-by-hole scoring for tournament matches
 * Supports multiple players per team and various match formats
 * 
 * @param {Object} currentHole - Current hole data
 * @param {Array} holes - All holes data
 * @param {Array} players - All players with teamId, isHome, scores
 * @param {Function} onScoreChange - Callback (playerId, holeNumber, score)
 * @param {Function} onNextHole - Navigate to next hole
 * @param {Function} onPreviousHole - Navigate to previous hole
 * @param {Function} onClose - Close the view
 * @param {string} matchFormat - Match format (best_ball, shamble, scramble, singles)
 * @param {Object} teams - { home: { name }, away: { name } }
 * @param {boolean} readOnly - If true, scores cannot be edited
 * @param {string} [courseName] - Optional course name for header display
 * @param {Object} [homeShambleDrives] - Map of holeNumber -> playerId for home team drives (shamble only)
 * @param {Object} [awayShambleDrives] - Map of holeNumber -> playerId for away team drives (shamble only)
 * @param {Function} [onShambleDriveChange] - Callback (teamSide, holeNumber, playerIdOrNull)
 */
export default function TournamentHoleView({
  currentHole,
  holes = [],
  players = [],
  onScoreChange,
  onNextHole,
  onPreviousHole,
  onClose,
  onToggleView,
  matchFormat = 'singles',
  teams = {},
  teamColors = null,
  readOnly = false,
  renderFooter,
  teeTime,
  courseName,
  homeShambleDrives = {},
  awayShambleDrives = {},
  onShambleDriveChange,
}) {
  const insets = useSafeAreaInsets();
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [scorePadVisible, setScorePadVisible] = useState(false);

  const handicapFormat = getHandicapFormat(matchFormat);
  const isTeamFormat = handicapFormat !== 'individual';
  const isScramble = handicapFormat === 'scramble';
  const isShamble = handicapFormat === 'shamble';

  // Split players by team
  const homePlayers = players.filter(p => p.isHome);
  const awayPlayers = players.filter(p => !p.isHome);

  // Get score for a player on current hole
  const getScore = (playerId) => {
    const player = players.find(p => p.playerId === playerId);
    return player?.scores?.[currentHole.hole_number] || null;
  };

  // Calculate net score for a player on current hole
  const getNetScore = (playerId) => {
    const player = players.find(p => p.playerId === playerId);
    const gross = player?.scores?.[currentHole.hole_number];
    if (!gross) return null;
    
    const strokes = getHandicapStrokes(currentHole.stroke_index, player.courseHandicap);
    return Math.max(1, gross - strokes);
  };

  // Get best net score for a team on current hole (for best ball/shamble)
  const getTeamBestNet = (isHome) => {
    const teamPlayers = isHome ? homePlayers : awayPlayers;
    let bestNet = null;
    
    teamPlayers.forEach(player => {
      const net = getNetScore(player.playerId);
      if (net !== null && (bestNet === null || net < bestNet)) {
        bestNet = net;
      }
    });
    
    return bestNet;
  };

  // Calculate hole result based on format
  const getHoleResult = () => {
    if (isScramble) {
      // For scramble, compare team scores directly
      const homeScore = homePlayers[0]?.scores?.[currentHole.hole_number];
      const awayScore = awayPlayers[0]?.scores?.[currentHole.hole_number];
      if (!homeScore || !awayScore) return null;
      if (homeScore < awayScore) return 'home';
      if (awayScore < homeScore) return 'away';
      return 'tie';
    } else if (isTeamFormat) {
      // Best ball / shamble - compare best net scores
      const homeBest = getTeamBestNet(true);
      const awayBest = getTeamBestNet(false);
      if (homeBest === null || awayBest === null) return null;
      if (homeBest < awayBest) return 'home';
      if (awayBest < homeBest) return 'away';
      return 'tie';
    } else {
      // Individual - compare net scores
      const homeNet = homePlayers[0] ? getNetScore(homePlayers[0].playerId) : null;
      const awayNet = awayPlayers[0] ? getNetScore(awayPlayers[0].playerId) : null;
      if (homeNet === null || awayNet === null) return null;
      if (homeNet < awayNet) return 'home';
      if (awayNet < homeNet) return 'away';
      return 'tie';
    }
  };

  // Calculate running totals
  const calculateRunningTotals = () => {
    let homeWins = 0;
    let awayWins = 0;
    let ties = 0;

    holes.forEach(hole => {
      if (isScramble) {
        const homeScore = homePlayers[0]?.scores?.[hole.hole_number];
        const awayScore = awayPlayers[0]?.scores?.[hole.hole_number];
        if (homeScore && awayScore) {
          if (homeScore < awayScore) homeWins++;
          else if (awayScore < homeScore) awayWins++;
          else ties++;
        }
      } else if (isTeamFormat) {
        let homeBest = null;
        let awayBest = null;
        
        homePlayers.forEach(p => {
          const gross = p.scores?.[hole.hole_number];
          if (gross) {
            const strokes = getHandicapStrokes(hole.stroke_index, p.courseHandicap);
            const net = Math.max(1, gross - strokes);
            if (homeBest === null || net < homeBest) homeBest = net;
          }
        });
        
        awayPlayers.forEach(p => {
          const gross = p.scores?.[hole.hole_number];
          if (gross) {
            const strokes = getHandicapStrokes(hole.stroke_index, p.courseHandicap);
            const net = Math.max(1, gross - strokes);
            if (awayBest === null || net < awayBest) awayBest = net;
          }
        });
        
        if (homeBest !== null && awayBest !== null) {
          if (homeBest < awayBest) homeWins++;
          else if (awayBest < homeBest) awayWins++;
          else ties++;
        }
      } else {
        // Individual
        const homePlayer = homePlayers[0];
        const awayPlayer = awayPlayers[0];
        const homeGross = homePlayer?.scores?.[hole.hole_number];
        const awayGross = awayPlayer?.scores?.[hole.hole_number];
        
        if (homeGross && awayGross) {
          const homeNet = Math.max(1, homeGross - getHandicapStrokes(hole.stroke_index, homePlayer.courseHandicap));
          const awayNet = Math.max(1, awayGross - getHandicapStrokes(hole.stroke_index, awayPlayer.courseHandicap));
          if (homeNet < awayNet) homeWins++;
          else if (awayNet < homeNet) awayWins++;
          else ties++;
        }
      }
    });

    return { homeWins, awayWins, ties };
  };

  const handleScorePress = (playerId) => {
    if (readOnly) return;
    setSelectedPlayerId(playerId);
    setScorePadVisible(true);
  };

  const confirmScore = (strokes) => {
    if (selectedPlayerId && onScoreChange) {
      onScoreChange(selectedPlayerId, currentHole.hole_number, strokes);
    }
    setScorePadVisible(false);
    setSelectedPlayerId(null);
  };

  const holeResult = getHoleResult();
  const totals = calculateRunningTotals();
  const totalHoles = holes.length || 9;

  // Get display name for a team/side - use player names if available
  const getTeamDisplayName = (teamPlayers, isHome) => {
    // If we have players, show their names
    if (teamPlayers.length > 0) {
      if (teamPlayers.length === 1) {
        return teamPlayers[0].name;
      } else {
        // Multiple players - show first names
        return teamPlayers.map(p => p.name?.split(' ')[0] || 'Player').join(' & ');
      }
    }
    // Fallback to team name
    const teamName = isHome ? teams.home?.name : teams.away?.name;
    return teamName || (isHome ? 'Home' : 'Away');
  };

  // Render a team section with its players
  const renderTeamSection = (teamPlayers, isHome) => {
    const displayName = getTeamDisplayName(teamPlayers, isHome);
    const teamBestNet = isTeamFormat ? getTeamBestNet(isHome) : null;
    const isWinning = holeResult === (isHome ? 'home' : 'away');
    const isTied = holeResult === 'tie';
    const currentDrivesMap = isHome ? homeShambleDrives : awayShambleDrives;
    const currentDrivePlayerId = currentDrivesMap?.[currentHole.hole_number] || null;

    // Team-specific colors (from database or defaults)
    const teamColor = isHome 
      ? (teamColors?.home?.primary || Colors.teamHome) 
      : (teamColors?.away?.primary || Colors.teamAway);
    const teamColorLight = isHome 
      ? (teamColors?.home?.light || Colors.teamHomeLight) 
      : (teamColors?.away?.light || Colors.teamAwayLight);

    return (
      <View style={[
        styles.teamSection,
        { borderColor: teamColor, backgroundColor: teamColorLight },
        isWinning && styles.teamWinning,
      ]}>
        <View style={styles.teamHeader}>
          <Text style={[styles.teamName, { color: teamColor }]} numberOfLines={1}>{displayName}</Text>
          {isTeamFormat && teamBestNet !== null && (
            <View style={[styles.teamBestBadge, isWinning && styles.teamBestWinning]}>
              <Text style={[styles.teamBestText, isWinning && styles.teamBestTextWinning]}>
                Best: {teamBestNet}
              </Text>
            </View>
          )}
        </View>

        {/* Shamble drive selection row (only for shamble rounds with 2+ players on the side) */}
        {isShamble && teamPlayers.length >= 2 && (
          <View style={styles.shambleDriveRow}>
            <Text style={styles.shambleDriveLabel}>Drive:</Text>
            {teamPlayers.map((player, index) => {
              const isSelected = currentDrivePlayerId === player.playerId;
              const handlePress = () => {
                if (readOnly || !onShambleDriveChange) return;
                // Toggle selection: tap again to clear
                const nextValue = isSelected ? null : player.playerId;
                onShambleDriveChange(isHome ? 'home' : 'away', currentHole.hole_number, nextValue);
              };
              return (
                <TouchableOpacity
                  key={player.playerId}
                  style={[styles.shambleDriveChip, isSelected && styles.shambleDriveChipSelected]}
                  onPress={handlePress}
                  disabled={readOnly}
                >
                  <Text style={[styles.shambleDriveChipText, isSelected && styles.shambleDriveChipTextSelected]}>
                    {index + 1}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {teamPlayers.map((player, index) => {
          const score = getScore(player.playerId);
          const netScore = getNetScore(player.playerId);
          const strokes = getHandicapStrokes(currentHole.stroke_index, player.courseHandicap);
          const getsStroke = strokes > 0;
          // Only highlight best score if this team is winning (not tied)
          const isBestScore = isTeamFormat && netScore === teamBestNet && netScore !== null && isWinning;
          const showIndexChip = isShamble && teamPlayers.length >= 2;

          return (
            <TouchableOpacity
              key={player.playerId}
              style={[
                styles.playerCard,
                selectedPlayerId === player.playerId && styles.playerCardSelected,
                isBestScore && styles.playerCardBest,
                readOnly && styles.playerCardReadOnly,
              ]}
              onPress={() => handleScorePress(player.playerId)}
              disabled={readOnly}
            >
              <View style={styles.playerInfo}>
                <View style={styles.playerNameRow}>
                  <Text style={styles.playerName}>{player.name}</Text>
                  {showIndexChip && (
                    <View style={styles.playerIndexChip}>
                      <Text style={styles.playerIndexChipText}>{index + 1}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.playerMeta}>
                  <Text style={styles.playerHandicap}>HCP: {player.courseHandicap ?? '-'}</Text>
                  {getsStroke && (
                    <View style={styles.strokeBadge}>
                      <Text style={styles.strokeText}>+{strokes}</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.scoreContainer}>
                {score ? (
                  <>
                    <Text style={[styles.scoreDisplay, { color: getScoreColor(score, currentHole.par) }]}>
                      {score}
                    </Text>
                    {getsStroke && netScore !== null && netScore !== score && (
                      <Text
                        style={[
                          styles.netCornerText,
                          { color: getScoreColor(netScore, currentHole.par) },
                        ]}
                      >
                        {netScore}
                      </Text>
                    )}
                  </>
                ) : (
                  <Text style={styles.noScore}>{readOnly ? '-' : 'Tap'}</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const formattedTeeTime = formatTeeTime(teeTime);

  return (
    <View style={styles.container}>
      {/* Compact info bar: tee time | format | rotate hint */}
      <View style={styles.infoBar}>
        {formattedTeeTime ? (
          <Text style={styles.teeTimeText}>⏰ {formattedTeeTime}</Text>
        ) : (
          <View style={styles.infoBarSpacer} />
        )}
        <Text style={styles.formatText} numberOfLines={1}>{getFormatLabel(matchFormat)}</Text>
        <Text style={styles.rotateHintText}>📱↔️</Text>
      </View>

      {/* Course name banner */}
      {courseName && (
        <View style={styles.courseBanner}>
          <Text style={styles.courseText} numberOfLines={1} ellipsizeMode="tail">
            📍 {courseName}
          </Text>
        </View>
      )}

      {/* Hole Info */}
      <View style={styles.holeHeader}>
        <View style={styles.holeInfo}>
          <Text style={styles.holeNumber}>Hole {currentHole.hole_number}</Text>
          <Text style={styles.holePar}>Par {currentHole.par}</Text>
        </View>
        <View style={styles.holeDetails}>
          <Text style={styles.holeYards}>{currentHole.yardage || currentHole.distance} yds</Text>
          <Text style={styles.holeStroke}>SI: {currentHole.stroke_index}</Text>
        </View>
      </View>

      {/* Navigation with Running Score */}
      <View style={styles.navigation}>
        <TouchableOpacity
          style={[styles.navButton, currentHole.hole_number === 1 && styles.navButtonDisabled]}
          onPress={onPreviousHole}
          disabled={currentHole.hole_number === 1}
        >
          <Text style={[styles.navButtonText, currentHole.hole_number === 1 && styles.navButtonTextDisabled]}>
            ← Prev
          </Text>
        </TouchableOpacity>

        <View style={styles.runningScore}>
          <Text style={styles.runningScoreLabel}>Match</Text>
          {(() => {
            const diff = totals.homeWins - totals.awayWins;
            if (diff === 0) {
              return <Text style={styles.runningScoreText}>All Square</Text>;
            }
            // Use team name and color (from database or defaults)
            const isHomeLeading = diff > 0;
            const teamName = isHomeLeading
              ? (teams.home?.name || 'Home')
              : (teams.away?.name || 'Away');
            const leadingTeamColor = isHomeLeading 
              ? (teamColors?.home?.primary || Colors.teamHome) 
              : (teamColors?.away?.primary || Colors.teamAway);
            return (
              <Text style={[styles.runningScoreText, { color: leadingTeamColor }]}>
                {teamName} +{Math.abs(diff)}
              </Text>
            );
          })()}
        </View>

        <TouchableOpacity
          style={[styles.navButton, currentHole.hole_number === totalHoles && styles.navButtonDisabled]}
          onPress={onNextHole}
          disabled={currentHole.hole_number === totalHoles}
        >
          <Text style={[styles.navButtonText, currentHole.hole_number === totalHoles && styles.navButtonTextDisabled]}>
            Next →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Teams & Players */}
      <ScrollView style={styles.teamsContainer} contentContainerStyle={styles.teamsContent}>
        {renderTeamSection(homePlayers, true)}
        {renderTeamSection(awayPlayers, false)}
        
        {/* Footer (e.g., confirmation section) */}
        {renderFooter && renderFooter()}
      </ScrollView>

      {/* ScorePad Modal */}
      <ScorePad
        visible={scorePadVisible}
        initialValue={selectedPlayerId ? getScore(selectedPlayerId) : null}
        onConfirm={confirmScore}
        onCancel={() => { setScorePadVisible(false); setSelectedPlayerId(null); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  courseBanner: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  courseText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  playerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playerIndexChip: {
    marginLeft: Spacing.xs,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  playerIndexChipText: {
    ...Typography.caption,
    fontSize: 10,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  shambleDriveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  shambleDriveLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginRight: Spacing.xs,
  },
  shambleDriveChip: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
    paddingHorizontal: 4,
    backgroundColor: Colors.cardBackground,
  },
  shambleDriveChipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  shambleDriveChipText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  shambleDriveChipTextSelected: {
    color: Colors.textOnPrimary,
  },
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.gray100,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  infoBarSpacer: {
    width: 70,
  },
  teeTimeText: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  formatText: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    fontWeight: '500',
    flex: 1,
  },
  rotateHintText: {
    fontSize: 14,
    opacity: 0.5,
  },
  holeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  holeInfo: {},
  holeNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.white,
  },
  holePar: {
    fontSize: Typography.md,
    color: Colors.white,
    opacity: 0.9,
  },
  holeDetails: {
    alignItems: 'flex-end',
  },
  holeYards: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.white,
  },
  holeStroke: {
    fontSize: Typography.sm,
    color: Colors.white,
    opacity: 0.9,
  },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  navButton: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  navButtonDisabled: {
    opacity: 0.3,
  },
  navButtonText: {
    fontSize: Typography.md,
    color: Colors.primary,
    fontWeight: '600',
  },
  navButtonTextDisabled: {
    color: Colors.textSecondary,
  },
  runningScore: {
    alignItems: 'center',
  },
  runningScoreText: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  runningScoreLabel: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  teamsContainer: {
    flex: 1,
    padding: Spacing.md,
  },
  teamsContent: {
    paddingBottom: Spacing.xxxl,
  },
  teamSection: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  teamWinning: {
    borderColor: Colors.success,
    backgroundColor: Colors.cardBackground,
  },
  teamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  teamName: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
  },
  teamBestBadge: {
    backgroundColor: Colors.backgroundSecondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    marginRight: Spacing.sm,
  },
  teamBestWinning: {
    backgroundColor: Colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Colors.success,
  },
  teamBestText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  teamBestTextWinning: {
    color: Colors.success,
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  playerCardSelected: {
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  playerCardBest: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.success,
  },
  playerCardReadOnly: {
    opacity: 0.8,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: Typography.md,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  playerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  playerHandicap: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  strokeBadge: {
    backgroundColor: Colors.warning,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: Spacing.xs,
  },
  strokeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.white,
  },
  scoreContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 50,
    height: 40,
    position: 'relative',
  },
  scoreDisplay: {
    fontSize: 24,
    fontWeight: '700',
  },
  netCornerText: {
    fontSize: Typography.xs,
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  netScore: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  noScore: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  vsDivider: {
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  vsText: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
});
