import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Box, 
  Paper, 
  Typography, 
  Grid, 
  Button, 
  Chip,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
  TextField,
  IconButton,
  Tooltip,
  Divider
} from '@mui/material';
import { 
  CheckCircle as CheckIcon,
  RadioButtonUnchecked as EmptyIcon,
  Person as PlayerIcon,
  EmojiEvents as TrophyIcon,
  Fullscreen as FullscreenIcon,
  FullscreenExit as FullscreenExitIcon,
  Search as SearchIcon,
  Queue as QueueIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Clear as ClearIcon,
  Undo as UndoIcon
} from '@mui/icons-material';
import { DraftService, DiscordService, type AvailableDraftPlayer } from '@saps-golf/core';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAuth } from '../../contexts/AuthContext';
import PositionBadge from '../match/PositionBadge';

interface DraftBoardProps {
  draftId: string;
  onDraftComplete?: () => void;
}

interface TeamWithPicks {
  id: string;
  name: string;
  picks: Array<{
    id: string;
    player_id: string;
    player_name?: string;
    round_number: number;
    position_bucket: number;
  }>;
}

interface DraftStateData {
  draft: any;
  teams: TeamWithPicks[];
  available_players: AvailableDraftPlayer[];
  current_team?: {
    id: string;
    name: string;
  };
}

export const DraftBoard: React.FC<DraftBoardProps> = ({ draftId, onDraftComplete }) => {
  const supabase = useSupabase();
  const { user, player, isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  
  // Memoize derived admin flag to prevent unnecessary re-renders
  const isAdmin = useMemo(() => hasAdminRole && adminModeEnabled, [hasAdminRole, adminModeEnabled]);
  const playerId = player?.id ?? null;
  const [draftState, setDraftState] = useState<DraftStateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);
  const [fullScreenMode, setFullScreenMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draftQueue, setDraftQueue] = useState<Array<{ id: string; player_id: string; queue_order: number }>>([]);
  const [showQueue, setShowQueue] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [closing, setClosing] = useState(false);

  // ── Queue CRUD (scoped per player via owner_player_id) ──
  // For admins: show the current picking team's captain's queue
  // For captains: show their own queue
  const queueOwnerId = useMemo(() => {
    if (!draftState) return playerId;
    if (isAdmin && draftState.current_team) {
      const fullTeam = draftState.teams.find((t: any) => t.id === draftState.current_team?.id);
      if (fullTeam) {
        const captainPick = fullTeam.picks?.find((p: any) => p.position_bucket === 1);
        return captainPick?.player_id || playerId;
      }
    }
    return playerId;
  }, [draftState, isAdmin, playerId]);

  const loadQueue = useCallback(async () => {
    if (!supabase || !draftId || !queueOwnerId) return;
    try {
      const { data, error: qErr } = await (supabase as any)
        .from('draft_queue')
        .select('id, player_id, queue_order')
        .eq('draft_id', draftId)
        .eq('owner_player_id', queueOwnerId)
        .order('queue_order', { ascending: true });
      if (!qErr && data) setDraftQueue(data);
    } catch { /* ignore */ }
  }, [supabase, draftId, queueOwnerId]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  const addToQueue = async (queuePlayerId: string) => {
    if (!supabase || !draftId || !queueOwnerId) return;
    const teamId = isAdmin ? draftState?.current_team?.id : draftState?.teams.find((t: any) => t.picks.some((p: any) => p.player_id === playerId))?.id;
    if (!teamId) return;
    const maxOrder = draftQueue.length > 0 ? Math.max(...draftQueue.map(q => q.queue_order)) : 0;
    try {
      await (supabase as any).from('draft_queue').insert({
        draft_id: draftId,
        team_id: teamId,
        player_id: queuePlayerId,
        queue_order: maxOrder + 1,
        created_by: user?.id || null,
        owner_player_id: queueOwnerId,
      });
      await loadQueue();
    } catch { /* ignore */ }
  };

  const removeFromQueue = async (queueId: string) => {
    if (!supabase) return;
    try {
      await (supabase as any).from('draft_queue').delete().eq('id', queueId);
      await loadQueue();
    } catch { /* ignore */ }
  };

  const moveInQueue = async (queueId: string, direction: 'up' | 'down') => {
    const idx = draftQueue.findIndex(q => q.id === queueId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= draftQueue.length) return;
    if (!supabase) return;
    try {
      const a = draftQueue[idx];
      const b = draftQueue[swapIdx];
      await Promise.all([
        (supabase as any).from('draft_queue').update({ queue_order: b.queue_order }).eq('id', a.id),
        (supabase as any).from('draft_queue').update({ queue_order: a.queue_order }).eq('id', b.id),
      ]);
      await loadQueue();
    } catch { /* ignore */ }
  };

  // Load draft state — memoized to avoid recreating on every render
  const loadDraftState = useCallback(async () => {
    if (!supabase) return;

    try {
      const draftService = new DraftService(supabase);
      
      // Single load — service handles pool players via direct query (no RPC dependency)
      // Pass null for filtering on first load; admin sees current team's needs,
      // captains see their own team's needs, observers see all
      const result = await draftService.getDraftState(draftId, null);
      
      if (!result.success || !result.data) {
        setError(result.error || 'Failed to load draft state');
        return;
      }

      // Now determine if we need team-filtered view
      const playerTeam = result.data.teams.find(team => 
        team.picks.some(pick => pick.player_id === playerId)
      );

      let filterByTeamId: string | null = null;
      if (isAdmin) {
        filterByTeamId = result.data.current_team?.id || null;
      } else if (playerTeam) {
        const playerPick = playerTeam.picks.find(pick => pick.player_id === playerId);
        const isTeamCaptain = playerPick?.position_bucket === 1;
        if (isTeamCaptain) {
          filterByTeamId = playerTeam.id;
        }
      }

      // If we need filtering, reload with filter; otherwise use what we have
      if (filterByTeamId) {
        const filteredResult = await draftService.getDraftState(draftId, filterByTeamId);
        if (filteredResult.success && filteredResult.data) {
          setDraftState(filteredResult.data as DraftStateData);
          if (filteredResult.data.draft.status === 'completed') {
            onDraftComplete?.();
          }
          return;
        }
      }

      // Use unfiltered result
      setDraftState(result.data as DraftStateData);
      if (result.data.draft.status === 'completed') {
        onDraftComplete?.();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [draftId, playerId, isAdmin, supabase]);

  // Keep a ref so realtime callbacks always call the latest version
  const loadDraftStateRef = useRef(loadDraftState);
  useEffect(() => { loadDraftStateRef.current = loadDraftState; }, [loadDraftState]);

  useEffect(() => {
    loadDraftState();
  }, [loadDraftState]);

  // Real-time subscription to draft changes instead of polling
  const draftStatus = draftState?.draft.status;
  useEffect(() => {
    if (!supabase || !draftStatus || draftStatus !== 'in_progress') return;

    // Subscribe to draft_picks table changes
    const subscription = supabase
      .channel(`draft-${draftId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'draft_picks',
          filter: `draft_id=eq.${draftId}`
        },
        () => {
          loadDraftStateRef.current();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public', 
          table: 'drafts',
          filter: `id=eq.${draftId}`
        },
        () => {
          loadDraftStateRef.current();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [draftStatus, draftId, supabase]);

  // Reset selected position if it no longer exists in available players
  useEffect(() => {
    if (!draftState) return;
    
    const playersByBucket = draftState.available_players.reduce((acc, player) => {
      const position = player.player_position || player.position_bucket;
      if (!acc[position]) {
        acc[position] = [];
      }
      acc[position].push(player);
      return acc;
    }, {} as Record<number, AvailableDraftPlayer[]>);

    const availablePositions = Object.keys(playersByBucket).map(b => parseInt(b));
    
    // Reset selected bucket if it no longer exists in available positions
    if (selectedBucket !== null && !availablePositions.includes(selectedBucket)) {
      setSelectedBucket(null); // Reset to "All" when selected position has no players
    }
  }, [draftState, selectedBucket]);

  // Handle player selection
  const handleMakePick = async () => {
    if (!supabase || !selectedPlayer || !draftState?.current_team) return;

    setSubmitting(true);
    setError(null);

    try {
      // Capture player info BEFORE the pick (realtime subscription may refresh draftState after the DB write)
      const pickedPlayer = draftState.available_players?.find(p => p.player_id === selectedPlayer);
      const pickTeamName = draftState.current_team.name;
      const pickRound = draftState.draft.current_round;
      const fillingPosition = pickRound + 1; // round 1 fills Pos 2, round 2 fills Pos 3, etc.
      const pickNumber = teams.reduce((sum, t) => sum + t.picks.filter(p => p.player_name && p.position_bucket > 1).length, 0) + 1;

      // If discord_handle is missing from the join (PostgREST schema cache), fetch it directly
      let discordHandle = pickedPlayer?.discord_handle || null;
      if (!discordHandle && pickedPlayer?.player_id) {
        try {
          const { data: playerRow } = await supabase
            .from('players')
            .select('discord_handle')
            .eq('id', pickedPlayer.player_id)
            .single();
          discordHandle = playerRow?.discord_handle || null;
        } catch { /* ignore fallback errors */ }
      }

      const draftService = new DraftService(supabase);
      const result = await draftService.makeDraftPick(
        draftId, 
        draftState.current_team.id,
        selectedPlayer,
        user?.id || 'admin'
      );

      if (result.success) {
        // Notify Discord about the pick (non-blocking)
        try {
          const discord = new DiscordService(supabase as any);
          await discord.notifyDraftPick({
            teamName: pickTeamName,
            playerName: pickedPlayer?.player_name || 'Unknown',
            round: pickRound,
            pickNumber,
            positionLabel: `Pos ${fillingPosition}`,
            discordHandle,
          });
        } catch (discordErr) {
          console.warn('[DraftBoard] Discord notification failed (non-blocking):', discordErr);
        }

        setSelectedPlayer(null);
        // Remove drafted player from queue if present
        const queueEntry = draftQueue.find(q => q.player_id === selectedPlayer);
        if (queueEntry) {
          await removeFromQueue(queueEntry.id);
        }
        await loadDraftState();
        await loadQueue();
        
        if (result.draft_completed) {
          onDraftComplete?.();
        }
      } else {
        setError(result.error || 'Failed to make pick');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle close draft (admin only)
  const handleCloseDraft = async () => {
    if (!supabase || !isAdmin) return;
    if (!window.confirm('Close the draft and show the final recap? This cannot be undone.')) return;
    setClosing(true);
    setError(null);
    try {
      const draftService = new DraftService(supabase);
      const result = await draftService.closeDraft(draftId);
      if (result.success) {
        onDraftComplete?.();
      } else {
        setError(result.error || 'Failed to close draft');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setClosing(false);
    }
  };

  // Handle undo last pick (admin only)
  const handleUndoLastPick = async () => {
    if (!supabase || !isAdmin) return;
    setUndoing(true);
    setError(null);

    try {
      const draftService = new DraftService(supabase);
      const result = await draftService.undoLastPick(draftId);

      if (result.success && result.undone_pick) {
        // Show success message
        alert(`Undone: ${result.undone_pick.player_name} removed from ${result.undone_pick.team_name}`);
        // Reload draft state
        await loadDraftState();
        await loadQueue();
      } else {
        setError(result.error || 'Failed to undo pick');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUndoing(false);
    }
  };

  // ALL HOOKS MUST BE BEFORE EARLY RETURNS
  // Build map of drafted players (used later in rendering)
  const draftedPlayerNamesById = useMemo(() => {
    if (!draftState?.teams) return new Map<string, string>();
    const nameMap = new Map<string, string>();
    draftState.teams.forEach((team) => {
      team.picks.forEach((pick) => {
        if (pick.player_id && pick.player_name && !nameMap.has(pick.player_id)) {
          nameMap.set(pick.player_id, pick.player_name);
        }
      });
    });
    return nameMap;
  }, [draftState?.teams]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    );
  }

  if (!draftState) {
    return (
      <Alert severity="warning">No draft data available</Alert>
    );
  }

  const { draft, teams, available_players, current_team } = draftState;
  const isCompleted = draft.status === 'completed';

  // Find the player's team
  const myTeam = teams.find(team => 
    team.picks.some(pick => pick.player_id === playerId)
  );

  // Check if this player is a captain (position_bucket === 1)
  const myPick = myTeam?.picks.find(pick => pick.player_id === playerId);
  const isTeamCaptain = myPick?.position_bucket === 1;

  // Calculate picks until player's turn
  const calculatePicksUntilMyTurn = () => {
    if (!myTeam || !isTeamCaptain || isCompleted) return null;
    
    const myTeamIndex = teams.findIndex(t => t.id === myTeam.id);
    const currentPickIndex = draft.current_pick_index;
    
    // In snake draft, the order reverses each round
    let myPositionThisRound: number;
    if (draft.snake_direction === 'forward') {
      myPositionThisRound = myTeamIndex;
    } else {
      myPositionThisRound = teams.length - 1 - myTeamIndex;
    }
    
    // Calculate picks until my turn
    if (myPositionThisRound > currentPickIndex) {
      return myPositionThisRound - currentPickIndex;
    } else if (myPositionThisRound === currentPickIndex) {
      return 0; // It's my turn!
    } else {
      return null; // My turn has passed this round
    }
  };

  const picksUntilMyTurn = calculatePicksUntilMyTurn();
  const isMyTurn = picksUntilMyTurn === 0;
  
  // Admins can always make picks, or captain when it's specifically their turn
  const canMakePick = isAdmin || (myTeam && isTeamCaptain && isMyTurn);

  // Search filter
  const filteredAvailablePlayers = !searchQuery.trim()
    ? available_players
    : available_players.filter((p) =>
        (p.player_name || '').toLowerCase().includes(searchQuery.toLowerCase().trim())
      );

  // Queue helpers
  const queuedPlayerIds = new Set(draftQueue.map((q) => q.player_id));
  const isInQueue = (pid: string) => queuedPlayerIds.has(pid);

  // Group filtered available players by position
  const playersByBucket: Record<number, AvailableDraftPlayer[]> = {};
  filteredAvailablePlayers.forEach(p => {
    const position = p.player_position || p.position_bucket;
    if (!playersByBucket[position]) {
      playersByBucket[position] = [];
    }
    playersByBucket[position].push(p);
  });

  return (
    <Box sx={fullScreenMode ? {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1300,
      bgcolor: 'background.default',
      overflow: 'auto',
      p: 3
    } : {}}>
      {/* Admin Controls - Undo Last Pick + Close Draft */}
      {isAdmin && !isCompleted && (
        <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Tooltip title="Undo the most recent pick and return player to pool">
            <Button
              variant="outlined"
              color="warning"
              size="small"
              startIcon={undoing ? <CircularProgress size={16} /> : <UndoIcon />}
              onClick={handleUndoLastPick}
              disabled={undoing || submitting || closing}
            >
              Undo Last Pick
            </Button>
          </Tooltip>
          <Tooltip title="End the draft and show the final team recap">
            <Button
              variant="contained"
              color="error"
              size="small"
              startIcon={closing ? <CircularProgress size={16} /> : <TrophyIcon />}
              onClick={handleCloseDraft}
              disabled={undoing || submitting || closing}
            >
              Close Draft
            </Button>
          </Tooltip>
        </Box>
      )}
      {/* Captain's Team Status - Show for captains or admins only */}
      {((myTeam && isTeamCaptain) || isAdmin) && !isCompleted && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {/* Your Turn Indicator / Admin Status */}
          <Grid item xs={12} md={3}>
            <Paper 
              sx={{ 
                p: 2, 
                bgcolor: isAdmin && !myTeam ? 'secondary.main' : (isMyTurn ? 'success.main' : 'info.light'),
                color: 'white'
              }}
            >
              <Typography variant="overline" sx={{ opacity: 0.9 }}>
                {isAdmin && !myTeam ? 'ADMIN MODE' : (isMyTurn ? 'YOUR TURN!' : 'Your Next Pick')}
              </Typography>
              <Typography variant="h4" fontWeight="bold">
                {isAdmin && !myTeam ? 'ANY' : (isMyTurn ? 'NOW' : picksUntilMyTurn === null ? 'Next Round' : `${picksUntilMyTurn} pick${picksUntilMyTurn !== 1 ? 's' : ''}`)}
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                {isAdmin && !myTeam ? 'Can make picks for any team' : `Round ${draft.current_round} of 6`}
              </Typography>
            </Paper>
          </Grid>

          {/* Selected Player & Confirm Pick Widget */}
          <Grid item xs={12} md={4}>
            {selectedPlayer && canMakePick ? (
              <Paper 
                sx={{ 
                  p: 2, 
                  bgcolor: isAdmin && !myTeam ? 'secondary.light' : 'warning.light',
                  border: '2px solid',
                  borderColor: isAdmin && !myTeam ? 'secondary.main' : 'warning.main'
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="overline" color={isAdmin && !myTeam ? 'secondary.dark' : 'warning.dark'}>
                    {isAdmin && !myTeam ? 'Admin Pick' : 'Your Selection'}
                  </Typography>
                  {isAdmin && !myTeam && (
                    <Chip label="ADMIN" size="small" color="secondary" />
                  )}
                </Box>
                {(() => {
                  const player = filteredAvailablePlayers.find(p => p.player_id === selectedPlayer);
                  return player ? (
                    <>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, my: 1 }}>
                        <PlayerIcon />
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="h6" fontWeight="bold">
                            {player.player_name}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Typography variant="caption" color="text.secondary">
                              Index: {(player.handicap_index ?? 0).toFixed(1)} •
                            </Typography>
                            <PositionBadge position={player.position_bucket} size="small" />
                          </Box>
                        </Box>
                      </Box>
                      {isAdmin && !myTeam && current_team && (
                        <Alert severity="info" sx={{ mb: 1, py: 0 }}>
                          <Typography variant="caption">
                            Making pick for: <strong>{current_team.name}</strong>
                          </Typography>
                        </Alert>
                      )}
                      <Button
                        variant="contained"
                        color="success"
                        fullWidth
                        onClick={handleMakePick}
                        disabled={submitting}
                        startIcon={<CheckIcon />}
                      >
                        {submitting ? 'Confirming...' : 'Confirm Pick'}
                      </Button>
                    </>
                  ) : null;
                })()}
              </Paper>
            ) : (
              <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                <Typography variant="overline" color="text.secondary">
                  {isAdmin ? 'Admin Pick' : 'Your Selection'}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2, fontStyle: 'italic' }}>
                  {canMakePick ? 'Select a player from the list →' : 'Waiting for your turn...'}
                </Typography>
              </Paper>
            )}
          </Grid>

          {/* Your Team Roster or Current Team (for admins) */}
          <Grid item xs={12} md={5}>
            {myTeam ? (
              <Paper sx={{ p: 2 }}>
                <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                  {myTeam.name} - Your Roster
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {[1, 2, 3, 4, 5, 6].map(roundNum => {
                    const pick = myTeam.picks.find(p => p.position_bucket === roundNum);
                    const playerName = pick ? ((pick as any).player_name || 'Unknown') : 'TBD';
                    return (
                      <Chip
                        key={roundNum}
                        icon={<PlayerIcon />}
                        label={`R${roundNum}: ${playerName}`}
                        size="small"
                        color={pick ? 'primary' : 'default'}
                        variant={pick ? 'filled' : 'outlined'}
                      />
                    );
                  })}
                </Box>
              </Paper>
            ) : current_team && (
              <Paper sx={{ p: 2, bgcolor: 'secondary.light' }}>
                <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                  Current Pick: {current_team.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  Admin: Select a player to make pick for this team
                </Typography>
              </Paper>
            )}
          </Grid>
        </Grid>
      )}

      {/* Draft Status for Non-Captains or Observers */}
      {!myTeam && !isCompleted && current_team && (
        <Alert severity="info" icon={<TrophyIcon />} sx={{ mb: 3 }}>
          <Typography variant="subtitle1" fontWeight="bold">
            Current Pick: {current_team.name}
          </Typography>
          <Typography variant="body2">
            Round {draft.current_round} • Pick {draft.current_pick_index + 1} of {teams.length}
          </Typography>
        </Alert>
      )}

      {isCompleted && (
        <Alert severity="success" sx={{ mb: 3 }}>
          <Typography variant="subtitle1" fontWeight="bold">
            Draft Complete! 🎉
          </Typography>
          <Typography variant="body2">
            All teams have been filled. Good luck in the season!
          </Typography>
        </Alert>
      )}

      {/* Full Screen Toggle Button */}
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between',
        alignItems: 'center',
        mb: 2 
      }}>
        {fullScreenMode && (
          <Typography variant="h5" fontWeight="bold">
            Draft Board - Full Screen
          </Typography>
        )}
        <Box sx={{ ml: 'auto' }}>
          <Button
            variant={fullScreenMode ? 'contained' : 'outlined'}
            startIcon={fullScreenMode ? <FullscreenExitIcon /> : <FullscreenIcon />}
            onClick={() => setFullScreenMode(!fullScreenMode)}
            size={fullScreenMode ? 'medium' : 'small'}
          >
            {fullScreenMode ? 'Exit Full Screen' : 'Full Screen Board'}
          </Button>
        </Box>
      </Box>

      <Grid container spacing={3}>
        {/* Available Players Panel - LEFT SIDE - Hide in full screen mode */}
        {!fullScreenMode && (
          <Grid item xs={12} lg={4}>
          <Paper sx={{ p: 2, position: 'sticky', top: 16 }}>
            {/* Header with queue toggle */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="h6">
                {showQueue ? 'My Draft Queue' : 'Available Players'}
              </Typography>
              {canMakePick && (
                <Tooltip title={showQueue ? 'Show available players' : 'Show your draft queue'}>
                  <IconButton
                    size="small"
                    color={showQueue ? 'primary' : 'default'}
                    onClick={() => setShowQueue(!showQueue)}
                  >
                    <QueueIcon />
                  </IconButton>
                </Tooltip>
              )}
            </Box>

            {/* ── Queue Panel ── */}
            {showQueue && canMakePick && (
              <Box>
                {draftQueue.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center', fontStyle: 'italic' }}>
                    No players queued yet. Browse available players and tap + to add.
                  </Typography>
                ) : (
                  <>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                      Click a player to select them for drafting
                    </Typography>
                    {draftQueue.map((qItem, idx) => {
                      const qPlayer = available_players.find(p => p.player_id === qItem.player_id);
                      const isAvailable = !!qPlayer;
                      const isQueueSelected = selectedPlayer === qItem.player_id;
                      const queuePlayerName = qPlayer?.player_name || draftedPlayerNamesById.get(qItem.player_id) || 'Unknown Player';
                      return (
                        <Card
                          key={qItem.id}
                          sx={{
                            mb: 0.5,
                            opacity: isAvailable ? 1 : 0.5,
                            border: isQueueSelected ? '2px solid' : '1px solid',
                            borderColor: isQueueSelected ? 'primary.main' : (isAvailable ? 'primary.light' : 'divider'),
                            bgcolor: isQueueSelected ? 'primary.light' : 'background.paper',
                            cursor: isAvailable ? 'pointer' : 'default',
                            '&:hover': isAvailable ? { bgcolor: 'action.hover' } : {},
                          }}
                          onClick={() => isAvailable && setSelectedPlayer(qItem.player_id)}
                        >
                          <CardContent sx={{ p: 1, '&:last-child': { pb: 1 }, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Typography variant="caption" color="text.secondary" sx={{ width: 20, textAlign: 'center' }}>
                              {idx + 1}
                            </Typography>
                            <Box sx={{ flex: 1 }}>
                              <Typography variant="body2" fontWeight="bold" sx={{ textDecoration: isAvailable ? 'none' : 'line-through' }}>
                                {queuePlayerName}
                                {isQueueSelected && ' ✓'}
                              </Typography>
                              {qPlayer && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                  <Typography variant="caption" color="text.secondary">
                                    Idx: {(qPlayer.handicap_index ?? 0).toFixed(1)} •
                                  </Typography>
                                  <PositionBadge position={qPlayer.position_bucket} size="small" />
                                </Box>
                              )}
                            </Box>
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveInQueue(qItem.id, 'up'); }} disabled={idx === 0}>
                              <ArrowUpIcon fontSize="small" />
                            </IconButton>
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveInQueue(qItem.id, 'down'); }} disabled={idx === draftQueue.length - 1}>
                              <ArrowDownIcon fontSize="small" />
                            </IconButton>
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); removeFromQueue(qItem.id); }} color="error">
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </>
                )}
                <Divider sx={{ my: 1 }} />
                <Button size="small" onClick={() => setShowQueue(false)} startIcon={<SearchIcon />}>
                  Browse Players to Add
                </Button>
              </Box>
            )}

            {/* ── Available Players Panel ── */}
            {!showQueue && (
              <>
                {/* Search Bar */}
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Search by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  sx={{ mb: 1 }}
                  InputProps={{
                    startAdornment: <SearchIcon fontSize="small" sx={{ mr: 0.5, color: 'text.secondary' }} />,
                    endAdornment: searchQuery ? (
                      <IconButton size="small" onClick={() => setSearchQuery('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    ) : null,
                  }}
                />

                {/* Position Filter Tabs */}
                <Tabs 
                  value={selectedBucket} 
                  onChange={(_e, newValue) => setSelectedBucket(newValue)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
                >
                  <Tab label="All" value={null} />
                  {Object.keys(playersByBucket).sort().map(bucket => (
                    <Tab
                      key={bucket}
                      label={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <PositionBadge position={parseInt(bucket)} size="small" />
                          <span>({playersByBucket[parseInt(bucket)].length})</span>
                        </Box>
                      }
                      value={parseInt(bucket)}
                    />
                  ))}
                </Tabs>

                <Box sx={{ maxHeight: 600, overflowY: 'auto' }}>
                  {Object.keys(playersByBucket).sort().map(bucket => {
                    const bucketNum = parseInt(bucket);
                    const players = playersByBucket[bucketNum];
                    
                    if (selectedBucket !== null && bucketNum !== selectedBucket) {
                      return null;
                    }
                    
                    const isBucketSelectable = bucketNum !== 1;

                    return (
                      <Box key={bucket} sx={{ mb: 2 }}>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mb: 1, opacity: isBucketSelectable ? 1 : 0.6 }}>
                          <PositionBadge position={bucketNum} size="small" />
                          <Typography variant="body2" color="text.secondary">
                            ({players.length} players)
                          </Typography>
                        </Box>
                        
                        {players.map(p => {
                          const isSelected = selectedPlayer === p.player_id;
                          const canSelect = !isCompleted && current_team && isBucketSelectable && (isAdmin || canMakePick);
                          const queued = isInQueue(p.player_id);

                          return (
                            <Card 
                              key={p.player_id}
                              sx={{ 
                                mb: 1,
                                cursor: canSelect ? 'pointer' : 'default',
                                bgcolor: isSelected ? 'primary.light' : (queued ? 'warning.light' : 'background.paper'),
                                border: isSelected ? '2px solid' : '1px solid',
                                borderColor: isSelected ? 'primary.main' : (queued ? 'warning.main' : 'divider'),
                                '&:hover': canSelect ? { bgcolor: 'action.hover' } : {}
                              }}
                              onClick={() => canSelect && setSelectedPlayer(p.player_id)}
                            >
                              <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                  <PlayerIcon fontSize="small" />
                                  <Box sx={{ flex: 1 }}>
                                    <Typography variant="body2" fontWeight="bold">
                                      {p.player_name}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                      Index: {(p.handicap_index ?? 0).toFixed(1)}
                                      {queued && ' • Queued'}
                                    </Typography>
                                  </Box>
                                  {canMakePick && !queued && (
                                    <Tooltip title="Add to queue">
                                      <IconButton
                                        size="small"
                                        onClick={(e) => { e.stopPropagation(); addToQueue(p.player_id); }}
                                      >
                                        <AddIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                </Box>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </Box>
                    );
                  })}
                </Box>
              </>
            )}
          </Paper>
        </Grid>
        )}

        {/* Draft Board - RIGHT SIDE (Full width in full screen mode) */}
        <Grid item xs={12} lg={fullScreenMode ? 12 : 8}>
          <Paper sx={{ 
            p: fullScreenMode ? 3 : 2, 
            overflowX: 'auto',
            ...(fullScreenMode && {
              maxWidth: '100%',
              boxShadow: 0
            })
          }}>
            {!fullScreenMode && (
              <Typography variant="h6" gutterBottom>
                Draft Board
              </Typography>
            )}
            
            <Box sx={{ 
              display: 'flex', 
              gap: fullScreenMode ? 3 : 2, 
              minWidth: 'max-content',
              justifyContent: fullScreenMode ? 'center' : 'flex-start',
              flexWrap: fullScreenMode ? 'wrap' : 'nowrap'
            }}>
              {teams.map((team) => {
                const isCurrentTeam = current_team?.id === team.id;
                const isMyTeamColumn = myTeam?.id === team.id;
                
                return (
                  <Box 
                    key={team.id} 
                    sx={{ 
                      minWidth: fullScreenMode ? 250 : 200,
                      flex: fullScreenMode ? 1 : undefined,
                      border: '2px solid',
                      borderColor: isMyTeamColumn ? 'success.main' : (isCurrentTeam ? 'primary.main' : 'divider'),
                      borderRadius: 1,
                      bgcolor: isMyTeamColumn ? 'success.light' : (isCurrentTeam ? 'primary.light' : 'background.paper'),
                      p: 1
                    }}
                  >
                    {/* Team Header */}
                    <Box sx={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: 1, 
                      mb: 2,
                      p: 1,
                      bgcolor: isMyTeamColumn ? 'success.main' : (isCurrentTeam ? 'primary.main' : 'grey.100'),
                      borderRadius: 1
                    }}>
                      <Typography 
                        variant="subtitle2" 
                        fontWeight="bold"
                        color={(isMyTeamColumn || isCurrentTeam) ? 'white' : 'text.primary'}
                        sx={{ flex: 1 }}
                      >
                        {team.name}
                        {isMyTeamColumn && ' (You)'}
                      </Typography>
                      {(isCurrentTeam || isMyTeamColumn) && <TrophyIcon fontSize="small" sx={{ color: 'white' }} />}
                    </Box>

                    {/* Team Picks - 6 rounds */}
                    {[1, 2, 3, 4, 5, 6].map(roundNum => {
                      const pick = team.picks.find(p => p.position_bucket === roundNum);
                      
                      return (
                        <Box 
                          key={roundNum}
                          sx={{ 
                            p: 1.5, 
                            mb: 1, 
                            bgcolor: pick ? 'background.paper' : 'action.hover',
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1,
                            minHeight: 60,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                            {pick ? <CheckIcon fontSize="small" color="success" /> : <EmptyIcon fontSize="small" />}
                            <Typography variant="caption" color="text.secondary">
                              {pick ? `Drafted Rd ${pick.round_number}` : `Position ${roundNum}`}
                            </Typography>
                          </Box>
                          {pick ? (
                            <React.Fragment>
                              <Typography variant="body2" fontWeight="bold">
                                {pick.player_name || `Player ${pick.player_id.substring(0, 8)}`}
                              </Typography>
                              <Box sx={{ mt: 0.5 }}>
                                <PositionBadge position={pick.position_bucket} size="small" />
                              </Box>
                            </React.Fragment>
                          ) : (
                            <Typography variant="caption" color="text.disabled" fontStyle="italic">
                              Not picked yet
                            </Typography>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                );
              })}
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default DraftBoard;
