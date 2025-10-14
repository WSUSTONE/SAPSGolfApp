import React, { useState, useEffect } from 'react';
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
  Tab
} from '@mui/material';
import { 
  CheckCircle as CheckIcon,
  RadioButtonUnchecked as EmptyIcon,
  Person as PlayerIcon,
  EmojiEvents as TrophyIcon,
  Fullscreen as FullscreenIcon,
  FullscreenExit as FullscreenExitIcon
} from '@mui/icons-material';
import { DraftService, type AvailableDraftPlayer } from '@saps-golf/shared';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAuth } from '../../contexts/AuthContext';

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
  
  // Use admin mode instead of just admin role
  const isAdmin = hasAdminRole && adminModeEnabled;
  
  // Debug admin status
  console.log('🔐 Draft Admin Status Check:', {
    hasAdminRole,
    adminModeEnabled,
    finalIsAdmin: isAdmin,
    userId: user?.id
  });
  const [draftState, setDraftState] = useState<DraftStateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);
  const [fullScreenMode, setFullScreenMode] = useState(false);

  // Load draft state
  const loadDraftState = async () => {
    if (!supabase) return;

    try {
      const draftService = new DraftService(supabase);
      
      // Determine which team's perspective to use for server-side filtering
      let filterByTeamId: string | null = null;
      
      // First load to get team information
      console.log('🔍 Initial load to determine team info...');
      const initialResult = await draftService.getDraftState(draftId, null);
      if (!initialResult.success || !initialResult.data) {
        console.error('❌ Initial load failed:', initialResult.error);
        setError(initialResult.error || 'Failed to load draft state');
        return;
      }
      
      console.log('✅ Initial load successful, finding player team...');
      // Find the player's team from the loaded data
      const playerTeam = initialResult.data.teams.find(team => 
        team.picks.some(pick => pick.player_id === player?.id)
      );
      
      console.log('🔍 Player team search result:', {
        playerId: player?.id,
        foundTeam: playerTeam?.name,
        totalTeams: initialResult.data.teams.length
      });
      
      // Determine filtering based on user role
      if (isAdmin) {
        // Admin: Show players for current drafting team
        filterByTeamId = initialResult.data.current_team?.id || null;
      } else if (playerTeam) {
        // Check if player is team captain (position_bucket 1)
        const playerPick = playerTeam.picks.find(pick => pick.player_id === player?.id);
        const isTeamCaptain = playerPick?.position_bucket === 1;
        
        if (isTeamCaptain) {
          // Team captain: Show players for their own team
          filterByTeamId = playerTeam.id;
        } else {
          // Regular team member: Show all players (null = no filtering)
          filterByTeamId = null;
        }
      } else {
        // Observer: Show all players
        filterByTeamId = null;
      }
      
      // Debug: Show team's current picks and needed positions
      if (playerTeam) {
        const teamPicks = playerTeam.picks.map(pick => ({
          position: pick.position_bucket,
          player: (pick as any).player_name || 'Unknown'
        }));
        const filledPositions = teamPicks.map(p => p.position).filter(p => p != null);
        const neededPositions = [1, 2, 3, 4, 5, 6].filter(pos => !filledPositions.includes(pos));
        
        console.log('🏆 Team Analysis:', {
          team: playerTeam.name,
          teamId: playerTeam.id,
          currentPicks: teamPicks,
          filledPositions,
          neededPositions
        });
      }
      
      console.log('🔄 Loading draft state with smart filtering:', {
        isAdmin,
        playerTeam: playerTeam?.name,
        playerTeamId: playerTeam?.id,
        isTeamCaptain: playerTeam ? playerTeam.picks.find(pick => pick.player_id === player?.id)?.position_bucket === 1 : false,
        filterByTeamId: filterByTeamId || 'all players',
        currentDraftingTeam: initialResult.data.current_team?.name
      });
      
      console.log('🚀 CALLING SERVER with team ID:', filterByTeamId);
      
      // Load with appropriate filtering (server RPC function is now fixed)
      const result = await draftService.getDraftState(draftId, filterByTeamId);
      
      if (result.success && result.data) {
        setDraftState(result.data as DraftStateData);
        
        // Check if draft is complete
        if (result.data.draft.status === 'completed') {
          onDraftComplete?.();
        }
      } else {
        setError(result.error || 'Failed to load draft state');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDraftState();
  }, [draftId, player, isAdmin, supabase]);

  // Real-time subscription to draft changes instead of polling
  useEffect(() => {
    if (!supabase || !draftState || draftState.draft.status !== 'in_progress') return;

    console.log('🔄 Setting up real-time subscription for draft changes...');
    
    // Subscribe to draft_picks table changes
    const subscription = supabase
      .channel(`draft-${draftId}`)
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'draft_picks',
          filter: `draft_id=eq.${draftId}`
        },
        (payload) => {
          console.log('🎯 Draft pick change detected:', payload);
          // Reload draft state when picks change
          loadDraftState();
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
        (payload) => {
          console.log('🎯 Draft status change detected:', payload);
          // Reload when draft status changes
          loadDraftState();
        }
      )
      .subscribe();

    return () => {
      console.log('🔄 Cleaning up real-time subscription...');
      supabase.removeChannel(subscription);
    };
  }, [draftState?.draft.status, draftId, supabase]);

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
      const draftService = new DraftService(supabase);
      const result = await draftService.makeDraftPick(
        draftId, 
        draftState.current_team.id,
        selectedPlayer,
        user?.id || 'admin'
      );

      if (result.success) {
        setSelectedPlayer(null);
        await loadDraftState();
        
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

  // Find the player's team (if they're a captain)
  const myTeam = teams.find(team => 
    team.picks.some(pick => pick.player_id === player?.id)
  );

  // Calculate picks until player's turn
  const calculatePicksUntilMyTurn = () => {
    if (!myTeam || isCompleted) return null;
    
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
  const canMakePick = isAdmin || (myTeam && isMyTurn);

  // Server now handles filtering correctly, so just return the players
  const getFilteredAvailablePlayers = () => {
    const userType = isAdmin ? 'admin' : myTeam ? 'team_member' : 'observer';
    
    // Debug: Show what positions are available from the fixed server
    const availablePositions = [...new Set(available_players.map(p => p.player_position || p.position_bucket))].sort();
    const playersByPosition = available_players.reduce((acc, player) => {
      const pos = player.player_position || player.position_bucket;
      if (!acc[pos]) acc[pos] = 0;
      acc[pos]++;
      return acc;
    }, {} as Record<number, number>);
    
    console.log(`🎯 Fixed server-filtered players for ${userType}:`, {
      isAdmin,
      myTeam: myTeam?.name,
      currentTeam: current_team?.name,
      totalAvailable: available_players.length,
      availablePositions,
      playersByPosition,
      note: 'Server RPC function is now fixed!'
    });

    // Server has already applied the correct filtering based on:
    // - Admin: Current team's needs
    // - Team Captain: Own team's needs  
    // - Team Member: All players
    // - Observer: All players
    return available_players;
  };

  const filteredAvailablePlayers = getFilteredAvailablePlayers();

  // Group filtered available players by position
  const playersByBucket: Record<number, AvailableDraftPlayer[]> = {};
  filteredAvailablePlayers.forEach(player => {
    const position = player.player_position || player.position_bucket; // Handle both old and new column names
    if (!playersByBucket[position]) {
      playersByBucket[position] = [];
    }
    playersByBucket[position].push(player);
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
      {/* Captain's Team Status - Show for captains or admins */}
      {(myTeam || isAdmin) && !isCompleted && (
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
                          <Typography variant="caption" color="text.secondary">
                            Index: {player.player_index.toFixed(1)} • Position {player.position_bucket}
                          </Typography>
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
                    const pick = myTeam.picks.find(p => p.round_number === roundNum);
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
            <Typography variant="h6" gutterBottom>
              Available Players
            </Typography>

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
                  label={`Position ${bucket}`} 
                  value={parseInt(bucket)}
                />
              ))}
            </Tabs>

            <Box sx={{ maxHeight: 600, overflowY: 'auto' }}>
              
              {Object.keys(playersByBucket).sort().map(bucket => {
                const bucketNum = parseInt(bucket);
                const players = playersByBucket[bucketNum];
                
                // Filter by selected position
                if (selectedBucket !== null && bucketNum !== selectedBucket) {
                  return null;
                }
                
                // In round 1, only position 1 is selectable
                // In rounds 2+, all displayed positions are selectable (function filters already)
                const isBucketSelectable = draft.current_round === 1 ? bucketNum === 1 : true;

                return (
                  <Box key={bucket} sx={{ mb: 2 }}>
                    <Chip 
                      label={`Position ${bucket} (${players.length} players)`}
                      size="small"
                      color={isBucketSelectable ? 'primary' : 'default'}
                      sx={{ mb: 1 }}
                    />
                    
                    {players.map(player => {
                      const isSelected = selectedPlayer === player.player_id;
                      const canSelect = !isCompleted && current_team && isBucketSelectable && (isAdmin || canMakePick);

                      return (
                        <Card 
                          key={player.player_id}
                          sx={{ 
                            mb: 1,
                            cursor: canSelect ? 'pointer' : 'default',
                            bgcolor: isSelected ? 'primary.light' : 'background.paper',
                            border: isSelected ? '2px solid' : '1px solid',
                            borderColor: isSelected ? 'primary.main' : 'divider',
                            '&:hover': canSelect ? {
                              bgcolor: 'action.hover'
                            } : {}
                          }}
                          onClick={() => canSelect && setSelectedPlayer(player.player_id)}
                        >
                          <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <PlayerIcon fontSize="small" />
                              <Box sx={{ flex: 1 }}>
                                <Typography variant="body2" fontWeight="bold">
                                  {player.player_name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  Index: {player.player_index.toFixed(1)}
                                </Typography>
                              </Box>
                            </Box>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </Box>
                );
              })}
            </Box>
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
                      const pick = team.picks.find(p => p.round_number === roundNum);
                      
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
                              Round {roundNum}
                            </Typography>
                          </Box>
                          {pick ? (
                            <React.Fragment>
                              <Typography variant="body2" fontWeight="bold">
                                {pick.player_name || `Player ${pick.player_id.substring(0, 8)}`}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Position {pick.position_bucket}
                              </Typography>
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
