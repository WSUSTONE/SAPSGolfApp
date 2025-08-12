import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Alert,
  SafeAreaView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing } from '../../styles/theme';
import { createTextStyle } from '../../styles/styleUtils';
import ScorePad from './ScorePad';
import { CommonStyles } from '../../styles/CommonStyles';

interface Player {
  id: string;
  name: string;
  firstName?: string;
  handicap: number;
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
  onSave?: () => void;
  isSaving?: boolean;
  match?: any;
  showQuickEntry?: boolean;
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
  onSave,
  isSaving,
  match,
  showQuickEntry = false,
}) => {
  const screenHeight = Dimensions.get('window').height;
  const insets = useSafeAreaInsets();
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(players?.[0]?.id || null);
  const [scorePadVisible, setScorePadVisible] = useState(false);
  const [pendingPlayerId, setPendingPlayerId] = useState<string | null>(null);
  
  // Unified stroke allocation (same logic as HorizontalScorecardView)
  const getStrokeCountsPerHole = (
    playerHandicap: number,
    opponentHandicap: number,
    strokeIndexes: number[]
  ): Map<number, number> => {
    const strokeCounts = new Map<number, number>();
    const handicapDiff = Math.abs(playerHandicap - opponentHandicap);
    const playerGetsStrokes = playerHandicap > opponentHandicap;
    if (handicapDiff === 0) return strokeCounts;
    const sortedHoles = strokeIndexes
      .map((si, index) => ({ holeNumber: index + 1, strokeIndex: si }))
      .sort((a, b) => a.strokeIndex - b.strokeIndex);
    for (let i = 0; i < Math.min(handicapDiff, 9); i++) {
      const hole = sortedHoles[i];
      if (playerGetsStrokes) {
        strokeCounts.set(hole.holeNumber, 1);
      }
    }
    return strokeCounts;
  };

  const player1 = players[0];
  const player2 = players[1];
  const strokeIndexes = holes && holes.length > 0 ? holes.map(h => h.strokeIndex) : [currentHole.strokeIndex];
  // Compute strokes: award to the higher-handicap player regardless of order
  const p1hcp = player1?.handicap || 0;
  const p2hcp = player2?.handicap || 0;
  const higherId = p1hcp > p2hcp ? (player1?.id || '') : (p2hcp > p1hcp ? (player2?.id || '') : '');
  const strokeCounts = getStrokeCountsPerHole(
    p1hcp >= p2hcp ? p1hcp : p2hcp,
    p1hcp >= p2hcp ? p2hcp : p1hcp,
    strokeIndexes
  );
  
  const getScore = (playerId: string): number | null => {
    const score = scores.find(s => s.holeNumber === currentHole.number && s.playerId === playerId);
    return score ? score.strokes : null;
  };

  const calculateNetScore = (grossScore: number, strokeCount: number): number => {
    if (!grossScore || grossScore <= 0) return 0;
    return Math.max(1, grossScore - strokeCount);
  };

  const getScoreColor = (strokes: number, par: number) => {
    const diff = strokes - par;
    if (diff < 0) return Colors.error;     // Under par = red
    if (diff === 0) return Colors.info;    // Par = blue
    return Colors.textPrimary;             // Over par = black
  };

  const getParColor = (par: number) => {
    switch (par) {
      case 3: return Colors.info;
      case 4: return Colors.success;
      case 5: return Colors.warning;
      default: return Colors.textPrimary;
    }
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
  const runningTotal = holes.reduce(
    (acc, h) => {
      const points = calcHolePoints(h.number);
      return {
        p1: acc.p1 + points.p1,
        p2: acc.p2 + points.p2,
      };
    },
    { p1: 0, p2: 0 }
  );
  
  const handleScorePress = (playerId: string) => {
    setSelectedPlayerId(playerId);
    setPendingPlayerId(playerId);
    setScorePadVisible(true);
  };

  const confirmScore = (strokes: number) => {
    const pid = pendingPlayerId || selectedPlayerId || players?.[0]?.id;
    if (pid) {
      onScoreChange?.(currentHole.number, pid, strokes);
    }
    setScorePadVisible(false);
    setPendingPlayerId(null);
  };

  return (
    <View style={styles.container}>
      {/* Exit/Close Header with Safe Area */}
      <View style={[styles.exitHeader, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={onClose} style={styles.exitButton}>
          <Text style={styles.exitButtonText}>✕ Close</Text>
        </TouchableOpacity>
        
        <Text style={styles.exitTitle}>Hole-by-Hole Scoring</Text>
        
        <TouchableOpacity onPress={onSave} style={styles.exitButton} disabled={isSaving}>
          <Text style={styles.exitButtonText}>
            {isSaving ? 'Saving...' : '💾 Save'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Hole Header */}
      <View style={[styles.holeHeader, { backgroundColor: getParColor(currentHole.par) }]}>
        <View style={styles.headerInfo}>
          <View>
            <Text style={styles.holeNumber}>Hole {currentHole.number}</Text>
            <Text style={[styles.parText, { color: getParColor(currentHole.par) }]}>
              Par {currentHole.par}
            </Text>
          </View>
        </View>
        <View style={styles.holeDetails}>
          <Text style={styles.holeDistance}>{currentHole.distance} yards</Text>
          <Text style={styles.strokeIndex}>Stroke Index: {currentHole.strokeIndex}</Text>
        </View>
      </View>

      {/* Match context header (standardized) */}
      {match && (
        <View style={{ paddingHorizontal: Spacing.md, paddingVertical: 8, backgroundColor: Colors.cardBackground, borderBottomColor: Colors.borderLight, borderBottomWidth: 1 }}>
          <View style={CommonStyles.infoRow}>
            <Text style={CommonStyles.infoText} numberOfLines={1} ellipsizeMode="tail">
              📍{(match.nine_played === 'back' ? 'Back 9' : 'Front 9')} {match.course_name || match.course || 'Course'}
            </Text>
          </View>
          <View style={CommonStyles.infoRow}>
            <Text style={CommonStyles.infoText}>
              📅 {match.tee_time ? new Date(match.tee_time).toLocaleDateString() : (match.match_date ? new Date(match.match_date).toLocaleDateString() : 'Unknown date')}
              {' '}at{' '}
              {match.tee_time ? new Date(match.tee_time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : (match.match_time ? match.match_time : '')}
            </Text>
          </View>
        </View>
      )}

      {/* Navigation with Points */}
      <View style={styles.navigation}>
        <TouchableOpacity 
          style={[styles.navButton, currentHole.number === 1 && styles.navButtonDisabled]}
          onPress={onPreviousHole}
          disabled={currentHole.number === 1}
        >
          <Text style={[styles.navButtonText, currentHole.number === 1 && styles.navButtonTextDisabled]}>
            ← Prev
          </Text>
        </TouchableOpacity>
        
        <View style={styles.navPointsContainer}>
          <Text style={styles.navPointsText}>
            {formatPoints(runningTotal.p1)}{' - '}{formatPoints(runningTotal.p2)}
          </Text>
        </View>
        
        <TouchableOpacity 
          style={[styles.navButton, currentHole.number === 18 && styles.navButtonDisabled]}
          onPress={onNextHole}
          disabled={currentHole.number === 18}
        >
          <Text style={[styles.navButtonText, currentHole.number === 18 && styles.navButtonTextDisabled]}>
            Next →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Player Scores */}
      <View style={styles.playersContainer}>
        {players.map(player => {
          const score = getScore(player.id);
          const strokeCount = higherId && player.id === higherId
            ? (strokeCounts.get(currentHole.number) || 0)
            : 0;
          const net = score ? calculateNetScore(score, strokeCount) : null;
          const getsStroke = strokeCount > 0;
          
          return (
            <TouchableOpacity
              key={player.id}
              style={[
                styles.playerCard,
                selectedPlayerId === player.id && { borderWidth: 2, borderColor: Colors.primary }
              ]}
              onPress={() => handleScorePress(player.id)}
            >
              <View style={styles.playerInfo}>
                <Text style={styles.playerName}>{player.name}</Text>
                <Text style={styles.playerHandicap}>Handicap: {player.handicap}</Text>
                {getsStroke && (
                  <View style={styles.strokeBadge}>
                    <Text style={styles.strokeText}>Stroke</Text>
                  </View>
                )}
              </View>
              <View style={styles.scoreContainer}>
                {score ? (
                  <>
                    <Text
                      style={[
                        styles.scoreDisplay,
                        { color: getScoreColor(score, currentHole.par) },
                      ]}
                    >
                      {net !== null && net < score ? `${score}/${net}` : score}
                    </Text>
                    <Text style={styles.pointsText}>
                      {formatPoints(currentHolePoints[player.id === player1?.id ? 'p1' : 'p2'])} pt
                    </Text>
                  </>
                ) : (
                  <Text style={styles.noScore}>Tap to enter score</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>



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

      {/* ScorePad Modal */}
      <ScorePad
        visible={scorePadVisible}
        initialValue={selectedPlayerId ? getScore(selectedPlayerId) : null}
        onConfirm={confirmScore}
        onCancel={() => { setScorePadVisible(false); setPendingPlayerId(null); }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  holeHeader: {
    padding: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
  },
  parText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 4,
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
    fontSize: 20,
    marginTop: 8,
    textAlign: 'center',
  },
  holeInfo: {
    alignItems: 'flex-start',
  },
  holeNumber: {
    fontSize: 28,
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
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  strokeIndex: {
    fontSize: 16,
    fontWeight: '400',
    color: '#FFFFFF',
    marginTop: 4,
  },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  navPointsContainer: {
    alignItems: 'center',
    flex: 1,
    marginHorizontal: Spacing.md,
  },
  navPointsText: {
    fontSize: 20,
    textAlign: 'center',
    color: Colors.textPrimary,
  },
  navPointsLabel: {
    ...createTextStyle('caption', 'textSecondary'),
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
  navButton: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
  },
  navButtonDisabled: {
    backgroundColor: Colors.borderLight,
  },
  navButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  navButtonTextDisabled: {
    color: Colors.textLight,
  },
  playersContainer: {
    flex: 1,
    padding: Spacing.md,
  },
  
  playerCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    minHeight: 80,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  playerHandicap: {
    fontSize: 16,
    fontWeight: '400',
    color: '#666666',
    marginTop: 4,
  },
  strokeBadge: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 12,
    marginTop: Spacing.xs,
    alignSelf: 'flex-start',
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
    fontSize: 48,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  parDiffText: {
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  scoreDiff: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 4,
  },
  noScore: {
    fontSize: 16,
    fontWeight: '400',
    color: '#999999',
    textAlign: 'center',
  },
  quickScoreContainer: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  quickScoreTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666666',
    textAlign: 'center',
    marginBottom: 8,
  },
  quickScoreButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  quickScoreButton: {
    backgroundColor: Colors.borderLight,
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickScoreButtonPar: {
    backgroundColor: Colors.primary,
  },
  quickScoreButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  quickScoreButtonTextPar: {
    color: Colors.textOnPrimary,
  },
  // Exit header styles
  exitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.primary,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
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
    color: Colors.textOnPrimary,
  },
  exitTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textOnPrimary,
    textAlign: 'center',
  },
});
