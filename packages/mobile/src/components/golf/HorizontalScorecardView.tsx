import React, { useState, useRef, useCallback, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';
import ScorePad from './ScorePad';
import ScorecardPhoto from './ScorecardPhoto';
import { CommonStyles } from '../../styles/CommonStyles';
import { formatDateLocal, formatTeeTime } from '../../utils/dateUtils';
import { formatPlayerNameShort } from '../../utils/playerNameUtils';
import TeeBadge from './TeeBadge';
import GrossScore from './GrossScore';

// SAPS Scoring Utility Functions - USGA-compliant implementation
// Based on shared/src/utils/scoreCalculations.ts
const getStrokeCountsPerHole = (
  playerNineHoleHandicap: number,
  opponentNineHoleHandicap: number,
  strokeIndexes: number[],
  holeNumbers: number[],
  ninePlayed?: 'front' | 'back'
): Map<number, number> => {
  const strokeCounts = new Map<number, number>();
  
  const handicapDifference = playerNineHoleHandicap - opponentNineHoleHandicap;
  const playerEffectiveStrokes = handicapDifference > 0 ? Math.round(handicapDifference) : 0;
  
  if (playerEffectiveStrokes === 0 || strokeIndexes.length === 0) {
    return strokeCounts;
  }
  
  // Create a mapping from stroke index to hole number
  const strokeIndexToHole = new Map<number, number>();
  strokeIndexes.forEach((strokeIndex, index) => {
    strokeIndexToHole.set(strokeIndex, holeNumbers[index] ?? (index + 1));
  });
  
  // Initialize stroke counts for all holes
  for (const holeNum of holeNumbers) {
    strokeCounts.set(holeNum, 0);
  }
  
  // Determine if this is front 9 or back 9
  let isFrontNine: boolean;
  if (ninePlayed) {
    isFrontNine = ninePlayed === 'front';
  } else {
    // Auto-detect from stroke index pattern
    const lowOddCount = strokeIndexes.filter(si => si <= 9 && si % 2 === 1).length;
    const lowEvenCount = strokeIndexes.filter(si => si <= 9 && si % 2 === 0).length;
    isFrontNine = lowOddCount > lowEvenCount;
  }
  
  // Create stroke allocation order based on USGA golf handicap rules
  let strokeOrder: number[];
  if (isFrontNine) {
    // Front 9: Odd SIs first (1,3,5,7,9), then even SIs (2,4,6,8)
    const oddSIs = strokeIndexes.filter(si => si % 2 === 1).sort((a, b) => a - b);
    const evenSIs = strokeIndexes.filter(si => si % 2 === 0).sort((a, b) => a - b);
    strokeOrder = [...oddSIs, ...evenSIs];
  } else {
    // Back 9: Even SIs first (2,4,6,8), then odd SIs (1,3,5,7,9)
    const evenSIs = strokeIndexes.filter(si => si % 2 === 0).sort((a, b) => a - b);
    const oddSIs = strokeIndexes.filter(si => si % 2 === 1).sort((a, b) => a - b);
    strokeOrder = [...evenSIs, ...oddSIs];
  }
  
  // Handle stroke allocation
  if (playerEffectiveStrokes <= 9) {
    // 1-9 strokes: Take first N stroke indexes from stroke order and give 1 stroke each
    const selectedStrokeIndexes = strokeOrder.slice(0, playerEffectiveStrokes);
    for (const strokeIndex of selectedStrokeIndexes) {
      const holeNumber = strokeIndexToHole.get(strokeIndex);
      if (holeNumber) {
        strokeCounts.set(holeNumber, 1);
      }
    }
  } else {
    // >9 strokes: 1 stroke on every hole, then additional strokes starting from lowest SI
    for (const holeNum of holeNumbers) {
      strokeCounts.set(holeNum, 1);
    }
    
    const additionalStrokes = playerEffectiveStrokes - 9;
    const sortedSIs = [...strokeIndexes].sort((a, b) => a - b);
    
    // Add additional strokes starting from lowest SI
    for (let i = 0; i < additionalStrokes && i < sortedSIs.length; i++) {
      const holeNumber = strokeIndexToHole.get(sortedSIs[i]);
      if (holeNumber) {
        const currentCount = strokeCounts.get(holeNumber) || 0;
        strokeCounts.set(holeNumber, currentCount + 1);
      }
    }
  }
  
  return strokeCounts;
};

const calculateNetScore = (grossScore: number, strokeCount: number): number => {
  if (grossScore === 0) return 0; // Not played yet
  return grossScore - strokeCount;
};

// WHS net double bogey cap for a player's individual 9-hole handicap
const getMaxScore = (hole: { strokeIndex: number; par: number }, playerHcp: number, ninePlayed?: 'front' | 'back'): number => {
  const isOddSI = hole.strokeIndex % 2 === 1;
  const useThisHole =
    !ninePlayed ||
    (ninePlayed === 'front' && isOddSI) ||
    (ninePlayed === 'back' && !isOddSI);
  const effectiveSI = Math.ceil(hole.strokeIndex / 2);
  const hcpStrokes = !useThisHole ? 0 :
    playerHcp >= 9 + effectiveSI ? 2 :
    playerHcp >= effectiveSI ? 1 : 0;
  return hole.par + 2 + hcpStrokes;
};

const calculateHolePoints = (player1NetScore: number, player2NetScore: number): { player1Points: number, player2Points: number } => {
  // If either player hasn't entered a score yet, no points awarded
  if (player1NetScore === 0 || player2NetScore === 0) {
    return { player1Points: 0, player2Points: 0 };
  }
  
  // Tie
  if (player1NetScore === player2NetScore) {
    return { player1Points: 0.5, player2Points: 0.5 };
  }
  
  // Player 1 wins
  if (player1NetScore < player2NetScore) {
    return { player1Points: 1, player2Points: 0 };
  }
  
  // Player 2 wins
  return { player1Points: 0, player2Points: 1 };
};

const calculateTotalPoints = (
  holePoints: Array<{ player1Points: number, player2Points: number }>,
  player1TotalNet: number,
  player2TotalNet: number,
  lowNetBonus = true
): { player1Points: number, player2Points: number } => {
  // Sum hole points
  const holePointsSum = holePoints.reduce(
    (sum, current) => ({
      player1Points: sum.player1Points + (current.player1Points || 0),
      player2Points: sum.player2Points + (current.player2Points || 0)
    }),
    { player1Points: 0, player2Points: 0 }
  );
  
  // Add 3 points for overall low net (classic only; 9 and 9 is hole points only)
  // If both players haven't completed the round, don't award overall points
  if (!lowNetBonus || player1TotalNet === 0 || player2TotalNet === 0) {
    return holePointsSum;
  }
  
  // Tie
  if (player1TotalNet === player2TotalNet) {
    return {
      player1Points: holePointsSum.player1Points + 1.5,
      player2Points: holePointsSum.player2Points + 1.5
    };
  }
  
  // Player 1 wins
  if (player1TotalNet < player2TotalNet) {
    return {
      player1Points: holePointsSum.player1Points + 3,
      player2Points: holePointsSum.player2Points
    };
  }
  
  // Player 2 wins
  return {
    player1Points: holePointsSum.player1Points,
    player2Points: holePointsSum.player2Points + 3
  };
};

interface Player {
  id: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  handicap: number;
  teeName?: string | null;
}

interface Hole {
  number: number;
  par: number;
  strokeIndex: number;
  distance: number;
}

interface Score {
  holeNumber: number;
  playerId: string;
  strokes: number;
}

interface HorizontalScorecardViewProps {
  players: Player[];
  holes: Hole[];
  scores: Score[];
  onScorePress?: (holeNumber: number, playerId: string, strokes: number) => void;
  match?: any; // Match info for title
  isReadOnly?: boolean; // Whether the scorecard is read-only (completed matches)
  onClose?: () => void; // Close button handler
  onSave?: () => void; // Save button handler
  isSaving?: boolean; // Save button state
  queuedKeys?: string[]; // ["hole-player"] keys queued for sync
  savedKeys?: string[];  // transient ["hole-player"] keys recently saved
  onCameraPress?: () => void;
  scorecardImageUrl?: string | null;
  playerAbsent?: boolean;
  opponentAbsent?: boolean;
  onShowHoleByHole?: () => void;
  isBestBall?: boolean;
  bestBallLive?: {
    strokesByPlayer: Record<string, Record<number, number>>;
  } | null;
  // Season scoring rules (classic vs 2027 9 and 9); display only.
  scoring?: { lowNetBonus: boolean; absentPoints: number; gimmeLimitFeet: number | null };
}

export const HorizontalScorecardView: React.FC<HorizontalScorecardViewProps> = ({
  players,
  holes,
  scores,
  onScorePress,
  match,
  isReadOnly = false,
  onClose,
  onSave,
  isSaving,
  queuedKeys = [],
  savedKeys = [],
  onCameraPress,
  scorecardImageUrl,
  playerAbsent = false,
  opponentAbsent = false,
  onShowHoleByHole,
  isBestBall = false,
  bestBallLive = null,
  scoring,
}) => {
  const lowNetBonus = scoring?.lowNetBonus ?? true;
  const absentPoints = scoring?.absentPoints ?? 8;
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // Camera tooltip
  const tooltipOpacity = useRef(new Animated.Value(0)).current;
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showCameraTooltip = useCallback(() => {
    console.log('[HorizontalScorecardView] Camera button pressed');
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    Animated.timing(tooltipOpacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    tooltipTimer.current = setTimeout(() => {
      Animated.timing(tooltipOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start();
    }, 1500);
    onCameraPress?.();
  }, [onCameraPress, tooltipOpacity]);
  // ScorePad state for landscape editing
  const [padVisible, setPadVisible] = useState(false);
  const [padCell, setPadCell] = useState<{holeNumber: number; playerId: string} | null>(null);
  const openPad = (holeNumber: number, playerId: string) => {
    setPadCell({ holeNumber, playerId });
    setPadVisible(true);
  };
  const confirmPad = (strokes: number) => {
    if (padCell) {
      onScorePress?.(padCell.holeNumber, padCell.playerId, strokes);
    }
    setPadVisible(false);
    setPadCell(null);
  };
  const { width: windowWidth } = useWindowDimensions();
  // Subtract safe area insets so columns don't extend under the camera notch in landscape
  const safeScreenWidth = windowWidth - insets.left - insets.right;
  const marginsAndBorders = 8;
  const playerColumnWidth = Math.max(140, safeScreenWidth * 0.16);
  const totalColumnWidth = Math.max(60, safeScreenWidth * 0.07);
  const availableWidth = safeScreenWidth - playerColumnWidth - totalColumnWidth - marginsAndBorders;
  const holeColumnWidth = Math.max(44, availableWidth / holes.length);

  const getScore = (holeNumber: number, playerId: string): number | null => {
    const score = scores.find(s => s.holeNumber === holeNumber && s.playerId === playerId);
    return score ? score.strokes : null;
  };

  const getScoreColor = (strokes: number, par: number) => {
    const diff = strokes - par;
    if (diff < 0) return colors.error;     // Under par = red
    if (diff === 0) return colors.info;    // Par = blue
    return colors.textPrimary;             // Over par = black
  };

  // Calculate stroke allocation for handicap differential
  const player1 = players[0];
  const player2 = players[1];
  const p1hcp = player1?.handicap || 0;
  const p2hcp = player2?.handicap || 0;
  const higherId = p1hcp > p2hcp ? (player1?.id || '') : (p2hcp > p1hcp ? (player2?.id || '') : '');
  
  // Extract stroke indexes from holes for proper USGA stroke allocation
  const strokeIndexes = holes.map(hole => hole.strokeIndex);
  const holeNumbers = holes.map(hole => hole.number);
  
  const strokeCounts = getStrokeCountsPerHole(
    p1hcp >= p2hcp ? p1hcp : p2hcp,
    p1hcp >= p2hcp ? p2hcp : p1hcp,
    strokeIndexes,
    holeNumbers,
    match?.nine_played // Pass which nine is being played for correct odd/even logic
  );

  // Best ball: each player gets their FULL course-handicap strokes, computed
  // locally from their handicap + the holes' stroke indexes (so it's correct for
  // every player independently). Normal match uses the head-to-head differential.
  const strokesForPlayerHole = (player: Player, holeNumber: number): number => {
    if (isBestBall) {
      const hcp = player?.handicap || 0;
      if (hcp <= 0) return 0;
      const order = holes.map(h => ({ n: h.number, si: h.strokeIndex })).sort((a, b) => a.si - b.si);
      const rank = order.findIndex(o => o.n === holeNumber); // 0 = hardest hole
      if (rank < 0) return 0;
      return (rank < hcp ? 1 : 0) + (rank < hcp - 9 ? 1 : 0);
    }
    return higherId && player?.id === higherId ? (strokeCounts.get(holeNumber) || 0) : 0;
  };

  const calculateTotal = (playerId: string, type: 'gross' | 'net') => {
    let total = 0;
    holes.forEach(hole => {
      const score = getScore(hole.number, playerId);
      if (score) {
        if (type === 'gross') {
          total += score;
        } else {
          // Calculate net score using handicap strokes
          const strokes = strokeCounts.get(hole.number) || 0;
          const netScore = calculateNetScore(score, strokes);
          total += netScore;
        }
      }
    });
    return total;
  };

  // Calculate SAPS points for each hole and total
  const calculateSAPSPoints = () => {
    const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
    let player1NetTotal = 0;
    let player2NetTotal = 0;

    holes.forEach(hole => {
      const player1Score = getScore(hole.number, player1?.id || '');
      const player2Score = getScore(hole.number, player2?.id || '');
      
      if (player1Score && player2Score) {
        const holeStrokes = strokeCounts.get(hole.number) || 0;
        const p1Strokes = higherId && higherId === (player1?.id || '') ? holeStrokes : 0;
        const p2Strokes = higherId && higherId === (player2?.id || '') ? holeStrokes : 0;
        const player1Net = calculateNetScore(player1Score, p1Strokes);
        const player2Net = calculateNetScore(player2Score, p2Strokes);
        
        player1NetTotal += player1Net;
        player2NetTotal += player2Net;
        
        const holePoints = calculateHolePoints(player1Net, player2Net);
        holePointsArray.push(holePoints);
      } else {
        holePointsArray.push({ player1Points: 0, player2Points: 0 });
      }
    });

    return calculateTotalPoints(holePointsArray, player1NetTotal, player2NetTotal, lowNetBonus);
  };

  const sapsPoints = calculateSAPSPoints();

  // Total-to-par helpers
  const totalPar = holes.reduce((sum, h) => sum + (h.par || 0), 0);
  const getTotalColor = (grossTotal: number) => {
    const diff = grossTotal - totalPar;
    if (diff < 0) return colors.error;   // Under par = red
    if (diff === 0) return colors.info;  // Par = blue
    return colors.textPrimary;           // Over par = black
  };

  const calculatePoints = (playerId: string) => {
    // Return SAPS points for the player
    if (playerId === player1?.id) {
      return sapsPoints.player1Points;
    } else if (playerId === player2?.id) {
      return sapsPoints.player2Points;
    }
    return 0;
  };

  const getHolePoints = (holeNumber: number, playerId: string) => {
    // Get SAPS points for this specific hole
    const player1Score = getScore(holeNumber, player1?.id || '');
    const player2Score = getScore(holeNumber, player2?.id || '');
    
    if (!player1Score || !player2Score) return 0;
    
    const holeStrokes = strokeCounts.get(holeNumber) || 0;
    const p1Strokes = higherId && higherId === (player1?.id || '') ? holeStrokes : 0;
    const p2Strokes = higherId && higherId === (player2?.id || '') ? holeStrokes : 0;
    const player1Net = calculateNetScore(player1Score, p1Strokes);
    const player2Net = calculateNetScore(player2Score, p2Strokes);
    
    const holePoints = calculateHolePoints(player1Net, player2Net);
    
    if (playerId === player1?.id) {
      return holePoints.player1Points;
    } else if (playerId === player2?.id) {
      return holePoints.player2Points;
    }
    
    return 0;
  };

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Single merged header row for landscape to avoid vertical clipping */}
      <View style={styles.mergedHeader}>
        <View style={styles.mergedHeaderCenter}>
          {/* Camera icon hidden in landscape - users prefer vertical view for photos */}
          {/*
          <TouchableOpacity
            onPress={showCameraTooltip}
            style={styles.cameraButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.6}
            accessibilityLabel="Scorecard photo"
          >
            <Ionicons
              name={scorecardImageUrl ? 'camera' : 'camera-outline'}
              size={22}
              color={scorecardImageUrl ? '#22c55e' : colors.textSecondary}
            />
          </TouchableOpacity>
          */}
          <Text style={styles.mergedHeaderLocation} numberOfLines={1} ellipsizeMode="tail">
            {match
              ? `${match.nine_played === 'back' ? 'Back 9' : 'Front 9'} · ${match.course_name || match.course || 'Course'}${match.tee_time ? ` · ${formatTeeTime(match.tee_time)}` : ''}`
              : 'Scorecard'}
          </Text>
          {/* Tooltip hidden with camera icon */}
          {/*
          <Animated.View style={[styles.cameraTooltip, { opacity: tooltipOpacity }]} pointerEvents="none">
            <Text style={styles.cameraTooltipText}>{scorecardImageUrl ? 'View / change photo' : 'Add scorecard photo'}</Text>
          </Animated.View>
          */}
        </View>
      </View>

      {/* View toggle — Hole by Hole / Full Scorecard */}
      {onShowHoleByHole && (
        <View style={styles.viewTabs}>
          <TouchableOpacity style={styles.viewTab} onPress={onShowHoleByHole}>
            <Text style={styles.viewTabText}>Hole by Hole</Text>
          </TouchableOpacity>
          <View style={[styles.viewTab, styles.viewTabActive]}>
            <Text style={[styles.viewTabText, styles.viewTabTextActive]}>Full Scorecard</Text>
          </View>
        </View>
      )}

      {isBestBall ? (
        <ScrollView style={styles.scorecard} showsVerticalScrollIndicator={false}>
          {/* Header with sticky Player/Total and scrollable holes */}
          <View style={styles.stickyRow}>
            <View style={[styles.playerColumn, styles.headerCell, { width: playerColumnWidth }]}><Text style={styles.headerText}>Player</Text></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.holesScroll}>
              <View style={styles.holesRow}>
                {holes.map(hole => {
                  const player1Strokes = higherId && higherId === (player1?.id || '') ? (strokeCounts.get(hole.number) || 0) : 0;
                  const player2Strokes = higherId && higherId === (player2?.id || '') ? (strokeCounts.get(hole.number) || 0) : 0;
                  return (
                    <View key={hole.number} style={[styles.holeColumn, styles.holeHeaderColumn, { width: holeColumnWidth }]}>
                      <View style={styles.holeNumberContainer}>
                        <Text style={styles.holeNumber}>{hole.number}</Text>
                      </View>
                      <Text style={styles.holePar}>Par {hole.par}</Text>
                      <Text style={styles.holeDistance}>{hole.distance}y</Text>
                      <Text style={styles.strokeIndex}>SI {hole.strokeIndex}</Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
            <View style={[styles.totalColumn, styles.headerCell, { width: totalColumnWidth }]}><Text style={styles.headerText}>Total</Text></View>
          </View>

          {/* Player rows */}
          {players.map((player, idx) => {
            const isAbsent = !isBestBall && (idx === 0 ? playerAbsent : opponentAbsent);
            return (
            <React.Fragment key={player.id}>
              {/* Scores row */}
              <View style={[styles.stickyRow, isAbsent && { opacity: 0.4 }, isBestBall && styles.bestBallScoreRow]}>
                <View style={[styles.playerColumn, { width: playerColumnWidth }]}>
                  <View style={styles.playerNameRow}>
                    <TeeBadge teeName={player.teeName} size="small" />
                    <Text style={[styles.playerName, isAbsent && { textDecorationLine: 'line-through' }]} numberOfLines={1} ellipsizeMode="tail">
                      {formatPlayerNameShort({ name: player.name, first_name: player.firstName, last_name: player.lastName })}
                    </Text>
                    {isAbsent && (
                      <View style={styles.absentBadge}><Text style={styles.absentBadgeText}>Absent</Text></View>
                    )}
                  </View>
                  <Text style={styles.playerHandicap}>HCP: {player.handicap}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.holesScroll}>
                  <View style={styles.holesRow}>
                    {holes.map(hole => {
                      const score = getScore(hole.number, player.id);
                      const holeStrokes = strokesForPlayerHole(player, hole.number);
                      const getsStroke = holeStrokes > 0;
                      const net = score ? calculateNetScore(score, holeStrokes) : null;
                      const isCapped = score != null && score > 0 && score > getMaxScore(hole, player.handicap, match?.nine_played);
                      const key = `${hole.number}-${player.id}`;
                      const isQueued = queuedKeys.includes(key);
                      const isSaved = savedKeys.includes(key);
                      return (
                        <TouchableOpacity
                          key={hole.number}
                          style={[
                            styles.scoreCell,
                            { width: holeColumnWidth },
                            (isReadOnly || isAbsent) && styles.readOnlyCell
                          ]}
                          onPress={(isReadOnly || isAbsent) ? undefined : () => openPad(hole.number, player.id)}
                          disabled={isReadOnly}
                        >
                          {score ? (
                            <>
                              {isCapped ? (
                                <Text style={[styles.scoreText, { color: colors.warning }]}>{score}</Text>
                              ) : (
                                <GrossScore score={score} par={hole.par} size={20} textStyle={styles.scoreText} />
                              )}
                              {net !== null && net < score && (
                                <Text style={styles.netScoreText}>{net}</Text>
                              )}
                            </>
                          ) : (
                            <Text style={styles.emptyScore}>-</Text>
                          )}
                          {getsStroke && (
                            <View style={styles.cellStrokeDot} />
                          )}
                          {(isQueued || isSaved) && (
                            <View style={[styles.statusDot, isQueued ? styles.statusQueued : styles.statusSaved]} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
                <View style={[styles.totalColumn, { width: totalColumnWidth }]}>
                  {(() => {
                    const gross = calculateTotal(player.id, 'gross');
                    return (
                      <Text style={[styles.totalText, { color: getTotalColor(gross) }]}>
                        {gross}
                      </Text>
                    );
                  })()}
                </View>
              </View>
            </React.Fragment>
            );
          })}
        </ScrollView>
      ) : (
      <View style={styles.scorecard}>
        {/* Header with sticky Player/Total and scrollable holes */}
        <View style={styles.stickyRow}>
          <View style={[styles.playerColumn, styles.headerCell, { width: playerColumnWidth }]}><Text style={styles.headerText}>Player</Text></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.holesScroll}>
            <View style={styles.holesRow}>
              {holes.map(hole => {
                const player1Strokes = higherId && higherId === (player1?.id || '') ? (strokeCounts.get(hole.number) || 0) : 0;
                const player2Strokes = higherId && higherId === (player2?.id || '') ? (strokeCounts.get(hole.number) || 0) : 0;
                return (
                  <View key={hole.number} style={[styles.holeColumn, styles.holeHeaderColumn, { width: holeColumnWidth }]}>
                    <View style={styles.holeNumberContainer}>
                      <Text style={styles.holeNumber}>{hole.number}</Text>
                    </View>
                    <Text style={styles.holePar}>Par {hole.par}</Text>
                    <Text style={styles.holeDistance}>{hole.distance}y</Text>
                    <Text style={styles.strokeIndex}>SI {hole.strokeIndex}</Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
          <View style={[styles.totalColumn, styles.headerCell, { width: totalColumnWidth }]}><Text style={styles.headerText}>Total</Text></View>
        </View>

        {/* Absent banner — 2-player mode only */}
        {!isBestBall && (playerAbsent || opponentAbsent) && (
          <View style={styles.absentBanner}>
            <Text style={styles.absentBannerText}>
              {playerAbsent && opponentAbsent
                ? 'Both players absent — no scores'
                : playerAbsent
                  ? `${players[0]?.name || 'Player'} absent — ${players[1]?.name || 'Opponent'} gets ${absentPoints} pts`
                  : `${players[1]?.name || 'Opponent'} absent — ${players[0]?.name || 'Player'} gets ${absentPoints} pts`}
            </Text>
          </View>
        )}

        {/* Player rows */}
        {players.map((player, idx) => {
          const isAbsent = !isBestBall && (idx === 0 ? playerAbsent : opponentAbsent);
          return (
          <React.Fragment key={player.id}>
            {/* Scores row */}
            <View style={[styles.stickyRow, isAbsent && { opacity: 0.4 }, isBestBall && styles.bestBallScoreRow]}>
              <View style={[styles.playerColumn, { width: playerColumnWidth }]}>
                <View style={styles.playerNameRow}>
                  <TeeBadge teeName={player.teeName} size="small" />
                  <Text style={[styles.playerName, isAbsent && { textDecorationLine: 'line-through' }]} numberOfLines={1} ellipsizeMode="tail">
                    {formatPlayerNameShort({ name: player.name, first_name: player.firstName, last_name: player.lastName })}
                  </Text>
                  {isAbsent && (
                    <View style={styles.absentBadge}><Text style={styles.absentBadgeText}>Absent</Text></View>
                  )}
                </View>
                <Text style={styles.playerHandicap}>HCP: {player.handicap}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.holesScroll}>
                <View style={styles.holesRow}>
                  {holes.map(hole => {
                    const score = getScore(hole.number, player.id);
                    const strokeCount = higherId && player.id === higherId ? (strokeCounts.get(hole.number) || 0) : 0;
                    const getsStroke = strokeCount > 0;
                    const net = score ? calculateNetScore(score, strokeCount) : null;
                    const maxScore = getMaxScore(hole, player.handicap, match?.nine_played);
                    const isCapped = score != null && score > 0 && score > maxScore;
                    const key = `${hole.number}-${player.id}`;
                    const isQueued = queuedKeys.includes(key);
                    const isSaved = savedKeys.includes(key);
                    return (
                      <TouchableOpacity
                        key={hole.number}
                        style={[
                          styles.scoreCell,
                          { width: holeColumnWidth },
                          (isReadOnly || isAbsent) && styles.readOnlyCell
                        ]}
                        onPress={(isReadOnly || isAbsent) ? undefined : () => openPad(hole.number, player.id)}
                        disabled={isReadOnly}
                      >
                        {score ? (
                          <>
                            {isCapped ? (
                              <Text style={[styles.scoreText, { color: colors.warning }]}>{score}</Text>
                            ) : (
                              <GrossScore score={score} par={hole.par} size={20} textStyle={styles.scoreText} />
                            )}
                            {net !== null && net < score && (
                              <Text style={styles.netScoreText}>{net}</Text>
                            )}
                          </>
                        ) : (
                          <Text style={styles.emptyScore}>-</Text>
                        )}
                        {getsStroke && (
                          <View style={styles.cellStrokeDot} />
                        )}
                        {(isQueued || isSaved) && (
                          <View style={[styles.statusDot, isQueued ? styles.statusQueued : styles.statusSaved]} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
              <View style={[styles.totalColumn, { width: totalColumnWidth }]}>
                {(() => {
                  const gross = calculateTotal(player.id, 'gross');
                  return (
                    <Text style={[styles.totalText, { color: getTotalColor(gross) }]}>
                      {gross}
                    </Text>
                  );
                })()}
              </View>
            </View>

            {/* Points row — 2-player mode only */}
            {!isBestBall && (
            <View style={[styles.stickyRow, styles.pointsRow]}>
              <View style={[styles.playerColumn, { width: playerColumnWidth }]}><Text style={styles.pointsLabel}>Points</Text></View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.holesScroll}>
                <View style={styles.holesRow}>
                  {holes.map(hole => {
                    const points = getHolePoints(hole.number, player.id);
                    const key = `${hole.number}-${player.id}`;
                    const isQueued = queuedKeys.includes(key);
                    const isSaved = savedKeys.includes(key);
                    return (
                      <View key={`points-${hole.number}`} style={[styles.pointsCell, { width: holeColumnWidth }]}>
                        {points !== null ? (
                          <Text style={styles.pointsText}>{points}</Text>
                        ) : (
                          <Text style={styles.emptyPoints}>-</Text>
                        )}
                        {(isQueued || isSaved) && (
                          <View style={[styles.statusDot, isQueued ? styles.statusQueued : styles.statusSaved]} />
                        )}
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
              <View style={[styles.totalColumn, { width: totalColumnWidth }]}>
                <Text style={styles.pointsTotalText}>{calculatePoints(player.id)}</Text>
              </View>
            </View>
            )}
          </React.Fragment>
          );
        })}

        {/* Result Row — 2-player mode only */}
        {!isBestBall && (
        <View style={[styles.stickyRow, styles.resultRow]}>
          <View style={[styles.playerColumn, { width: playerColumnWidth }]}>
            <Text style={styles.resultLabel}>Result</Text>
          </View>
          <ScrollView horizontal style={[styles.holesScroll, { backgroundColor: '#f0f9ff' }]} showsHorizontalScrollIndicator={false}>
            <View style={styles.holesRow}>
              <View style={[styles.resultCell, { width: holeColumnWidth * holes.length }]}>
                <Text style={styles.resultText}>
                  {(() => {
                    const player1Points = sapsPoints.player1Points;
                    const player2Points = sapsPoints.player2Points;
                    
                    // Check if match has scores (not all zeros)
                    const hasScores = holes.some(hole => 
                      (getScore(hole.number, player1?.id || '') ?? 0) > 0 ||
                      (getScore(hole.number, player2?.id || '') ?? 0) > 0
                    );
                    
                    if (!hasScores) {
                      return 'Match in progress';
                    }
                    
                    if (player1Points === player2Points) {
                      return `Match Tied (${player1Points} - ${player2Points})`;
                    } else if (player1Points > player2Points) {
                      const pointDiff = player1Points - player2Points;
                      return `${player1?.name || 'Player 1'} wins ${player1Points} - ${player2Points} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                    } else {
                      const pointDiff = player2Points - player1Points;
                      return `${player2?.name || 'Player 2'} wins ${player2Points} - ${player1Points} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                    }
                  })()}
                </Text>
              </View>
            </View>
          </ScrollView>
          <View style={[styles.totalColumn, { width: totalColumnWidth }]} />
        </View>
        )}
      </View>
      )}

      {/* ScorePad Modal */}
      <ScorePad
        visible={padVisible}
        initialValue={padCell ? (getScore(padCell.holeNumber, padCell.playerId) || null) : null}
        onConfirm={confirmPad}
        onCancel={() => { setPadVisible(false); setPadCell(null); }}
      />
    </View>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: 0, // Remove any top padding
    width: '100%', // Ensure full width usage
    minWidth: '100%', // Force full width in landscape
  },
  stickyRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  holesScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  holesRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  mergedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  mergedHeaderCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  mergedHeaderLocation: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
    maxWidth: '90%',
  },
  header: {
    paddingVertical: 5, // 5px top and bottom padding as requested
    paddingHorizontal: Spacing.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    marginTop: 0, // Ensure no top margin
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scorecard: {
    backgroundColor: colors.cardBackground,
    marginHorizontal: 4, // Smaller horizontal margins in landscape
    marginVertical: 4,
    borderRadius: 6,
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    flex: 1, // Allow scorecard to expand to full width
  },
  cameraWrapper: {
    alignItems: 'center',
    flexDirection: 'row',
    position: 'relative',
  },
  cameraButton: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    marginRight: 6,
  },
  cameraUploadedDot: {
    position: 'absolute',
    top: 2,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#22c55e',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  cameraIcon: {
    fontSize: 20,
  },
  cameraTooltip: {
    position: 'absolute',
    top: 28,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    zIndex: 99,
  },
  cameraTooltipText: {
    color: '#fff',
    fontSize: 11,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: colors.primaryLight,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  integratedHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.primaryLight,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    alignItems: 'center',
    minHeight: 60,
  },
  headerCloseButton: {
    width: 40,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSaveButton: {
    width: 40,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerTitleSection: {
    width: 120,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  headerMatchTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  playerColumn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    justifyContent: 'center',
  },
  holeColumn: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    alignItems: 'center',
    minHeight: 50,
    justifyContent: 'center',
  },
  holeHeaderColumn: {
    backgroundColor: colors.primaryLight,
  },
  totalColumn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCell: {
    backgroundColor: colors.primaryLight,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  headerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  holeNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  holePar: {
    fontSize: 10,
    fontWeight: '400',
    color: '#FFFFFF',
    marginTop: 1,
  },
  holeDistance: {
    fontSize: 9,
    fontWeight: '400',
    color: '#FFFFFF',
    opacity: 0.9,
  },
  absentBanner: {
    backgroundColor: '#c62828',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 4,
    alignItems: 'center',
  },
  absentBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff',
  },
  absentBadge: {
    backgroundColor: '#c62828',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    marginLeft: 4,
  },
  absentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
  },
  strokeIndex: {
    fontSize: 8,
    fontWeight: '400',
    color: '#FFFFFF',
    opacity: 0.8,
  },
  playerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRightWidth: 1,
    borderRightColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  playerName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  playerHandicap: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  scoreCell: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  scoreText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 18,
  },
  netScoreText: {
    fontSize: 9,
    fontWeight: '500',
    color: colors.textSecondary,
    lineHeight: 11,
  },
  emptyScore: {
    fontSize: 16,
    fontWeight: '400',
    color: colors.textLight,
  },
  totalText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pointsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    minHeight: 30,
    backgroundColor: colors.backgroundSecondary,
  },
  bestBallScoreRow: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  pointsLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pointsCell: {
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRightWidth: 1,
    borderRightColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 30,
  },
  pointsText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563eb',
  },
  emptyPoints: {
    fontSize: 12,
    fontWeight: '400',
    color: '#cccccc',
  },
  pointsTotalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563eb',
  },
  // Per-cell sync status indicators
  statusDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusQueued: {
    backgroundColor: '#f59e0b', // amber (queued)
  },
  statusSaved: {
    backgroundColor: '#10b981', // emerald (recently saved)
  },
  // Stroke indicator styles
  holeNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  strokeIndicators: {
    flexDirection: 'row',
    marginLeft: 4,
    alignItems: 'center',
  },
  strokeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 1,
  },
  player1StrokeDot: {
    backgroundColor: colors.primary,
  },
  player2StrokeDot: {
    backgroundColor: colors.warning,
  },
  cellStrokeDot: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  // Result row styles
  resultRow: {
    borderTopWidth: 2,
    borderTopColor: '#d1d5db',
    backgroundColor: '#f0f9ff',
  },
  resultLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  resultCell: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e40af',
    textAlign: 'center',
  },
  resultTotalText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // Read-only styles for completed matches
  readOnlyCell: {
    opacity: 0.7,
    backgroundColor: colors.backgroundSecondary,
  },
  // View toggle (Hole by Hole / Full Scorecard)
  viewTabs: {
    flexDirection: 'row',
    backgroundColor: colors.cardBackground,
    padding: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    gap: Spacing.sm,
  },
  viewTab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
  },
  viewTabActive: {
    backgroundColor: colors.primary,
  },
  viewTabText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  viewTabTextActive: {
    color: colors.textOnPrimary,
  },
});
