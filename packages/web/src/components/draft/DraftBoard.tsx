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
  EmojiEvents as TrophyIcon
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
  const { player } = useAuth();
  const [draftState, setDraftState] = useState<DraftStateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);

  // Load draft state
  const loadDraftState = async () => {
    if (!supabase) return;

    try {
      const draftService = new DraftService(supabase);
      const result = await draftService.getDraftState(draftId);
      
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
    
    // Poll for updates every 3 seconds
    const interval = setInterval(loadDraftState, 3000);
    return () => clearInterval(interval);
  }, [draftId, supabase]);

  // Reset selected bucket if it no longer exists in available players
  useEffect(() => {
    if (!draftState || selectedBucket === null) return;
    
    const playersByBucket = draftState.available_players.reduce((acc, player) => {
      if (!acc[player.position_bucket]) {
        acc[player.position_bucket] = [];
      }
      acc[player.position_bucket].push(player);
      return acc;
    }, {} as Record<number, AvailableDraftPlayer[]>);
    
    const availableBuckets = Object.keys(playersByBucket).map(b => parseInt(b));
    if (!availableBuckets.includes(selectedBucket)) {
      setSelectedBucket(null);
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
        player?.id || 'admin'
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

  // Group available players by position bucket
  const playersByBucket: Record<number, AvailableDraftPlayer[]> = {};
  available_players.forEach(player => {
    if (!playersByBucket[player.position_bucket]) {
      playersByBucket[player.position_bucket] = [];
    }
    playersByBucket[player.position_bucket].push(player);
  });

  return (
    <Box>
      {/* Draft Status */}
      {!isCompleted && current_team && (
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

      <Grid container spacing={3}>
        {/* Available Players Panel - LEFT SIDE */}
        <Grid item xs={12} lg={4}>
          <Paper sx={{ p: 2, position: 'sticky', top: 16 }}>
            <Typography variant="h6" gutterBottom>
              Available Players
            </Typography>

            {/* Bucket Filter Tabs */}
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
                  label={`Bucket ${bucket}`} 
                  value={parseInt(bucket)}
                />
              ))}
            </Tabs>

            <Box sx={{ maxHeight: 600, overflowY: 'auto' }}>
              {Object.keys(playersByBucket).sort().map(bucket => {
                const bucketNum = parseInt(bucket);
                const players = playersByBucket[bucketNum];
                
                // Filter by selected bucket
                if (selectedBucket !== null && bucketNum !== selectedBucket) {
                  return null;
                }
                
                // In round 1, only bucket 1 is selectable
                // In rounds 2+, all displayed buckets are selectable (function filters already)
                const isBucketSelectable = draft.current_round === 1 ? bucketNum === 1 : true;

                return (
                  <Box key={bucket} sx={{ mb: 2 }}>
                    <Chip 
                      label={`Bucket ${bucket} (${players.length} players)`}
                      size="small"
                      color={isBucketSelectable ? 'primary' : 'default'}
                      sx={{ mb: 1 }}
                    />
                    
                    {players.map(player => {
                      const isSelected = selectedPlayer === player.player_id;
                      const canSelect = !isCompleted && current_team && isBucketSelectable;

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

            {/* Make Pick Button */}
            {!isCompleted && current_team && selectedPlayer && (
              <Button
                variant="contained"
                fullWidth
                onClick={handleMakePick}
                disabled={submitting}
                sx={{ mt: 2 }}
              >
                {submitting ? 'Making Pick...' : 'Confirm Pick'}
              </Button>
            )}
          </Paper>
        </Grid>

        {/* Draft Board - RIGHT SIDE */}
        <Grid item xs={12} lg={8}>
          <Paper sx={{ p: 2, overflowX: 'auto' }}>
            <Typography variant="h6" gutterBottom>Draft Board</Typography>
            
            <Box sx={{ display: 'flex', gap: 2, minWidth: 'max-content' }}>
              {teams.map((team) => {
                const isCurrentTeam = current_team?.id === team.id;
                
                return (
                  <Box 
                    key={team.id} 
                    sx={{ 
                      minWidth: 200,
                      border: isCurrentTeam ? '2px solid' : '1px solid',
                      borderColor: isCurrentTeam ? 'primary.main' : 'divider',
                      borderRadius: 1,
                      bgcolor: isCurrentTeam ? 'primary.light' : 'background.paper',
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
                      bgcolor: isCurrentTeam ? 'primary.main' : 'grey.100',
                      borderRadius: 1
                    }}>
                      <Typography 
                        variant="subtitle2" 
                        fontWeight="bold"
                        color={isCurrentTeam ? 'white' : 'text.primary'}
                        sx={{ flex: 1 }}
                      >
                        {team.name}
                      </Typography>
                      {isCurrentTeam && <TrophyIcon fontSize="small" sx={{ color: 'white' }} />}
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
                            bgcolor: pick ? 'success.light' : 'grey.50',
                            borderRadius: 1,
                            minHeight: 60,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center'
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
                                Bucket {pick.position_bucket}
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
