// In MatchDetails.tsx
import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useParams, useNavigate } from 'react-router-dom';
import {
  PlayerMatchView,
  MatchStatus,
  MatchDetails,
} from '@saps-golf/core';
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Grid,
  Card,
  CardContent,
  Divider,
  Tooltip,
  IconButton,
  Chip,
} from '@mui/material';
import { ArrowBack, NavigateBefore, NavigateNext, PlayArrow, TrendingUp, CameraAlt, PersonOff } from '@mui/icons-material';
import MainHero from '../components/common/MainHero';
import { useSupabase } from '../contexts/SupabaseContext';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';
import { useMatchDetails } from '../hooks/MatchDetailsHook';
import { useMatchPointRules } from '../hooks/useMatchPointRules';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import TeeBadge from '../components/match/TeeBadge';
import PositionBadge from '../components/match/PositionBadge';
import { PlayerAvatar } from '../components/PlayerAvatar';


interface PlayerData {
  id?: string;
  name: string;
  photoUrl?: string | null;
  hcp: number;
  grossScore: number | string;
  netScore: number | string;
  teeTime?: string;
  position: number;
  points: number;
  status: string;
  teeName?: string | null;
}

interface AbsentConfirm {
  playerMatchId: string;
  side: 'player' | 'opponent';
  name: string;
  isUnmark: boolean;
}

interface HeadToHeadTableProps {
  playerMatches: PlayerMatchView[];
  opponentMatches: PlayerMatchView[];
  isCompleted: boolean;
  highlightPlayerId?: string;
  match: MatchDetails;
  currentUserId?: string;
  isAdmin?: boolean;
  adminModeEnabled?: boolean;
  onStartMatch?: () => Promise<void>;
  onMarkAbsent?: (playerMatchId: string, side: 'player' | 'opponent', isUnmark?: boolean) => Promise<void>;
}

const HeadToHeadTable: React.FC<HeadToHeadTableProps> = ({
  playerMatches,
  opponentMatches,
  isCompleted,
  highlightPlayerId,
  match,
  currentUserId,
  isAdmin = false,
  adminModeEnabled = false,
  onStartMatch,
  onMarkAbsent,
}) => {
  const [absentConfirm, setAbsentConfirm] = useState<AbsentConfirm | null>(null);
  const [absentProcessing, setAbsentProcessing] = useState(false);
  const pointRules = useMatchPointRules({ seasonId: match?.season_id ?? null, matchId: match?.id ?? null });
  const [absentError, setAbsentError] = useState<string | null>(null);
  const navigate = useNavigate();
  const logMatches = useDebugLogger('matches', 'HeadToHeadTable');

  // Handle row click to navigate to scorecard
  const handleRowClick = (opponentData: PlayerData, playerMatch: PlayerMatchView) => {
    if (!playerMatch?.id) return;
    
    // Determine which player match to use based on current user
    let targetPlayerMatchId = playerMatch.id;
    
    // If current user is the opponent, find their player match ID
    if (currentUserId === opponentData.id) {
      const opponentMatch = opponentMatches.find(om => 
        om.player_id === opponentData.id && om.position === playerMatch.position
      );
      if (opponentMatch?.id) {
        targetPlayerMatchId = opponentMatch.id;
      }
    }
    
    logMatches('Row click navigating to scorecard', {
      targetPlayerMatchId,
      playerMatch,
    });
    
    // Navigate to scorecard with the player match ID
    navigate(`/matchDetails/${targetPlayerMatchId}/scorecard`);
  };
  
  logMatches('Rendering player/opponent matches', {
    playerCount: playerMatches.length,
    opponentCount: opponentMatches.length,
  });
  
  // Each player match already contains opponent data, so use that directly.
  // Canonical rows store lower UUID as player_id — may be home or away player.
  // Use team_id from RPC to determine which side goes on the left (home).
  const playerPairs = playerMatches.map((playerMatch) => {
    const pmTeamId = (playerMatch as any).team_id;
    const playerIsHome = !pmTeamId || pmTeamId === match.home_team_id;

    const homeRaw: PlayerData = {
      id: playerIsHome ? playerMatch.player_id : playerMatch.opponent_id,
      name: playerIsHome ? (playerMatch.player_name || 'Unknown Player') : (playerMatch.opponent_name || 'Unknown Player'),
      photoUrl: playerIsHome ? playerMatch.player_profile_photo_url : playerMatch.opponent_profile_photo_url,
      hcp: playerIsHome ? (playerMatch.player_handicap || 0) : (playerMatch.opponent_handicap || 0),
      grossScore: playerIsHome ? (playerMatch.gross_score?.toString() ?? '-') : (playerMatch.opponent_gross_score?.toString() ?? '-'),
      netScore: playerIsHome ? (playerMatch.net_score?.toString() ?? '-') : (playerMatch.opponent_net_score?.toString() ?? '-'),
      teeTime: playerMatch.tee_time,
      position: playerMatch.position || 0,
      points: playerIsHome ? (playerMatch.points ?? 0) : (playerMatch.opponent_points ?? 0),
      status: playerMatch.status || MatchStatus.InProgress,
      teeName: playerIsHome ? playerMatch.tee_name : playerMatch.opponent_tee_name,
    };

    const awayRaw: PlayerData = {
      id: playerIsHome ? playerMatch.opponent_id : playerMatch.player_id,
      name: playerIsHome ? (playerMatch.opponent_name || 'Unknown Player') : (playerMatch.player_name || 'Unknown Player'),
      photoUrl: playerIsHome ? playerMatch.opponent_profile_photo_url : playerMatch.player_profile_photo_url,
      hcp: playerIsHome ? (playerMatch.opponent_handicap || 0) : (playerMatch.player_handicap || 0),
      grossScore: playerIsHome ? (playerMatch.opponent_gross_score?.toString() ?? '-') : (playerMatch.gross_score?.toString() ?? '-'),
      netScore: playerIsHome ? (playerMatch.opponent_net_score?.toString() ?? '-') : (playerMatch.net_score?.toString() ?? '-'),
      teeTime: playerMatch.tee_time,
      position: playerMatch.position || 0,
      points: playerIsHome ? (playerMatch.opponent_points ?? 0) : (playerMatch.points ?? 0),
      status: playerMatch.status || MatchStatus.InProgress,
      teeName: playerIsHome ? playerMatch.opponent_tee_name : playerMatch.tee_name,
    };

    logMatches('Created player/opponent row data', { homeRaw, awayRaw, playerIsHome });

    return { player: homeRaw, opponent: awayRaw, playerMatch, opponentMatch: undefined as any };
  });

  const sortedPairs = [...playerPairs].sort((a, b) => a.player.position - b.player.position);
  // Always accumulate points from finished rows so running totals show during in-progress matches
  const totalHomePoints = sortedPairs.reduce((sum, p) => sum + (p.player.points ?? 0), 0);
  const totalAwayPoints = sortedPairs.reduce((sum, p) => sum + (p.opponent.points ?? 0), 0);

  const BEST_N = 4;
  const completedPairs = sortedPairs.filter(p => p.player.status === MatchStatus.Completed);
  const bestHomePoints = [...completedPairs].map(p => p.player.points ?? 0).sort((a, b) => b - a).slice(0, BEST_N).reduce((s, v) => s + v, 0);
  const bestAwayPoints = [...completedPairs].map(p => p.opponent.points ?? 0).sort((a, b) => b - a).slice(0, BEST_N).reduce((s, v) => s + v, 0);

  // Helper function to determine match leader for in-progress matches
  const getMatchLeader = (playerPoints: number, opponentPoints: number) => {
    if (match.status !== MatchStatus.InProgress) return null;
    if (playerPoints > opponentPoints) return 'player';
    if (opponentPoints > playerPoints) return 'opponent';
    return 'tied';
  };

  // Helper function to render leading indicator - only shows who is ahead, no indicator for ties
  const renderLeadingIndicator = (isLeading: boolean) => {
    if (!isLeading) return null;
    return (
      <Box component="span" sx={{ ml: 1, display: 'inline-flex', alignItems: 'center' }}>
        <TrendingUp sx={{ fontSize: 16, color: 'success.main' }} />
      </Box>
    );
  };

  // Helper function to format score display as gross/net
  const formatScore = (grossScore: number | string, netScore: number | string) => {
    if (grossScore === '-' || netScore === '-') return '-';
    if (grossScore === netScore) return grossScore.toString();
    return `${grossScore}/${netScore}`;
  };

  const formatTeeTime = (teeTime?: string) => {
    if (!teeTime) return '-';
    const [h, m] = teeTime.split(':');
    const hour = parseInt(h, 10);
    if (Number.isNaN(hour)) return teeTime;
    return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
  };

  return (
    <>
    <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.04)' }}>
            <TableCell align="center" sx={{ width: 48 }}>
              <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Tee</Typography>
            </TableCell>
            <TableCell>
              <Typography fontWeight="medium" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>Home</Typography>
            </TableCell>
            <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>
              <Typography variant="body2">HCP</Typography>
            </TableCell>
            <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
              <Typography variant="body2">Score</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="medium" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>Pts</Typography>
            </TableCell>
            <TableCell align="center">
              <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Tee</Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Tee Time</Box>
              </Typography>
            </TableCell>
            <TableCell align="center">
              <Typography variant="body2" color="textSecondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Pos</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="medium" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>Pts</Typography>
            </TableCell>
            <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
              <Typography variant="body2">Score</Typography>
            </TableCell>
            <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>
              <Typography variant="body2">HCP</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="medium" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>Away</Typography>
            </TableCell>
            <TableCell align="center" sx={{ width: 48 }}>
              <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Tee</Typography>
            </TableCell>
            <TableCell align="center" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
              <Typography variant="body2">Actions</Typography>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedPairs.map((pair, index) => {
            // Check if this row contains the current player
            const isCurrentPlayerRow = highlightPlayerId && (pair.player.id === highlightPlayerId || pair.opponent.id === highlightPlayerId);
            
            // Determine match leader for visual indicators
            const matchLeader = getMatchLeader(pair.player.points, pair.opponent.points);
            const isPlayerLeading = matchLeader === 'player';
            const isOpponentLeading = matchLeader === 'opponent';
            
            return (
            <Tooltip key={index} title="Click to view scorecard" arrow>
              <TableRow 
                hover
                onClick={() => handleRowClick(pair.opponent, pair.playerMatch)}
                sx={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out',
                  ...(isCurrentPlayerRow ? { backgroundColor: 'rgba(66, 165, 245, 0.15)' } : {}),
                  '&:hover': {
                    backgroundColor: 'rgba(25, 118, 210, 0.08)',
                    transform: 'translateY(-1px)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                  }
                }}
              >
              <TableCell align="center" sx={{ width: 48 }}>
                {pair.player.teeName && <TeeBadge teeName={pair.player.teeName} size="small" />}
              </TableCell>
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PlayerAvatar name={pair.player.name} photoUrl={pair.player.photoUrl} size={28} />
                  {pair.player.id === highlightPlayerId ?
                    <Typography fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>{pair.player.name}</Typography> :
                    <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>{pair.player.name}</Typography>
                  }
                  {pair.playerMatch.player_absent && (
                    <Chip size="small" color="error" label="Absent" sx={{ fontSize: '0.65rem', height: 18 }} />
                  )}
                  {renderLeadingIndicator(isPlayerLeading)}
                </Box>
              </TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{pair.player.hcp}</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                <Typography variant="body2" color={pair.player.grossScore !== '-' ? "text.primary" : "text.secondary"} sx={pair.playerMatch.player_absent ? { opacity: 0.5 } : {}}>
                  {formatScore(pair.player.grossScore, pair.player.netScore)}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography 
                  fontWeight={pair.player.points > 0 ? "bold" : "normal"}
                  color={pair.player.points > 0 ? "primary" : "text.secondary"}
                  sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}
                >
                  {pair.player.points}
                </Typography>
              </TableCell>
              <TableCell align="center">
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                  {formatTeeTime(pair.player.teeTime)}
                </Typography>
              </TableCell>
              <TableCell align="center">
                <PositionBadge position={pair.player.position} />
              </TableCell>
              <TableCell align="right">
                <Typography 
                  fontWeight={pair.opponent.points > 0 ? "bold" : "normal"}
                  color={pair.opponent.points > 0 ? "primary" : "text.secondary"}
                  sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}
                >
                  {pair.opponent.points}
                </Typography>
              </TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                <Typography variant="body2" color={pair.opponent.grossScore !== '-' ? "text.primary" : "text.secondary"} sx={pair.playerMatch.opponent_absent ? { opacity: 0.5 } : {}}>
                  {formatScore(pair.opponent.grossScore, pair.opponent.netScore)}
                </Typography>
              </TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{pair.opponent.hcp}</TableCell>
              <TableCell align="right">
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                  {renderLeadingIndicator(isOpponentLeading)}
                  {pair.playerMatch.opponent_absent && (
                    <Chip size="small" color="error" label="Absent" sx={{ fontSize: '0.65rem', height: 18 }} />
                  )}
                  {pair.opponent.id === highlightPlayerId ?
                    <Typography fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>{pair.opponent.name}</Typography> :
                    <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>{pair.opponent.name}</Typography>
                  }
                  <PlayerAvatar name={pair.opponent.name} photoUrl={pair.opponent.photoUrl} size={28} />
                </Box>
              </TableCell>
              <TableCell align="center" sx={{ width: 48 }}>
                {pair.opponent.teeName && <TeeBadge teeName={pair.opponent.teeName} size="small" />}
              </TableCell>
              <TableCell align="center" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    {pair.playerMatch?.scorecard_image_url && (
                      <Tooltip title="Scorecard photo uploaded" arrow>
                        <CameraAlt sx={{ fontSize: 16, color: 'success.main' }} />
                      </Tooltip>
                    )}
                    {!isCompleted && match.status !== MatchStatus.InProgress && (
                      <Tooltip title="Start Match" arrow>
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartMatch?.();
                          }}
                        >
                          <PlayArrow />
                        </IconButton>
                      </Tooltip>
                    )}
                    {match.status === MatchStatus.InProgress && pair.player.status !== MatchStatus.Completed && (
                      <Typography variant="body2" color="primary.main">In Progress</Typography>
                    )}
                    {pair.player.status === MatchStatus.Completed && (
                      <Typography variant="body2" color="success.main">Completed</Typography>
                    )}
                  </Box>
                  {/* Admin absent controls — only for in-progress, not-yet-completed rows */}
                  {isAdmin && adminModeEnabled && pair.player.status !== MatchStatus.Completed && (
                    <Box sx={{ display: 'flex', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
                      {pair.playerMatch.player_absent ? (
                        <Tooltip title={`Undo ${pair.player.name} absent`} arrow>
                          <Button
                            size="small"
                            variant="contained"
                            color="error"
                            startIcon={<PersonOff sx={{ fontSize: 12 }} />}
                            sx={{ fontSize: '0.65rem', py: 0.25, px: 0.75, minWidth: 0 }}
                            onClick={() => setAbsentConfirm({ playerMatchId: pair.playerMatch.id, side: 'player', name: pair.player.name, isUnmark: true })}
                          >
                            {pair.player.name.split(' ')[0]}
                          </Button>
                        </Tooltip>
                      ) : (
                        <Tooltip title={`Mark ${pair.player.name} absent`} arrow>
                          <Button
                            size="small"
                            variant="outlined"
                            color="warning"
                            startIcon={<PersonOff sx={{ fontSize: 12 }} />}
                            sx={{ fontSize: '0.65rem', py: 0.25, px: 0.75, minWidth: 0 }}
                            onClick={() => setAbsentConfirm({ playerMatchId: pair.playerMatch.id, side: 'player', name: pair.player.name, isUnmark: false })}
                          >
                            {pair.player.name.split(' ')[0]}
                          </Button>
                        </Tooltip>
                      )}
                      {pair.playerMatch.opponent_absent ? (
                        <Tooltip title={`Undo ${pair.opponent.name} absent`} arrow>
                          <Button
                            size="small"
                            variant="contained"
                            color="error"
                            startIcon={<PersonOff sx={{ fontSize: 12 }} />}
                            sx={{ fontSize: '0.65rem', py: 0.25, px: 0.75, minWidth: 0 }}
                            onClick={() => setAbsentConfirm({ playerMatchId: pair.playerMatch.id, side: 'opponent', name: pair.opponent.name, isUnmark: true })}
                          >
                            {pair.opponent.name.split(' ')[0]}
                          </Button>
                        </Tooltip>
                      ) : (
                        <Tooltip title={`Mark ${pair.opponent.name} absent`} arrow>
                          <Button
                            size="small"
                            variant="outlined"
                            color="warning"
                            startIcon={<PersonOff sx={{ fontSize: 12 }} />}
                            sx={{ fontSize: '0.65rem', py: 0.25, px: 0.75, minWidth: 0 }}
                            onClick={() => setAbsentConfirm({ playerMatchId: pair.playerMatch.id, side: 'opponent', name: pair.opponent.name, isUnmark: false })}
                          >
                            {pair.opponent.name.split(' ')[0]}
                          </Button>
                        </Tooltip>
                      )}
                    </Box>
                  )}
                </Box>
              </TableCell>
              </TableRow>
            </Tooltip>
          );
          })}
          <TableRow sx={{ '&:last-child td, &:last-child th': { border: 0 }, backgroundColor: 'rgba(0, 0, 0, 0.04)' }}>
            <TableCell />
            <TableCell>
              <Typography fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>Total</Typography>
            </TableCell>
            <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }} />
            <TableCell />
            <TableCell align="right">
              <Typography fontWeight="bold" color="primary" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                {`${bestHomePoints} / ${totalHomePoints}`}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" textAlign="right">
                {`best ${BEST_N} completed matches`}
              </Typography>
            </TableCell>
            <TableCell />
            <TableCell />
            <TableCell align="right">
              <Typography fontWeight="bold" color="primary" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                {`${bestAwayPoints} / ${totalAwayPoints}`}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" textAlign="right">
                {`best ${BEST_N} completed matches`}
              </Typography>
            </TableCell>
            <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} />
            <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }} />
            <TableCell />
            <TableCell />
            <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} />
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>

    {absentError && (
      <Alert severity="error" sx={{ mt: 1 }} onClose={() => setAbsentError(null)}>{absentError}</Alert>
    )}

    {/* Admin absent confirmation dialog */}
    <Dialog open={!!absentConfirm} onClose={() => !absentProcessing && setAbsentConfirm(null)}>
      <DialogTitle>{absentConfirm?.isUnmark ? 'Undo Player Absent?' : 'Mark Player Absent?'}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {absentConfirm?.isUnmark ? (
            <>
              Undo <strong>{absentConfirm?.name}</strong> as absent for this match?
              Points will be reset to 0 for both players.
            </>
          ) : (
            <>
              Mark <strong>{absentConfirm?.name}</strong> as absent for this match?
              Their opponent will receive <strong>{pointRules.absentPoints} points</strong> immediately.
              The match will remain open so the present player can enter their score.
            </>
          )}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setAbsentConfirm(null)} disabled={absentProcessing}>Cancel</Button>
        <Button
          color={absentConfirm?.isUnmark ? 'error' : 'warning'}
          variant="contained"
          disabled={absentProcessing}
          startIcon={<PersonOff />}
          onClick={async () => {
            if (!absentConfirm || !onMarkAbsent) return;
            setAbsentProcessing(true);
            setAbsentError(null);
            try {
              await onMarkAbsent(absentConfirm.playerMatchId, absentConfirm.side, absentConfirm.isUnmark);
              setAbsentConfirm(null);
            } catch (err: any) {
              setAbsentError(err.message ?? 'Failed to update absent status');
            } finally {
              setAbsentProcessing(false);
            }
          }}
        >
          {absentProcessing ? 'Saving…' : (absentConfirm?.isUnmark ? 'Undo Absent' : 'Mark Absent')}
        </Button>
      </DialogActions>
    </Dialog>
    </>
  );
};

const MatchHeader: React.FC<{ match: MatchDetails }> = ({ match }) => {
  const isMatchLive = match.status === MatchStatus.InProgress;
  const matchDate = parseDateLocal(match.date)!;
  
  return (
    <Card elevation={3} sx={{ mb: { xs: 1, sm: 2 } }}>
      <CardContent sx={{ pb: 2, p: { xs: 1.5, sm: 2 } }}>
        {/* Team names with vs */}
        <Grid container justifyContent="space-between" alignItems="center" sx={{ mb: { xs: 1, sm: 2 } }}>
          <Grid item xs={5}>
            <Typography variant="h5" align="right" fontWeight="bold" sx={{ fontSize: { xs: '1rem', sm: '1.25rem', md: '1.5rem' } }}>
              {match.home_team_name}
            </Typography>
          </Grid>
          <Grid item xs={2}>
            <Box display="flex" justifyContent="center" alignItems="center">
              <Typography variant="h5" color="text.secondary" fontWeight="bold" sx={{ fontSize: { xs: '1rem', sm: '1.25rem', md: '1.5rem' } }}>vs</Typography>
            </Box>
          </Grid>
          <Grid item xs={5}>
            <Typography variant="h5" align="left" fontWeight="bold" sx={{ fontSize: { xs: '1rem', sm: '1.25rem', md: '1.5rem' } }}>
              {match.away_team_name}
            </Typography>
          </Grid>
        </Grid>
        
        {/* Status indicator */}
        <Box display="flex" justifyContent="center" sx={{ mb: 1 }}>
          <Typography 
            variant="subtitle2" 
            sx={{ 
              bgcolor: isMatchLive ? 'success.main' : 'primary.main',
              color: 'white',
              py: 0.5,
              px: { xs: 1, sm: 2 },
              borderRadius: 1,
              display: 'inline-block',
              fontSize: { xs: '0.7rem', sm: '0.875rem' }
            }}
          >
            {match.status.toUpperCase().replace('_', ' ')}
          </Typography>
        </Box>
        
        <Divider sx={{ my: { xs: 1, sm: 1.5 } }} />
        
        {/* Date and location */}
        <Box>
          <Typography variant="body1" color="text.secondary" align="center" gutterBottom sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem', md: '1rem' } }}>
            {format(matchDate, 'EEEE, MMMM do, yyyy')} 
          </Typography>
          <Typography variant="body1" fontWeight="medium" align="center" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem', md: '1rem' } }}>
            {match.course_name}
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

const MatchControls: React.FC<{ match: MatchDetails; onStartMatch: () => Promise<void>; isStarting?: boolean }> = ({ match, onStartMatch, isStarting = false }) => {
  
  // Only show controls for scheduled or in-progress matches
  const showControls = match.status === MatchStatus.Scheduled || match.status === MatchStatus.InProgress;
  
  if (!showControls) return null;
  
  return (
    <Card elevation={1} sx={{ mb: { xs: 2, sm: 4 } }}>
      <CardContent sx={{ display: 'flex', justifyContent: 'center', gap: 2, py: 2 }}>
        {match.status === MatchStatus.Scheduled && (
          <Button 
            variant="contained" 
            color="primary" 
            startIcon={isStarting ? <CircularProgress size={20} color="inherit" /> : <PlayArrow />} 
            onClick={onStartMatch}
            size="large"
            disabled={isStarting}
          >
            {isStarting ? 'Starting...' : 'Start Match'}
          </Button>
        )}

      </CardContent>
    </Card>
  );
};

const MatchDetailsPage: React.FC = () => {
  const { id: matchId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const { match, homePlayerMatches, awayPlayerMatches, loading, error, updateMatchStatus, refreshMatchDetails, markPlayerAbsent, markOpponentAbsent, unmarkPlayerAbsent, unmarkOpponentAbsent } = useMatchDetails(matchId);
  const { player, isAdmin, adminModeEnabled } = useAuth();
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>();
  const [siblingMatchIds, setSiblingMatchIds] = useState<string[]>([]);
  const logMatches = useDebugLogger('matches', 'MatchDetailsPage');

  // Fetch sibling matches in the same week so we can navigate prev/next
  useEffect(() => {
    if (!match?.id || !match?.season_id) return;
    let cancelled = false;
    (async () => {
      // Look up week_number directly since RPC doesn't return it
      const { data: cur, error: curErr } = await supabase
        .from('matches')
        .select('week_number')
        .eq('id', match.id)
        .single();
      if (cancelled || curErr || cur?.week_number == null) return;

      const { data, error: sErr } = await supabase
        .from('matches')
        .select('id, date')
        .eq('season_id', match.season_id)
        .eq('week_number', cur.week_number)
        .order('date', { ascending: true })
        .order('id', { ascending: true });
      if (!cancelled && !sErr && data) {
        setSiblingMatchIds(data.map((r: any) => r.id));
      }
    })();
    return () => { cancelled = true; };
  }, [supabase, match?.id, match?.season_id]);

  const currentIndex = match ? siblingMatchIds.indexOf(match.id) : -1;
  const prevMatchId = currentIndex > 0 ? siblingMatchIds[currentIndex - 1] : null;
  const nextMatchId = currentIndex >= 0 && currentIndex < siblingMatchIds.length - 1 ? siblingMatchIds[currentIndex + 1] : null;

  const handleStartMatch = async () => {
    setIsStarting(true);
    try {
      await updateMatchStatus(MatchStatus.InProgress);
    } finally {
      setIsStarting(false);
    }
  };

  const handleMarkAbsent = async (playerMatchId: string, side: 'player' | 'opponent', isUnmark?: boolean): Promise<void> => {
    if (isUnmark) {
      const result = side === 'player'
        ? await unmarkPlayerAbsent(playerMatchId)
        : await unmarkOpponentAbsent(playerMatchId);
      if (!result.success) throw new Error(result.error ?? 'Failed to undo absent');
    } else {
      const result = side === 'player'
        ? await markPlayerAbsent(playerMatchId)
        : await markOpponentAbsent(playerMatchId);
      if (!result.success) throw new Error(result.error ?? 'Failed to mark absent');
    }
    await refreshMatchDetails();
  };

  useEffect(() => {
    setCurrentUserId(player?.id);
  }, [player]);

  // Set up periodic refresh for in-progress matches to show live score updates
  useEffect(() => {
    if (match?.status === MatchStatus.InProgress) {
      // Refresh every 5 minutes for in-progress matches (golf holes take ~10 minutes to play)
      const intervalId = setInterval(() => {
        logMatches('Refreshing match details for live score updates', { matchId });
        refreshMatchDetails();
      }, 300000);
      
      return () => clearInterval(intervalId);
    }
  }, [match?.status, refreshMatchDetails, logMatches, matchId]);

  // Refresh match details when the page becomes visible (e.g., returning from scorecard)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        logMatches('Page became visible, refreshing match details', { matchId });
        refreshMatchDetails();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [refreshMatchDetails, logMatches, matchId]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
        <Typography variant="body1" sx={{ ml: 2 }}>Loading match details...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box p={3}>
        <Typography color="error">Error: {error.message}</Typography>
        <Button startIcon={<ArrowBack />} onClick={() => navigate('/schedule')} sx={{ mt: 2 }}>
          Back to Schedule
        </Button>
      </Box>
    );
  }

  if (!match) {
    return null;
  }

  const isCompleted = match.status === MatchStatus.Completed;
  const tableTitle = isCompleted ? 'Match Results' : 'Player Matchups';
  const matchTitle = `${match.home_team_name || 'Home'} vs ${match.away_team_name || 'Away'}`;
  const matchDateObj = parseDateLocal(match.date);
  const matchDateStr = matchDateObj ? matchDateObj.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero title={matchTitle} subtitle={matchDateStr} showBackButton backButtonText="Back" onBackClick={() => navigate(`/schedule?season=${match.season_id}`)} />
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={{ xs: 1, sm: 2 }} gap={1}>
        <Box />
        <Box display="flex" gap={1}>
          <Button
            startIcon={<NavigateBefore />}
            onClick={() => prevMatchId && navigate(`/matchDetails/${prevMatchId}`)}
            variant="outlined"
            size="small"
            disabled={!prevMatchId}
          >
            Previous Match
          </Button>
          <Button
            endIcon={<NavigateNext />}
            onClick={() => nextMatchId && navigate(`/matchDetails/${nextMatchId}`)}
            variant="outlined"
            size="small"
            disabled={!nextMatchId}
          >
            Next Match
          </Button>
        </Box>
      </Box>

      <Grid container spacing={2}>
        <Grid item xs={12}>
          <MatchHeader match={match} />
        </Grid>
        
        <Grid item xs={12}>
          <Box sx={{ mt: { xs: 1, sm: 2 }, mb: { xs: 2, sm: 4 } }}>
            <Card variant="outlined" sx={{ mb: 1, backgroundColor: 'primary.light', py: 0.5 }}>
              <Typography 
                variant="subtitle1" 
                fontWeight="medium" 
                align="center" 
                color="primary.contrastText"
                sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}
              >
                {tableTitle}
              </Typography>
            </Card>
            <HeadToHeadTable
              playerMatches={homePlayerMatches}
              opponentMatches={awayPlayerMatches}
              isCompleted={isCompleted}
              highlightPlayerId={currentUserId}
              match={match}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              adminModeEnabled={adminModeEnabled}
              onStartMatch={handleStartMatch}
              onMarkAbsent={handleMarkAbsent}
            />
          </Box>
        </Grid>

        <Grid item xs={12}>
          <MatchControls 
            match={match} 
            onStartMatch={handleStartMatch} 
            isStarting={isStarting} 
          />
        </Grid>
      </Grid>
    </Box>
  );
};

export default MatchDetailsPage;