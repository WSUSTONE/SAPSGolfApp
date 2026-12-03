import React, { useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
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
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import GolfCourseIcon from '@mui/icons-material/GolfCourse';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import { useAuth } from '../../contexts/AuthContext';
import { MatchStatus, NinePlayed, parseDateLocal } from '@saps-golf/core';
import { HoleNumber } from '@saps-golf/core/types/scoreTypes';
import { getStrokeCountsPerHole } from '@saps-golf/core/utils/scoreCalculations';
import { ScoreRow } from './ScoreRow';
import { PointsRow } from './PointsRow';
import { ScorecardUpload } from './ScorecardUpload';
import { usePlayerMatchData } from './hooks/usePlayerMatchData';
import { useMatchPointRules } from '../../hooks/useMatchPointRules';
import { useScoreManagement } from './hooks/useScoreManagement';

const MatchScorecard: React.FC = (): React.ReactElement | null => {
  const { id: playerMatchId } = useParams<{ id: string }>();
  const { user, player, isAdmin: userIsAdmin, adminModeEnabled } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Data fetching hook
  const { playerMatch, playerScores, opponentScores, holes, loading, error, refetch, patchPlayerMatch } = usePlayerMatchData(playerMatchId);
  const pointRules = useMatchPointRules({ matchId: playerMatch?.match_id ?? null });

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
  const [absentDialogOpen, setAbsentDialogOpen] = useState(false);

  const {
    saving, confirming, canEditScores, playerConfirmed, opponentConfirmed,
    showSaveSuccess, showSaveError, saveError,
    handleScoreSave, handleConfirmScorecard, handleAdminConfirmBoth, handleReopenMatch,
    handleForceComplete, handleMarkSelfAbsent, handleMarkBothAbsent,
    clearSaveError
  } = useScoreManagement({
    playerMatchId, playerMatch, playerScores, opponentScores, holes,
    onDataRefresh: refetch,
    onPatchPlayerMatch: patchPlayerMatch,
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
    const ninePlayed = playerMatch.nine_played ?? undefined;

    const playerStrokeCounts = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(playerNineHoleHandicap, opponentNineHoleHandicap, strokeIndexes, ninePlayed)
      : new Map<number, number>();

    const opponentStrokeCounts = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(opponentNineHoleHandicap, playerNineHoleHandicap, strokeIndexes, ninePlayed)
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
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, playerMatch?.nine_played, holes]);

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

  // True when the currently logged-in player is the 'player' side of this row
  // (each player views their own player_match row, so this is the common case)
  const isSelfPlayer = !!(player?.id && playerMatch?.player_id === player.id);
  const isSelfOpponent = !!(player?.id && playerMatch?.opponent_id === player.id);
  const isAdminActive = !!(userIsAdmin && adminModeEnabled);
  // A non-admin can only confirm their own side
  const canConfirmPlayer = isAdminActive || isSelfPlayer;
  const canConfirmOpponent = isAdminActive || isSelfOpponent;
  const alreadyMarkedAbsent = !!(playerMatch as any)?.player_absent;
  const playerIsAbsent = !!(playerMatch as any)?.player_absent;
  const opponentIsAbsent = !!(playerMatch as any)?.opponent_absent;

  // Navigate back — return to admin score entry if navigated from there
  const goBack = useCallback((): void => {
    const state = location.state as any;
    if (state?.adminReturn) {
      navigate('/admin/score-entry', { state: { weekNumber: state.weekNumber } });
    } else if (playerMatch?.match_id) {
      navigate(`/matchDetails/${playerMatch.match_id}`);
    } else {
      navigate('/matches');
    }
  }, [navigate, location.state, playerMatch?.match_id]);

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
        {(location.state as any)?.adminReturn ? 'Back to Score Entry' : 'Back to Matches'}
      </Button>

      {/* Match Info Card */}
      <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: 2 }}>
        {/* Player vs Opponent */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Box sx={{ textAlign: 'center', flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75 }}>
              <Typography variant="h6" fontWeight="700" color={playerIsAbsent ? 'text.disabled' : 'primary'}
                sx={playerIsAbsent ? { textDecoration: 'line-through' } : {}}>
                {playerMatch.player_name || 'Player'}
              </Typography>
              {playerIsAbsent && (
                <Chip icon={<PersonOffIcon sx={{ fontSize: '0.85rem !important' }} />} label="Absent" size="small" color="error" variant="filled" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }} />
              )}
            </Box>
            <Typography variant="caption" color="text.secondary">HCP {playerMatch.player_handicap ?? '—'}</Typography>
          </Box>
          <Typography variant="h5" fontWeight="800" color="text.secondary" sx={{ px: 1 }}>vs</Typography>
          <Box sx={{ textAlign: 'center', flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75 }}>
              <Typography variant="h6" fontWeight="700" color={opponentIsAbsent ? 'text.disabled' : 'primary'}
                sx={opponentIsAbsent ? { textDecoration: 'line-through' } : {}}>
                {playerMatch.opponent_name?.trim() || 'Opponent'}
              </Typography>
              {opponentIsAbsent && (
                <Chip icon={<PersonOffIcon sx={{ fontSize: '0.85rem !important' }} />} label="Absent" size="small" color="error" variant="filled" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }} />
              )}
            </Box>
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
                      name: playerIsAbsent ? `${playerMatch.player_name} (Absent)` : (playerMatch.player_name || 'Player'),
                      handicap: playerMatch.player_handicap ?? 0,
                      teeName: playerMatch.tee_name
                    }}
                    fullHandicap={playerMatch.player_handicap ?? 0}
                    ninePlayed={playerMatch.nine_played}
                    scores={playerScores}
                    isEditable={canEditScores && !saving && !playerIsAbsent}
                    tabIndexBase={1}
                    strokeHoles={playerStrokeHoles}
                    holes={normalizedHoles}
                    total={playerTotal}
                    onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                      handleScoreSave(holeNumber as HoleNumber, score, playerId);
                    }}
                    sx={playerIsAbsent ? { opacity: 0.4 } : undefined}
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
                    storedTotal={isMatchCompleted ? (playerMatch.points ?? null) : null}
                    lowNetBonus={pointRules.lowNetBonus}
                  />

                  {/* Opponent Score Row */}
                  {playerMatch.opponent_id && (
                    <>
                      <ScoreRow
                        player={{
                          id: playerMatch.opponent_id,
                          name: opponentIsAbsent ? `${playerMatch.opponent_name?.trim() || 'Opponent'} (Absent)` : (playerMatch.opponent_name?.trim() || 'Opponent'),
                          handicap: playerMatch.opponent_handicap ?? 0,
                          teeName: playerMatch.opponent_tee_name
                        }}
                        fullHandicap={playerMatch.opponent_handicap ?? 0}
                        ninePlayed={playerMatch.nine_played}
                        scores={opponentScores}
                        isEditable={canEditScores && !saving && !opponentIsAbsent}
                        tabIndexBase={10}
                        strokeHoles={opponentStrokeHoles}
                        holes={normalizedHoles}
                        total={opponentTotal}
                        onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                          handleScoreSave(holeNumber as HoleNumber, score, playerId);
                        }}
                        sx={opponentIsAbsent ? { opacity: 0.4 } : undefined}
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
                        storedTotal={isMatchCompleted ? (playerMatch.opponent_points ?? null) : null}
                        lowNetBonus={pointRules.lowNetBonus}
                      />
                    </>
                  )}
                </>
              );
            })()}

          </TableBody>
        </Table>
      </TableContainer>

      {/* Absent self-report card — only visible to the player themselves */}
      {isSelfPlayer && !isMatchCompleted && (
        <Alert
          severity={alreadyMarkedAbsent ? 'warning' : 'info'}
          icon={<PersonOffIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            !alreadyMarkedAbsent ? (
              <Button
                color="inherit"
                size="small"
                startIcon={<PersonOffIcon />}
                onClick={() => setAbsentDialogOpen(true)}
                disabled={confirming}
              >
                Can't Make It
              </Button>
            ) : undefined
          }
        >
          {alreadyMarkedAbsent
            ? `You have been marked absent for this match. Your opponent has been awarded ${pointRules.absentPoints} points.`
            : 'Not going to make it? Let your opponent know so they can receive their points.'}
        </Alert>
      )}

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
              ) : canConfirmPlayer ? (
                <Button size="small" variant="outlined" color="primary" disabled={confirming} onClick={() => handleConfirmScorecard('player')}>
                  Confirm
                </Button>
              ) : (
                <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>Pending</Typography>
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
                ) : canConfirmOpponent ? (
                  <Button size="small" variant="outlined" color="primary" disabled={confirming} onClick={() => handleConfirmScorecard('opponent')}>
                    Confirm
                  </Button>
                ) : (
                  <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>Pending</Typography>
                )}
              </Box>
            )}
            {/* Admin controls */}
            {userIsAdmin && adminModeEnabled && (!playerConfirmed || !opponentConfirmed) && (
              <Button size="small" variant="contained" color="warning" disabled={confirming} onClick={handleAdminConfirmBoth}>
                Admin: Confirm Both
              </Button>
            )}
            {userIsAdmin && adminModeEnabled && playerConfirmed && opponentConfirmed && !isMatchCompleted && (
              <Button size="small" variant="contained" color="warning" disabled={confirming} onClick={handleForceComplete}>
                Admin: Force Complete
              </Button>
            )}
            {userIsAdmin && adminModeEnabled && !isMatchCompleted && (
              <Button size="small" variant="outlined" color="error" disabled={confirming} onClick={handleMarkBothAbsent}>
                Both Absent (0 pts)
              </Button>
            )}
            {playerConfirmed && opponentConfirmed && (
              <Typography variant="body2" color="success.main" fontWeight="700">🎉 Match Complete!</Typography>
            )}
          </Box>
        </Paper>
      )}

      {/* Absent confirm dialog */}
      <Dialog open={absentDialogOpen} onClose={() => setAbsentDialogOpen(false)}>
        <DialogTitle>Mark Yourself as Absent?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This will record you as absent for this match. Your opponent will automatically receive
            <strong> {pointRules.absentPoints} points</strong> and the match will be marked as complete. No round data will
            be recorded for your handicap. This action cannot be undone by you.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbsentDialogOpen(false)} disabled={confirming}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={confirming}
            startIcon={<PersonOffIcon />}
            onClick={async () => {
              setAbsentDialogOpen(false);
              await handleMarkSelfAbsent();
            }}
          >
            Yes, I'm Absent
          </Button>
        </DialogActions>
      </Dialog>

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
