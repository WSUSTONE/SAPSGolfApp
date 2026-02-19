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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useAuth } from '../../contexts/AuthContext';
import { MatchStatus, NinePlayed } from '@saps-golf/shared';
import { HoleNumber } from '@saps-golf/shared/types/scoreTypes';
import { getStrokeCountsPerHole } from '@saps-golf/shared/utils/scoreCalculations';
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

  // Scorecard image state
  const [scorecardImageUrl, setScorecardImageUrl] = useState<string | null>(null);
  const scorecardImageLoaded = React.useRef(false);
  React.useEffect(() => {
    if (playerMatch && !scorecardImageLoaded.current) {
      setScorecardImageUrl(playerMatch.scorecard_image_url ?? null);
      scorecardImageLoaded.current = true;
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

  return (
    <Box sx={{ p: 2 }}>
      {/* Success/Error Messages */}
      {showSaveSuccess && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Score saved successfully!
        </Alert>
      )}
      {showSaveError && saveError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={clearSaveError}>
          {saveError}
        </Alert>
      )}

      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Button 
          startIcon={<ArrowBackIcon />} 
          onClick={goBack}
        >
          Back to Matches
        </Button>
      </Box>

      {/* Match Info */}
      <Box mb={3}>
        <Typography variant="h4" gutterBottom>
          {playerMatch.player_name || 'Player'} vs {playerMatch.opponent_name?.trim() || 'Opponent'}
        </Typography>
        <Typography variant="h6" gutterBottom>
          {playerMatch.course_name} - {playerMatch.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
        </Typography>
        {/* Only show team names if they're different from player names (team match) */}
        {playerMatch.team_name !== playerMatch.player_name && (
          <Typography variant="subtitle1" color="textSecondary" gutterBottom>
            {playerMatch.team_name} vs {playerMatch.opponent_team_name}
          </Typography>
        )}
        <Typography variant="subtitle2" color="textSecondary">
          {new Date(playerMatch.date).toLocaleDateString()} - {playerMatch.tee_time}
        </Typography>
      </Box>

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
      <TableContainer component={Paper} sx={{ mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Hole</TableCell>
              {holes.map(hole => (
                <TableCell key={hole.number} align="center">{hole.number}</TableCell>
              ))}
              <TableCell align="center">{playerMatch.nine_played === NinePlayed.Front ? 'In' : 'Out'}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Par</TableCell>
              {holes.map(hole => (
                <TableCell key={`par-${hole.number}`} align="center">{hole.par}</TableCell>
              ))}
              <TableCell align="center">
                {holes.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>SI</TableCell>
              {holes.map(hole => (
                <TableCell 
                  key={`stroke-index-${hole.number}`} 
                  align="center"
                >
                  {hole.strokeIndex}
                </TableCell>
              ))}
              <TableCell align="center">-</TableCell>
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

            {/* Result Row */}
            <TableRow>
              <TableCell>Result</TableCell>
              <TableCell colSpan={holes.length + 1} align="center">
                {(() => {
                  const playerPoints = playerMatch?.points || 0;
                  const opponentPoints = playerMatch?.opponent_points || 0;
                  
                  if (playerPoints > 0 || opponentPoints > 0) {
                    if (isMatchCompleted) {
                      if (playerPoints === opponentPoints) {
                        return `Match Tied (${playerPoints} - ${opponentPoints})`;
                      } else if (playerPoints > opponentPoints) {
                        const pointDiff = playerPoints - opponentPoints;
                        return `${playerMatch.player_name} wins ${playerPoints} - ${opponentPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                      } else {
                        const pointDiff = opponentPoints - playerPoints;
                        return playerMatch.opponent_name 
                          ? `${playerMatch.opponent_name} wins ${opponentPoints} - ${playerPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`
                          : 'Match completed';
                      }
                    }
                  }
                  
                  return 'Match in progress';
                })()}
              </TableCell>
            </TableRow>

            {/* Confirmation Row */}
            {!isMatchCompleted && (
              <TableRow sx={{ backgroundColor: 'rgba(25, 118, 210, 0.08)' }}>
                <TableCell>
                  <Typography variant="caption" fontWeight="bold" color="primary">
                    Confirm Scorecard
                  </Typography>
                </TableCell>
                <TableCell colSpan={holes.length + 1} align="center">
                  <Box display="flex" gap={2} justifyContent="center" alignItems="center">
                    {/* Player Confirmation */}
                    <Box display="flex" alignItems="center" gap={1}>
                      <Typography variant="body2">
                        {playerMatch.player_name}:
                      </Typography>
                      {playerConfirmed ? (
                        <Typography variant="body2" color="success.main" fontWeight="bold">
                          ✓ Confirmed
                        </Typography>
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          color="primary"
                          disabled={confirming}
                          onClick={() => handleConfirmScorecard('player')}
                        >
                          Confirm
                        </Button>
                      )}
                    </Box>
                    
                    {/* Opponent Confirmation */}
                    {playerMatch.opponent_id && (
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body2" sx={{ mr: 1 }}>
                          {playerMatch.opponent_name?.trim() === '' ? 'Opponent' : playerMatch.opponent_name?.trim()}: 
                        </Typography>
                        {opponentConfirmed ? (
                          <Typography variant="body2" color="success.main" fontWeight="bold">
                            ✓ Confirmed
                          </Typography>
                        ) : (
                          <Button
                            size="small"
                            variant="outlined"
                            color="primary"
                            disabled={confirming}
                            onClick={() => handleConfirmScorecard('opponent')}
                          >
                            Confirm
                          </Button>
                        )}
                      </Box>
                    )}
                    
                    {/* Admin Override */}
                    {userIsAdmin && adminModeEnabled && (!playerConfirmed || !opponentConfirmed) && (
                      <Button
                        size="small"
                        variant="contained"
                        color="warning"
                        disabled={confirming}
                        onClick={handleAdminConfirmBoth}
                      >
                        Admin: Confirm Both
                      </Button>
                    )}
                    
                    {/* Admin Reopen Match */}
                    {userIsAdmin && adminModeEnabled && playerMatch.status === MatchStatus.Completed && (
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        disabled={confirming}
                        onClick={handleReopenMatch}
                      >
                        Reopen Match
                      </Button>
                    )}
                    
                    {/* Match Complete Status */}
                    {playerConfirmed && opponentConfirmed && (
                      <Typography variant="body2" color="success.main" fontWeight="bold">
                        🎉 Match Complete!
                      </Typography>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Match Complete Message */}
      {playerMatch.is_complete && (
        <Box mb={2}>
          <Typography variant="h6" gutterBottom>
            Match Result
          </Typography>
          <Typography variant="body1">
            {playerTotal < opponentTotal ? (
              `${playerMatch.player_name} wins by ${opponentTotal - playerTotal} strokes`
            ) : playerTotal > opponentTotal && playerMatch.opponent_name ? (
              `${playerMatch.opponent_name} wins by ${playerTotal - opponentTotal} strokes`
            ) : (
              'Match tied'
            )}
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default MatchScorecard;
