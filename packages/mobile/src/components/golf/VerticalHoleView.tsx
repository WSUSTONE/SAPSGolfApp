import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';
import ScorePad from './ScorePad';
import { CommonStyles } from '../../styles/CommonStyles';
import { formatDateLocal, formatTeeTime } from '../../utils/dateUtils';
import TeeBadge from './TeeBadge';
import GrossScore from './GrossScore';

interface Player {
  id: string;
  name: string;
  firstName?: string;
  handicap: number;
  teeName?: string | null;
  teeId?: string | null;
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

interface VerticalHoleViewProps {
  currentHole: Hole;
  holes?: Hole[];
  players: Player[];
  scores: Score[];
  onScoreChange?: (holeNumber: number, playerId: string, strokes: number) => void;
  onNextHole?: () => void;
  onPreviousHole?: () => void;
  onClose?: () => void;
  match?: any;
  showQuickEntry?: boolean;
  isReadOnly?: boolean;
  onCameraPress?: () => void;
  scorecardImageUrl?: string | null;
  playerAbsent?: boolean;
  opponentAbsent?: boolean;
  onShowFullScorecard?: () => void;
  isBestBall?: boolean;
  bestBallLive?: {
    yourPoints: number;
    theirPoints: number;
    perHole: Array<{ holeNumber: number; yBest: number | null; tBest: number | null; yourPoints: number; theirPoints: number }>;
    roundComplete: boolean;
    strokesByPlayer: Record<string, Record<number, number>>;
  } | null;
  // Per combo tee, which single tee's box each hole plays from: { teeId: { hole: teeName } }
  comboTeeSources?: Record<string, Record<number, string>>;
  // Season scoring rules (classic vs 2027 9 and 9); display only.
  scoring?: { lowNetBonus: boolean; absentPoints: number; gimmeLimitFeet: number | null };
}

export const VerticalHoleView: React.FC<VerticalHoleViewProps> = ({
  currentHole,
  holes = [],
  players,
  scores,
  onScoreChange,
  onNextHole,
  onPreviousHole,
  onClose,
  match,
  showQuickEntry = false,
  isReadOnly = false,
  onCameraPress,
  scorecardImageUrl,
  playerAbsent = false,
  opponentAbsent = false,
  onShowFullScorecard,
  isBestBall = false,
  bestBallLive = null,
  comboTeeSources = {},
  scoring,
}) => {
  const lowNetBonus = scoring?.lowNetBonus ?? true;
  const absentPoints = scoring?.absentPoints ?? 8;
  const gimmeLimitFeet = scoring?.gimmeLimitFeet ?? null;
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Guard against undefined currentHole
  if (!currentHole) {
    return (
      <View style={styles.container}>
        <Text style={{ textAlign: 'center', marginTop: 40 }}>Loading hole data...</Text>
      </View>
    );
  }
  // Camera tooltip
  const tooltipOpacity = useRef(new Animated.Value(0)).current;
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showCameraTooltip = useCallback(() => {
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    Animated.timing(tooltipOpacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    tooltipTimer.current = setTimeout(() => {
      Animated.timing(tooltipOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start();
    }, 1500);
    onCameraPress?.();
  }, [onCameraPress, tooltipOpacity]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(players?.[0]?.id || null);
  const [scorePadVisible, setScorePadVisible] = useState(false);
  
  // USGA-compliant stroke allocation (matches HorizontalScorecardView)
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

  const player1 = players[0];
  const player2 = players[1];
  // Compute strokes: award to the higher-handicap player regardless of order
  const p1hcp = player1?.handicap || 0;
  const p2hcp = player2?.handicap || 0;
  const higherId = p1hcp > p2hcp ? (player1?.id || '') : (p2hcp > p1hcp ? (player2?.id || '') : '');
  
  // Extract stroke indexes for proper USGA stroke allocation
  const allHoles = holes.length > 0 ? holes.filter(h => h) : (currentHole ? [currentHole] : []);
  const strokeIndexes = allHoles.map(hole => hole?.strokeIndex ?? 1);
  const holeNumbers = allHoles.map(hole => hole?.number ?? 0);
  
  const strokeCounts = getStrokeCountsPerHole(
    p1hcp >= p2hcp ? p1hcp : p2hcp,
    p1hcp >= p2hcp ? p2hcp : p1hcp,
    strokeIndexes,
    holeNumbers,
    match?.nine_played // Pass which nine is being played for correct odd/even logic
  );
  
  const getScore = (playerId: string): number | null => {
    const score = scores.find(s => s.holeNumber === currentHole.number && s.playerId === playerId);
    return score ? score.strokes : null;
  };

  const calculateNetScore = (grossScore: number, strokeCount: number): number => {
    if (!grossScore || grossScore <= 0) return 0;
    return Math.max(1, grossScore - strokeCount);
  };

  // WHS net double bogey cap per hole for a player's individual 9-hole handicap
  const getMaxScore = (hole: Hole, playerHcp: number, ninePlayed?: 'front' | 'back'): number => {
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

  const getScoreColor = (strokes: number, par: number) => {
    const diff = strokes - par;
    if (diff < 0) return colors.error;     // Under par = red
    if (diff === 0) return colors.info;    // Par = blue
    return colors.textPrimary;             // Over par = black
  };

  const getParColor = (_par: number) => {
    // Standardize all hole headers to the same green used in horizontal view
    return colors.primaryLight;
  };

  // SAPS points helpers (match play per hole)
  const getNetFor = (holeNumber: number, playerId: string): number => {
    const s = scores.find(sc => sc.holeNumber === holeNumber && sc.playerId === playerId)?.strokes || 0;
    if (!s) return 0;
    const strokeCount = higherId && playerId === higherId ? (strokeCounts.get(holeNumber) || 0) : 0;
    return calculateNetScore(s, strokeCount);
  };

  const calcHolePoints = (h: number): { p1: number; p2: number } => {
    const p1 = getNetFor(h, player1?.id || '');
    const p2 = getNetFor(h, player2?.id || '');
    if (!p1 || !p2) return { p1: 0, p2: 0 };
    if (p1 === p2) return { p1: 0.5, p2: 0.5 };
    return p1 < p2 ? { p1: 1, p2: 0 } : { p1: 0, p2: 1 };
  };

  // Format points for display (0, 1/2, 1)
  const formatPoints = (points: number): string => {
    return points === 0.5 ? '½' : points.toString();
  };

  // Current hole points (if both have scores)
  const currentHolePoints = calcHolePoints(currentHole.number);
  
  // Calculate running total of points for all holes
  const runningTotal = holes.filter(h => h).reduce(
    (acc, h) => {
      const points = calcHolePoints(h?.number ?? 0);
      return {
        p1: acc.p1 + points.p1,
        p2: acc.p2 + points.p2,
      };
    },
    { p1: 0, p2: 0 }
  );
  
  // Add winner bonus for completed matches — mirrors HorizontalScorecardView.calculateTotalPoints
  const finalTotal = { ...runningTotal };
  if (isReadOnly && lowNetBonus) {
    // Check if all holes have scores to determine if match is truly complete
    const allHolesHaveScores = holes.filter(h => h).every(hole => {
      const p1Score = scores.find(s => s.holeNumber === hole?.number && s.playerId === (player1?.id || ''));
      const p2Score = scores.find(s => s.holeNumber === hole?.number && s.playerId === (player2?.id || ''));
      return p1Score && p1Score.strokes > 0 && p2Score && p2Score.strokes > 0;
    });

    if (allHolesHaveScores) {
      // Compute net totals to determine low-net bonus (same as horizontal view)
      const p1NetTotal = holes.filter(h => h).reduce((sum, h) => sum + getNetFor(h?.number ?? 0, player1?.id || ''), 0);
      const p2NetTotal = holes.filter(h => h).reduce((sum, h) => sum + getNetFor(h?.number ?? 0, player2?.id || ''), 0);

      if (p1NetTotal > 0 && p2NetTotal > 0) {
        if (p1NetTotal === p2NetTotal) {
          // Net tie — split the bonus 1.5 each
          finalTotal.p1 += 1.5;
          finalTotal.p2 += 1.5;
        } else if (p1NetTotal < p2NetTotal) {
          finalTotal.p1 += 3;
        } else {
          finalTotal.p2 += 3;
        }
      }
    }
  }
  
  const handleIncrement = (playerId: string) => {
    if (isReadOnly) return;
    const current = getScore(playerId);
    const next = current == null ? currentHole.par : Math.min(15, current + 1);
    onScoreChange?.(currentHole.number, playerId, next);
  };

  const handleDecrement = (playerId: string) => {
    if (isReadOnly) return;
    const current = getScore(playerId);
    if (current == null || current <= 0) return;
    // Allow decrement to 0, which means "no score / cleared"
    const next = current - 1;
    onScoreChange?.(currentHole.number, playerId, next);
  };

  const handleScoreDisplayPress = (playerId: string) => {
    if (isReadOnly) return;
    setSelectedPlayerId(playerId);
    setScorePadVisible(true);
  };

  const confirmScore = (strokes: number) => {
    const pid = selectedPlayerId || players?.[0]?.id;
    if (pid) {
      onScoreChange?.(currentHole.number, pid, strokes);
    }
    setScorePadVisible(false);
  };

  return (
    <View style={styles.container}>
      {/* Exit/Close Header with Safe Area */}
      <View style={[styles.exitHeader, { paddingTop: insets.top + 12 }]}>
        <View style={styles.exitButtonPlaceholder}>
          <MaterialCommunityIcons name="phone-rotate-landscape" size={22} color="rgba(255,255,255,0.6)" />
        </View>
        <Text style={styles.exitTitle}>
          {isReadOnly ? 'Match Completed' : 'Hole-by-Hole Scoring'}
        </Text>
        <TouchableOpacity onPress={onClose} style={styles.exitButton}>
          <Text style={styles.exitButtonText}>Close</Text>
        </TouchableOpacity>
      </View>

      {/* View toggle — Hole by Hole / Full Scorecard */}
      {onShowFullScorecard && (
        <View style={styles.viewTabs}>
          <View style={[styles.viewTab, styles.viewTabActive]}>
            <Text style={[styles.viewTabText, styles.viewTabTextActive]}>Hole by Hole</Text>
          </View>
          <TouchableOpacity style={styles.viewTab} onPress={onShowFullScorecard}>
            <Text style={styles.viewTabText}>Full Scorecard</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
      >
      {/* Hole Header — compact green bar */}
      <View style={[styles.holeHeader, { backgroundColor: getParColor(currentHole.par) }]}>
        <View>
          <Text style={styles.holeNumber}>Hole {currentHole.number}</Text>
          <Text style={styles.parText}>Par {currentHole.par}</Text>
          {gimmeLimitFeet != null && (
            <Text style={styles.gimmeText}>Gimme inside {gimmeLimitFeet} ft</Text>
          )}
        </View>
        <View style={styles.holeDetails}>
          <Text style={styles.holeDistance}>{currentHole.distance} yds</Text>
          <Text style={styles.strokeIndex}>SI: {currentHole.strokeIndex}</Text>
        </View>
        <View style={styles.cameraWrapper}>
          <TouchableOpacity
            onPress={showCameraTooltip}
            style={styles.cameraButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Scorecard photo"
          >
            <Ionicons
              name={scorecardImageUrl ? 'camera' : 'camera-outline'}
              size={24}
              color={scorecardImageUrl ? '#22c55e' : 'rgba(255,255,255,0.75)'}
            />
          </TouchableOpacity>
          <Animated.View style={[styles.cameraTooltip, { opacity: tooltipOpacity }]} pointerEvents="none">
            <Text style={styles.cameraTooltipText}>{scorecardImageUrl ? 'View / change photo' : 'Add scorecard photo'}</Text>
          </Animated.View>
        </View>
      </View>

      {/* Match context — two stacked lines */}
      {match && (
        <View style={styles.matchContext}>
          <Text style={styles.matchContextText} numberOfLines={2}>
            {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} · {match.course_name || match.course || 'Course'}
          </Text>
          <Text style={styles.matchContextText}>
            {formatDateLocal(match.date || match.match_date)}
            {match.tee_time ? ` at ${formatTeeTime(match.tee_time)}` : ''}
          </Text>
        </View>
      )}

      {/* Hole Progress Dots */}
      {holes.filter(h => h).length > 1 && (
        <View style={styles.holeProgress}>
          {holes.filter(h => h).map(h => {
            const allDone = isBestBall
              ? players.every(p => scores.some(s => s.holeNumber === h?.number && s.playerId === p.id && (s.strokes ?? 0) > 0))
              : scores.some(s => s.holeNumber === h?.number && s.playerId === (player1?.id || '') && (s.strokes ?? 0) > 0) &&
                scores.some(s => s.holeNumber === h?.number && s.playerId === (player2?.id || '') && (s.strokes ?? 0) > 0);
            const isCurrent = h?.number === currentHole?.number;
            return (
              <View
                key={h?.number ?? 'unknown'}
                style={[
                  styles.holeDot,
                  allDone && styles.holeDotComplete,
                  isCurrent && styles.holeDotCurrent,
                ]}
              />
            );
          })}
        </View>
      )}

      {/* Navigation with Points */}
      <View style={styles.navigation}>
        <TouchableOpacity
          style={[styles.navButton, currentHole.number === 1 && styles.navButtonDisabled]}
          onPress={onPreviousHole}
          disabled={currentHole.number === 1}
        >
          <Text style={[styles.navButtonText, currentHole.number === 1 && styles.navButtonTextDisabled]}>← Prev</Text>
        </TouchableOpacity>

        <View style={styles.navPointsContainer}>
          {isBestBall && bestBallLive ? (
            <>
              <Text style={styles.navPointsText}>
                {formatPoints(bestBallLive.yourPoints)} – {formatPoints(bestBallLive.theirPoints)}
              </Text>
              <Text style={styles.navPointsLabel}>Points</Text>
            </>
          ) : (
            <>
              <Text style={styles.navPointsText}>
                {formatPoints(finalTotal.p1)} – {formatPoints(finalTotal.p2)}
              </Text>
              <Text style={styles.navPointsLabel}>Points</Text>
            </>
          )}
        </View>

        <TouchableOpacity
          style={[styles.navButton, currentHole.number === holes.length && styles.navButtonDisabled]}
          onPress={onNextHole}
          disabled={currentHole.number === holes.length}
        >
          <Text style={[styles.navButtonText, currentHole.number === holes.length && styles.navButtonTextDisabled]}>Next →</Text>
        </TouchableOpacity>
      </View>

      {/* Player Scores */}
      {/* Absent banner — 2-player mode only */}
      {!isBestBall && (playerAbsent || opponentAbsent) && (
        <View style={styles.absentBanner}>
          <MaterialCommunityIcons name="account-off" size={16} color="#fff" />
          <Text style={styles.absentBannerText}>
            {playerAbsent && opponentAbsent
              ? 'Both players are absent — no scores recorded'
              : playerAbsent
                ? `${players[0]?.name || 'Player'} is absent — ${players[1]?.name || 'Opponent'} receives ${absentPoints} pts`
                : `${players[1]?.name || 'Opponent'} is absent — ${players[0]?.name || 'Player'} receives ${absentPoints} pts`}
          </Text>
        </View>
      )}

      <View style={styles.playersContainer}>
        {players.map((player, idx) => {
          const isAbsent = !isBestBall && (idx === 0 ? playerAbsent : opponentAbsent);
          const score = getScore(player.id);
          // Best-ball: use per-player full-handicap strokes; normal: head-to-head differential
          const strokeCount = isBestBall && bestBallLive
            ? (bestBallLive.strokesByPlayer[player.id]?.[currentHole.number] || 0)
            : (higherId && player.id === higherId ? (strokeCounts.get(currentHole.number) || 0) : 0);
          const net = score ? calculateNetScore(score, strokeCount) : null;
          const getsStroke = strokeCount > 0;
          const maxScore = getMaxScore(currentHole, player.handicap, match?.nine_played);
          const isCapped = score != null && score > 0 && score > maxScore;
          
          const holePoints = isBestBall ? '' : formatPoints(currentHolePoints[player.id === player1?.id ? 'p1' : 'p2']);

          return (
            <View
              key={player.id}
              style={[styles.playerCard, isAbsent && { opacity: 0.4 }]}
            >
              <View style={styles.playerInfo}>
                <View style={styles.playerNameRow}>
                  {/* On a combo tee, the badge shows the tee box played on THIS hole. */}
                  <TeeBadge
                    teeName={
                      (player.teeId && comboTeeSources[player.teeId]?.[currentHole?.number]) || player.teeName
                    }
                    size="small"
                  />
                  <Text style={[styles.playerName, isAbsent && { textDecorationLine: 'line-through', color: colors.textSecondary }]}>
                    {player.name}
                  </Text>
                  {isAbsent && (
                    <View style={styles.absentBadge}>
                      <Text style={styles.absentBadgeText}>Absent</Text>
                    </View>
                  )}
                  {!isAbsent && getsStroke && (
                    <View style={styles.strokeBadge}>
                      <Text style={styles.strokeText}>+{strokeCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.playerHandicap}>HCP: {player.handicap}</Text>
              </View>

              <View style={styles.scoreRow}>
                {!isReadOnly && !isAbsent && (
                  <TouchableOpacity
                    style={[styles.stepperButton, (score == null || score <= 0) && styles.stepperButtonDisabled]}
                    onPress={() => handleDecrement(player.id)}
                    disabled={score == null || score <= 0}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={`Decrease score for ${player.name}`}
                  >
                    <Text style={styles.stepperButtonText}>−</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.scoreDisplayArea}
                  onPress={(isReadOnly || isAbsent) ? undefined : () => handleScoreDisplayPress(player.id)}
                  disabled={isReadOnly || isAbsent}
                  accessibilityLabel={score ? `Score ${score}, tap to edit` : `No score, tap to enter`}
                >
                  {score != null && score > 0 ? (
                    <>
                      {isCapped ? (
                        <Text style={[styles.scoreDisplay, { color: colors.warning }]}>{score}</Text>
                      ) : (
                        <GrossScore
                          score={score}
                          par={currentHole.par}
                          size={44}
                          textStyle={{ fontSize: 26, fontWeight: '700', lineHeight: 28, textAlign: 'center' }}
                        />
                      )}
                      {net !== null && net < score && (
                        <Text style={styles.netScore}>Net {net}</Text>
                      )}
                      {isCapped && (
                        <Text style={[styles.netScore, { color: colors.warning }]}>Cap {maxScore}</Text>
                      )}
                      <Text style={styles.pointsText}>{holePoints} pt</Text>
                    </>
                  ) : (
                    <Text style={styles.noScore}>—</Text>
                  )}
                </TouchableOpacity>

                {!isReadOnly && (
                  <TouchableOpacity
                    style={[styles.stepperButton, score != null && score >= 15 && styles.stepperButtonDisabled]}
                    onPress={() => handleIncrement(player.id)}
                    disabled={score != null && score >= 15}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={`Increase score for ${player.name}`}
                  >
                    <Text style={styles.stepperButtonText}>+</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
      </View>

      {/* Result Section for Completed Matches — 2-player mode only */}
      {isReadOnly && !isBestBall && (
        <View style={styles.resultSection}>
          <Text style={styles.resultText}>
            {(() => {
              // Use the same finalTotal calculation (includes winner bonus)
              const player1Points = finalTotal.p1;
              const player2Points = finalTotal.p2;
              
              if (player1Points === player2Points) {
                return `Match Tied (${formatPoints(player1Points)}-${formatPoints(player2Points)})`;
              } else if (player1Points > player2Points) {
                return `${player1?.name || 'Player 1'} wins (${formatPoints(player1Points)}-${formatPoints(player2Points)})`;
              } else {
                return `${player2?.name || 'Player 2'} wins (${formatPoints(player2Points)}-${formatPoints(player1Points)})`;
              }
            })()}
          </Text>
        </View>
      )}

      {/* Quick Score Buttons (optional) */}
      {showQuickEntry && (
        <View style={styles.quickScoreContainer}>
          <Text style={styles.quickScoreTitle}>Quick Entry</Text>
          <View style={styles.quickScoreButtons}>
            {[currentHole.par - 2, currentHole.par - 1, currentHole.par, currentHole.par + 1, currentHole.par + 2].map(strokes => (
              <TouchableOpacity
                key={strokes}
                style={[
                  styles.quickScoreButton,
                  strokes === currentHole.par && styles.quickScoreButtonPar
                ]}
                onPress={() => {
                  const pid = selectedPlayerId || players?.[0]?.id;
                  if (pid) {
                    onScoreChange?.(currentHole.number, pid, strokes);
                  }
                }}
              >
                <Text style={[
                  styles.quickScoreButtonText,
                  strokes === currentHole.par && styles.quickScoreButtonTextPar
                ]}>
                  {strokes}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      </ScrollView>

      {/* ScorePad Modal */}
      <ScorePad
        visible={scorePadVisible}
        initialValue={selectedPlayerId ? getScore(selectedPlayerId) : null}
        onConfirm={confirmScore}
        onCancel={() => setScorePadVisible(false)}
      />
    </View>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.xl,
  },
  holeHeader: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matchContext: {
    flexDirection: 'column',
    gap: 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  matchContextText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  headerInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
  },
  parText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 2,
  },
  gimmeText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#FFFFFF',
    opacity: 0.9,
    marginTop: 2,
  },
  pointsTotalContainer: {
    alignItems: 'flex-end',
    marginLeft: Spacing.md,
  },
  pointsTotal: {
    color: '#FFFFFF',
    fontSize: 22,
    textAlign: 'center',
  },
  pointsText: {
    fontSize: 13,
    marginTop: 2,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  holeInfo: {
    alignItems: 'flex-start',
  },
  holeNumber: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  holePar: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 4,
  },
  holeDetails: {
    alignItems: 'flex-end',
  },
  holeDistance: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'right',
  },
  strokeIndex: {
    fontSize: 13,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
    textAlign: 'right',
  },
  cameraWrapper: {
    alignItems: 'flex-end',
    marginLeft: 4,
  },
  cameraButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cameraTooltip: {
    position: 'absolute',
    top: 30,
// ... (rest of the code remains the same)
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
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  navPointsContainer: {
    alignItems: 'center',
    flex: 1,
    marginHorizontal: Spacing.md,
  },
  navPointsText: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.textPrimary,
  },
  navPointsLabel: {
    fontSize: 11,
    marginTop: 1,
    textAlign: 'center',
    color: colors.textPrimary,
    fontWeight: '500',
  },
  navButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  navButtonDisabled: {
    backgroundColor: colors.borderLight,
  },
  navButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  navButtonTextDisabled: {
    color: colors.textLight,
  },
  playersContainer: {
    flex: 1,
    padding: Spacing.md,
  },
  
  playerCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  playerCardSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  playerInfo: {
    flex: 1,
  },
  playerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  playerName: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  playerHandicap: {
    fontSize: 13,
    fontWeight: '400',
    color: colors.textSecondary,
    marginTop: 2,
  },
  absentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#c62828',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  absentBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  absentBadge: {
    backgroundColor: '#c62828',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  absentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fff',
  },
  strokeBadge: {
    backgroundColor: colors.warning,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  strokeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scoreContainer: {
    alignItems: 'center',
    minWidth: 80,
  },
  scoreDisplay: {
    fontSize: 36,
    fontWeight: '700',
    color: '#1a1a1a',
    lineHeight: 40,
  },
  netScore: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 1,
  },
  parDiffText: {
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  scoreDiff: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: 4,
  },
  noScore: {
    fontSize: 16,
    fontWeight: '400',
    color: colors.textLight,
    textAlign: 'center',
  },
  quickScoreContainer: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  quickScoreTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  quickScoreButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  quickScoreButton: {
    backgroundColor: colors.borderLight,
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickScoreButtonPar: {
    backgroundColor: colors.primary,
  },
  quickScoreButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  quickScoreButtonTextPar: {
    color: colors.textOnPrimary,
  },
  // Exit header styles
  exitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.primary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  exitButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textOnPrimary,
  },
  exitTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textOnPrimary,
    textAlign: 'center',
  },
  exitButtonPlaceholder: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Read-only styles for completed matches (no opacity reduction — just neutral bg)
  readOnlyCard: {
    backgroundColor: colors.backgroundSecondary,
  },
  // Result section styles
  resultSection: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#e0e7ff',
    borderRadius: 8,
    padding: Spacing.md,
    margin: Spacing.md,
    alignItems: 'center',
  },
  resultText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e40af',
    textAlign: 'center',
  },
  // Hole progress dots
  holeProgress: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 7,
    backgroundColor: colors.backgroundSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  holeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#cbd5e1',
    borderWidth: 0,
  },
  holeDotComplete: {
    backgroundColor: '#475569',
  },
  holeDotCurrent: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: colors.primary,
    borderWidth: 0,
  },
  // Inline stepper
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonDisabled: {
    backgroundColor: colors.borderLight,
  },
  stepperButtonText: {
    fontSize: 26,
    fontWeight: '300',
    color: '#fff',
    lineHeight: 30,
    textAlign: 'center',
  },
  scoreDisplayArea: {
    alignItems: 'center',
    minWidth: 64,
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
