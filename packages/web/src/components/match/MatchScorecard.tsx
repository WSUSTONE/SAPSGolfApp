import React, { useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import GolfCourseIcon from '@mui/icons-material/GolfCourse';
import { useAuth } from '../../contexts/AuthContext';
import { MatchStatus, NinePlayed, parseDateLocal } from '@saps-golf/core';
import { HoleNumber } from '@saps-golf/core/types/scoreTypes';
import { getStrokeCountsPerHole } from '@saps-golf/core/utils/scoreCalculations';
import { ScoreRow } from './ScoreRow';
import { PointsRow } from './PointsRow';
import { ScorecardUpload } from './ScorecardUpload';
import { usePlayerMatchData } from './hooks/usePlayerMatchData';
import { useScoreManagement } from './hooks/useScoreManagement';

const MatchScorecard: React.FC = (): React.ReactElement | null => {
  const { id: playerMatchId } = useParams<{ id: string }>();
  const { user, isAdmin: userIsAdmin, adminModeEnabled } = useAuth();
  const navigate = useNavigate();
  
  // Data fetching hook
  const { playerMatch, playerScores, opponentScores, holes, loading, error, refetch } = usePlayerMatchData(playerMatchId);

  // Scorecard image state — initialize from DB, then track local changes
  const [scorecardImageUrl, setScorecardImageUrl] = useState<string | null>(
    null
  );
  const playerMatchId_prev = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    if (playerMatch && playerMatch.id !== playerMatchId_prev.current) {
      playerMatchId_prev.current = playerMatch.id;
      setScorecardImageUrl(playerMatch.scorecard_image_url ?? null);
    }
  }, [playerMatch]);

  // Score management hook
  const {
    saving, confirming, canEditScores, editingScore, playerConfirmed, opponentConfirmed,
    showSaveSuccess, showSaveError, saveError,
    handleScoreSave, handleConfirmScorecard, handleAdminConfirmBoth, handleReopenMatch,
    setEditingScore, clearSaveError
  } = useScoreManagement({
    playerMatchId, playerMatch, playerScores, opponentScores, holes,
    onDataRefresh: refetch
  });

  // Calculate stroke counts for display
  const { playerStrokeHoles, opponentStrokeHoles } = useMemo(() => {
    if (!playerMatch || !holes.length) {
      return { playerStrokeHoles: [], opponentStrokeHoles: [] };
    }

    // player_handicap and opponent_handicap should contain the 9-hole course handicaps calculated for this match
    // The issue is that the database is storing handicap indexes instead of course handicaps
    const playerNineHoleHandicap = playerMatch.player_handicap ?? 0;
    const opponentNineHoleHandicap = playerMatch.opponent_handicap ?? 0;
    
    const strokeIndexes = holes.map(h => h.strokeIndex);

    const playerStrokeCounts = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(playerNineHoleHandicap, opponentNineHoleHandicap, strokeIndexes)
      : new Map<number, number>();

    const opponentStrokeCounts = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(opponentNineHoleHandicap, playerNineHoleHandicap, strokeIndexes)
      : new Map<number, number>();

    // Convert stroke counts to arrays for backward compatibility with ScoreRow
    const playerStrokeHoles: number[] = [];
    playerStrokeCounts.forEach((count, holeNumber) => {
      for (let i = 0; i < count; i++) {
        playerStrokeHoles.push(holeNumber);
      }
    });

    const opponentStrokeHoles: number[] = [];
    opponentStrokeCounts.forEach((count, holeNumber) => {
      for (let i = 0; i < count; i++) {
        opponentStrokeHoles.push(holeNumber);
      }
    });

    return { playerStrokeHoles, opponentStrokeHoles };
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, holes]);

  // Calculate totals for player and opponent
  const playerTotal = Object.values<number | null>(playerScores).reduce<number>(
    (sum: number, score: number | null) => sum + (score || 0), 
    0
  );
  const opponentTotal = Object.values<number | null>(opponentScores).reduce<number>(
    (sum: number, score: number | null) => sum + (score || 0), 
    0
  );

  const statusString = playerMatch?.status as string;
  const isMatchCompleted = statusString === MatchStatus.Completed;

  // Navigate back to matches
  const goBack = useCallback((): void => {
    if (playerMatch?.match_id) {
      navigate(`/matchDetails/${playerMatch.match_id}`);
    } else {
      navigate('/matches');
    }
  }, [navigate, playerMatch?.match_id]);

  if (!user) return null;

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box m={2}>
        <Alert severity="error">{error}</Alert>
        {saveError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {saveError}
          </Alert>
        )}
        <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mt: 2 }}>
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (!playerMatch) {
    return (
      <Box m={2}>
        <Alert severity="warning">Match data not found.</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mt: 2 }}>
          Back to Matches
        </Button>
      </Box>
    );
  }

  const playerPoints = playerMatch?.points || 0;
  const opponentPoints = playerMatch?.opponent_points || 0;
  const resultText = (() => {
    if (playerPoints > 0 || opponentPoints > 0) {
      if (playerPoints === opponentPoints) return `Tied  ${playerPoints} – ${opponentPoints}`;
      if (playerPoints > opponentPoints) return `${playerMatch.player_name} wins  ${playerPoints} – ${opponentPoints}`;
      return `${playerMatch.opponent_name?.trim() || 'Opponent'} wins  ${opponentPoints} – ${playerPoints}`;
    }
    return null;
  })();

  return (
    <Box sx={{ p: { xs: 1, sm: 2 } }}>
      {/* Success/Error Messages */}
      {showSaveSuccess && (
        <Alert severity="success" sx={{ mb: 2 }}>Score saved successfully!</Alert>
      )}
      {showSaveError && saveError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={clearSaveError}>{saveError}</Alert>
      )}

      {/* Back button */}
      <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mb: 1.5 }} size="small">
        Back to Matches
      </Button>

      {/* Match Info Card */}
      <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: 2 }}>
        {/* Player vs Opponent */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Box sx={{ textAlign: 'center', flex: 1 }}>
            <Typography variant="h6" fontWeight="700" color="primary">
              {playerMatch.player_name || 'Player'}
            </Typography>
            <Typography variant="caption" color="text.secondary">HCP {playerMatch.player_handicap ?? '—'}</Typography>
          </Box>
          <Typography variant="h5" fontWeight="800" color="text.secondary" sx={{ px: 1 }}>vs</Typography>
          <Box sx={{ textAlign: 'center', flex: 1 }}>
            <Typography variant="h6" fontWeight="700" color="primary">
              {playerMatch.opponent_name?.trim() || 'Opponent'}
            </Typography>
            <Typography variant="caption" color="text.secondary">HCP {playerMatch.opponent_handicap ?? '—'}</Typography>
          </Box>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Course / Date row */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
          <GolfCourseIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
          <Typography variant="body2" color="text.secondary">
            {playerMatch.course_name} · {playerMatch.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
          </Typography>
          <Typography variant="body2" color="text.secondary">·</Typography>
          <Typography variant="body2" color="text.secondary">
            {parseDateLocal(playerMatch.date)?.toLocaleDateString()}
          </Typography>
          {playerMatch.tee_time && (
            <>
              <Typography variant="body2" color="text.secondary">·</Typography>
              <Typography variant="body2" color="text.secondary">
                {(() => {
                  try {
                    const d = new Date(playerMatch.tee_time);
                    if (!isNaN(d.getTime())) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  } catch {}
                  return playerMatch.tee_time;
                })()}
              </Typography>
            </>
          )}
        </Box>

        {/* Result banner */}
        {resultText && (
          <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'center' }}>
            <Chip
              icon={<EmojiEventsIcon />}
              label={resultText}
              color={isMatchCompleted ? 'success' : 'primary'}
              variant={isMatchCompleted ? 'filled' : 'outlined'}
              sx={{ fontWeight: 700, fontSize: '0.85rem' }}
            />
          </Box>
        )}
      </Paper>

      {/* Scorecard Photo Upload */}
      {playerMatchId && (
        <ScorecardUpload
          playerMatchId={playerMatchId}
          existingImageUrl={scorecardImageUrl}
          canEdit={canEditScores}
          onImageUploaded={(url) => setScorecardImageUrl(url)}
          onImageRemoved={() => setScorecardImageUrl(null)}
        />
      )}

      {/* Scorecard Table */}
      <TableContainer component={Paper} sx={{ mb: 2, borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: 'primary.main' }}>
              <TableCell sx={{ color: 'white', fontWeight: 700 }}>Hole</TableCell>
              {holes.map(hole => (
                <TableCell key={hole.number} align="center" sx={{ color: 'white', fontWeight: 700 }}>{hole.number}</TableCell>
              ))}
              <TableCell align="center" sx={{ color: 'white', fontWeight: 700 }}>{playerMatch.nine_played === NinePlayed.Front ? 'Out' : 'In'}</TableCell>
            </TableRow>
            <TableRow sx={{ backgroundColor: 'rgba(25,118,210,0.08)' }}>
              <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.75rem' }}>Par</TableCell>
              {holes.map(hole => (
                <TableCell key={`par-${hole.number}`} align="center" sx={{ fontWeight: 600, fontSize: '0.75rem' }}>{hole.par}</TableCell>
              ))}
              <TableCell align="center" sx={{ fontWeight: 700 }}>
                {holes.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
            </TableRow>
            <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.02)' }}>
              <TableCell sx={{ color: 'text.disabled', fontSize: '0.7rem' }}>SI</TableCell>
              {holes.map(hole => (
                <TableCell key={`stroke-index-${hole.number}`} align="center" sx={{ color: 'text.disabled', fontSize: '0.7rem' }}>
                  {hole.strokeIndex}
                </TableCell>
              ))}
              <TableCell align="center" sx={{ color: 'text.disabled', fontSize: '0.7rem' }}>—</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {/* Normalize holes to positional 1-9 for ScoreRow/PointsRow lookup.
                Back nine holes have hole.number 10-18 but ScoreRow iterates 1-9. */}
            {(() => {
              const normalizedHoles = holes.map((hole, idx) => ({
                hole_number: idx + 1,
                par: hole.par || 4,
                stroke_index: hole.strokeIndex || 1,
              }));
              return (
                <>
                  {/* Player Score Row */}
                  <ScoreRow
                    player={{
                      id: playerMatch.player_id,
                      name: playerMatch.player_name || 'Player',
                      handicap: playerMatch.player_handicap ?? 0
                    }}
                    fullHandicap={playerMatch.player_handicap ?? 0}
                    ninePlayed={playerMatch.nine_played}
                    scores={playerScores}
                    isEditable={canEditScores && !saving}
                    isEditing={editingScore?.playerId === playerMatch.player_id}
                    editingScore={editingScore}
                    strokeHoles={playerStrokeHoles}
                    holes={normalizedHoles}
                    total={playerTotal}
                    onScoreClick={(holeNumber, score, playerId) => {
                      setEditingScore({ 
                        holeNumber: holeNumber as HoleNumber,
                        score: score,
                        playerId
                      });
                    }}
                    onScoreChange={(value) => {
                      if (!editingScore) return;
                      setEditingScore({ ...editingScore, score: value });
                    }}
                    onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                      handleScoreSave(holeNumber as HoleNumber, score, playerId);
                    }}
                    onEditCancel={() => setEditingScore(null)}
                  />

                  {/* Player Points Row */}
                  <PointsRow
                    playerName={playerMatch.player_name || 'Player'}
                    playerScores={playerScores}
                    opponentScores={opponentScores}
                    playerStrokeHoles={playerStrokeHoles}
                    opponentStrokeHoles={opponentStrokeHoles}
                    holes={normalizedHoles}
                    isPlayerRow={true}
                  />

                  {/* Opponent Score Row */}
                  {playerMatch.opponent_id && (
                    <>
                      <ScoreRow
                        player={{
                          id: playerMatch.opponent_id,
                          name: playerMatch.opponent_name?.trim() || 'Opponent',
                          handicap: playerMatch.opponent_handicap ?? 0
                        }}
                        fullHandicap={playerMatch.opponent_handicap ?? 0}
                        ninePlayed={playerMatch.nine_played}
                        scores={opponentScores}
                        isEditable={canEditScores && !saving}
                        isEditing={editingScore?.playerId === playerMatch.opponent_id}
                        editingScore={editingScore}
                        strokeHoles={opponentStrokeHoles}
                        holes={normalizedHoles}
                        total={opponentTotal}
                        onScoreClick={(holeNumber, score, playerId) => {
                          setEditingScore({ 
                            holeNumber: holeNumber as HoleNumber,
                            score: score,
                            playerId
                          });
                        }}
                        onScoreChange={(value) => {
                          if (!editingScore) return;
                          setEditingScore({ ...editingScore, score: value });
                        }}
                        onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                          handleScoreSave(holeNumber as HoleNumber, score, playerId);
                        }}
                        onEditCancel={() => setEditingScore(null)}
                      />

                      {/* Opponent Points Row */}
                      <PointsRow
                        playerName={playerMatch.opponent_name?.trim() || 'Opponent'}
                        playerScores={playerScores}
                        opponentScores={opponentScores}
                        playerStrokeHoles={playerStrokeHoles}
                        opponentStrokeHoles={opponentStrokeHoles}
                        holes={normalizedHoles}
                        isPlayerRow={false}
                      />
                    </>
                  )}
                </>
              );
            })()}

          </TableBody>
        </Table>
      </TableContainer>

      {/* Confirmation Card — outside the table for clean layout */}
      {!isMatchCompleted && (
        <Paper elevation={1} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: 2, backgroundColor: 'rgba(25,118,210,0.04)', border: '1px solid rgba(25,118,210,0.15)' }}>
          <Typography variant="subtitle2" fontWeight="700" color="primary" gutterBottom>
            Confirm Scorecard
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Player */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" color="text.secondary">{playerMatch.player_name}:</Typography>
              {playerConfirmed ? (
                <Typography variant="body2" color="success.main" fontWeight="700">✓ Confirmed</Typography>
              ) : (
                <Button size="small" variant="outlined" color="primary" disabled={confirming} onClick={() => handleConfirmScorecard('player')}>
                  Confirm
                </Button>
              )}
            </Box>
            {/* Opponent */}
            {playerMatch.opponent_id && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  {playerMatch.opponent_name?.trim() || 'Opponent'}:
                </Typography>
                {opponentConfirmed ? (
                  <Typography variant="body2" color="success.main" fontWeight="700">✓ Confirmed</Typography>
                ) : (
                  <Button size="small" variant="outlined" color="primary" disabled={confirming} onClick={() => handleConfirmScorecard('opponent')}>
                    Confirm
                  </Button>
                )}
              </Box>
            )}
            {/* Admin controls */}
            {userIsAdmin && adminModeEnabled && (!playerConfirmed || !opponentConfirmed) && (
              <Button size="small" variant="contained" color="warning" disabled={confirming} onClick={handleAdminConfirmBoth}>
                Admin: Confirm Both
              </Button>
            )}
            {playerConfirmed && opponentConfirmed && (
              <Typography variant="body2" color="success.main" fontWeight="700">🎉 Match Complete!</Typography>
            )}
          </Box>
        </Paper>
      )}

      {/* Admin reopen — shown when completed */}
      {userIsAdmin && adminModeEnabled && isMatchCompleted && (
        <Box sx={{ mb: 2 }}>
          <Button size="small" variant="outlined" color="error" disabled={confirming} onClick={handleReopenMatch}>
            Reopen Match
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default MatchScorecard;
