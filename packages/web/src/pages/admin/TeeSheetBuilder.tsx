import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Paper,
  Chip,
  CircularProgress,
  Alert,
  Grid,
  Divider,
  TextField,
  IconButton,
  Tooltip,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Add as AddIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
  Warning as WarningIcon,
  AutoAwesome as AutoIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

interface GroupPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  handicap_index: number | null;
}

interface PlayingGroup {
  group_id: string;
  tee_time: string | null;
  starting_hole: number;
  is_submitted: boolean;
  players: GroupPlayer[];
}

interface TournamentPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  handicap_index: number | null;
}

const TeeSheetBuilder: React.FC = () => {
  const { id: tournamentId, roundId } = useParams<{ id: string; roundId: string }>();
  const supabase = useSupabase();

  const [loading, setLoading] = useState(true);
  const [tournamentName, setTournamentName] = useState('');
  const [roundName, setRoundName] = useState('');
  const [scoringType, setScoringType] = useState<string | null>(null);
  const [groups, setGroups] = useState<PlayingGroup[]>([]);
  const [allPlayers, setAllPlayers] = useState<TournamentPlayer[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ msg: string; sev: 'success' | 'error' } | null>(null);

  // New group dialog
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newTeeTime, setNewTeeTime] = useState('');
  const [newStartingHole, setNewStartingHole] = useState('1');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Auto-generate dialog
  const [autoGenOpen, setAutoGenOpen] = useState(false);
  const [autoGenOverwrite, setAutoGenOverwrite] = useState(false);
  const [autoGenerating, setAutoGenerating] = useState(false);

  const loadData = useCallback(async () => {
    if (!tournamentId || !roundId) return;
    setLoading(true);
    try {
      // Load tournament name
      const { data: t } = await (supabase as any)
        .from('tournaments')
        .select('name, scoring_type')
        .eq('id', tournamentId)
        .single();
      if (t) { setTournamentName(t.name); setScoringType(t.scoring_type ?? null); }

      // Load round name
      const { data: r } = await (supabase as any)
        .from('tournament_rounds')
        .select('name, round_number')
        .eq('id', roundId)
        .single();
      if (r) setRoundName(r.name ?? `Round ${r.round_number}`);

      // Load enrolled players with their team info
      const { data: players } = await (supabase as any)
        .from('tournament_players')
        .select(`
          player_id,
          index_override,
          players!inner(name, handicap_index),
          tournament_teams(name)
        `)
        .eq('tournament_id', tournamentId)
        .eq('is_active', true);

      const normalized: TournamentPlayer[] = (players ?? []).map((p: any) => ({
        player_id: p.player_id,
        player_name: p.players?.name ?? 'Unknown',
        team_id: p.team_id ?? null,
        team_name: p.tournament_teams?.name ?? null,
        handicap_index: p.index_override ?? p.players?.handicap_index ?? null,
      }));
      setAllPlayers(normalized);

      // Load playing groups
      const { data: groupData } = await (supabase as any).rpc('get_playing_groups', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
      });
      setGroups(groupData ?? []);
    } catch (err) {
      console.error('Error loading tee sheet data:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, supabase]);

  useEffect(() => { loadData(); }, [loadData]);

  // For best_ball_2: auto-generate groups on first load if none exist
  useEffect(() => {
    if (scoringType === 'best_ball_2' && !loading && groups.length === 0 && tournamentId && roundId) {
      (async () => {
        try {
          const { data, error } = await (supabase as any).rpc('admin_generate_playing_groups_from_teams', {
            p_tournament_id: tournamentId,
            p_round_id: roundId,
            p_overwrite: false,
          });
          if (!error && data?.success && data.groups_created > 0) {
            await loadData();
          }
        } catch { /* silent — user can always click Auto-Generate manually */ }
      })();
    }
  }, [scoringType, loading, groups.length, tournamentId, roundId, supabase, loadData]);

  const assignedPlayerIds = useMemo(() => {
    const ids = new Set<string>();
    groups.forEach(g => g.players.forEach(p => ids.add(p.player_id)));
    return ids;
  }, [groups]);

  const unassignedPlayers = useMemo(
    () => allPlayers.filter(p => !assignedPlayerIds.has(p.player_id))
      .sort((a, b) => a.player_name.localeCompare(b.player_name)),
    [allPlayers, assignedPlayerIds]
  );

  const hasTeammate = (group: PlayingGroup, player: TournamentPlayer) => {
    if (!player.team_id) return false;
    return group.players.some(p => p.team_id === player.team_id);
  };

  const handleAutoGenerate = async () => {
    if (!tournamentId || !roundId) return;
    setAutoGenerating(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_generate_playing_groups_from_teams', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_overwrite: autoGenOverwrite,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to generate groups');
      setSnack({ msg: `Created ${data.groups_created} groups, assigned ${data.players_assigned} players`, sev: 'success' });
      setAutoGenOpen(false);
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error generating groups', sev: 'error' });
    } finally {
      setAutoGenerating(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!tournamentId || !roundId) return;
    setCreatingGroup(true);
    try {
      const { data, error } = await (supabase as any).rpc('create_playing_group', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_tee_time: newTeeTime || null,
        p_starting_hole: parseInt(newStartingHole, 10) || 1,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to create group');
      setSnack({ msg: 'Group created', sev: 'success' });
      setNewGroupOpen(false);
      setNewTeeTime('');
      setNewStartingHole('1');
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error creating group', sev: 'error' });
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAssign = async (groupId: string) => {
    if (!selectedPlayerId) return;
    setActionLoading(`assign-${groupId}`);
    try {
      const { data, error } = await (supabase as any).rpc('assign_player_to_group', {
        p_group_id: groupId,
        p_player_id: selectedPlayerId,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to assign');
      setSelectedPlayerId(null);
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error assigning player', sev: 'error' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemove = async (groupId: string, playerId: string) => {
    setActionLoading(`remove-${groupId}-${playerId}`);
    try {
      const { data, error } = await (supabase as any).rpc('remove_player_from_group', {
        p_group_id: groupId,
        p_player_id: playerId,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to remove');
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error removing player', sev: 'error' });
    } finally {
      setActionLoading(null);
    }
  };

  const selectedPlayer = selectedPlayerId
    ? unassignedPlayers.find(p => p.player_id === selectedPlayerId) ?? null
    : null;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 2 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/admin/tournaments/${tournamentId}/rounds`}
        >
          Back to Rounds
        </Button>
        <Box>
          <Typography variant="h5">{tournamentName} — Tee Sheet</Typography>
          <Typography variant="body2" color="text.secondary">{roundName}</Typography>
        </Box>
      </Box>

      <Grid container spacing={3}>
        {/* Left panel — unassigned players (hidden for best_ball_2, teams drive group creation) */}
        {scoringType !== 'best_ball_2' && <Grid item xs={12} md={4}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
              Unassigned Players ({unassignedPlayers.length})
            </Typography>
            {selectedPlayer && (
              <Alert severity="info" sx={{ mb: 1 }} onClose={() => setSelectedPlayerId(null)}>
                Selected: <strong>{selectedPlayer.player_name}</strong>
                {selectedPlayer.team_name && ` (${selectedPlayer.team_name})`}
                — click a group's + button to assign
              </Alert>
            )}
            <Divider sx={{ mb: 1 }} />
            {unassignedPlayers.length === 0 ? (
              <Typography color="text.secondary" variant="body2" sx={{ py: 2, textAlign: 'center' }}>
                All players assigned
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: '65vh', overflowY: 'auto' }}>
                {unassignedPlayers.map(p => (
                  <Box
                    key={p.player_id}
                    onClick={() => setSelectedPlayerId(prev => prev === p.player_id ? null : p.player_id)}
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: 1,
                      cursor: 'pointer',
                      border: '1px solid',
                      borderColor: selectedPlayerId === p.player_id ? 'primary.main' : 'divider',
                      bgcolor: selectedPlayerId === p.player_id ? 'primary.50' : 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <Typography variant="body2" fontWeight={selectedPlayerId === p.player_id ? 'bold' : 'normal'}>
                      {p.player_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {p.team_name ?? 'No team'} · Idx {p.handicap_index?.toFixed(1) ?? '—'}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Grid>}

        {/* Right panel — playing groups */}
        <Grid item xs={12} md={scoringType === 'best_ball_2' ? 12 : 8}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle1" fontWeight="bold">
              Playing Groups ({groups.length})
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                variant={scoringType === 'best_ball_2' ? 'contained' : 'outlined'}
                size="small"
                startIcon={<AutoIcon />}
                onClick={() => { setAutoGenOverwrite(false); setAutoGenOpen(true); }}
              >
                Auto-Generate
              </Button>
              <Button
                variant={scoringType === 'best_ball_2' ? 'outlined' : 'contained'}
                size="small"
                startIcon={<AddIcon />}
                onClick={() => setNewGroupOpen(true)}
              >
                New Group
              </Button>
            </Box>
          </Box>

          {groups.length === 0 ? (
            <Paper elevation={1} sx={{ p: 4, textAlign: 'center' }}>
              <Typography color="text.secondary">
                {scoringType === 'best_ball_2'
                  ? 'No groups yet. Set tee times per team in Edit Round, then click Auto-Generate.'
                  : 'No groups yet. Click "New Group" to create tee times.'}
              </Typography>
            </Paper>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {groups.map(group => {
                const teammateWarning = selectedPlayer && hasTeammate(group, selectedPlayer);
                const canAdd = selectedPlayerId && !group.is_submitted && group.players.length < 4;
                return (
                  <Paper key={group.group_id} elevation={1} sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                      <Box>
                        <Typography variant="subtitle2">
                          {group.tee_time
                            ? `Tee: ${group.tee_time.slice(0, 5)}`
                            : 'No tee time'}
                          {' · '}
                          Hole {group.starting_hole}
                        </Typography>
                        {group.is_submitted && (
                          <Chip label="Submitted" size="small" color="success" sx={{ mt: 0.5 }} />
                        )}
                      </Box>
                      {!group.is_submitted && (
                        <Tooltip
                          title={
                            !selectedPlayerId
                              ? 'Select a player on the left first'
                              : group.players.length >= 4
                              ? 'Group is full (max 4)'
                              : teammateWarning
                              ? `Warning: ${selectedPlayer?.team_name} already in this group`
                              : `Add ${selectedPlayer?.player_name}`
                          }
                        >
                          <span>
                            <IconButton
                              color={teammateWarning ? 'warning' : 'primary'}
                              size="small"
                              disabled={!canAdd || actionLoading === `assign-${group.group_id}`}
                              onClick={() => handleAssign(group.group_id)}
                            >
                              {actionLoading === `assign-${group.group_id}`
                                ? <CircularProgress size={18} />
                                : teammateWarning
                                ? <WarningIcon />
                                : <PersonAddIcon />
                              }
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </Box>

                    <Divider sx={{ mb: 1 }} />

                    {group.players.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">No players assigned</Typography>
                    ) : (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {group.players.map(p => (
                          <Chip
                            key={p.player_id}
                            label={`${p.player_name} (${p.team_name ?? '—'})`}
                            size="small"
                            onDelete={
                              group.is_submitted
                                ? undefined
                                : () => handleRemove(group.group_id, p.player_id)
                            }
                            deleteIcon={
                              actionLoading === `remove-${group.group_id}-${p.player_id}`
                                ? <CircularProgress size={14} />
                                : <PersonRemoveIcon />
                            }
                          />
                        ))}
                      </Box>
                    )}

                    {group.players.length === 1 && !group.is_submitted && (
                      <Typography variant="caption" color="warning.main" sx={{ mt: 0.5, display: 'block' }}>
                        Groups need at least 2 players
                      </Typography>
                    )}

                    {group.players.length >= 2 && (
                      <Box sx={{ mt: 1, display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                          size="small"
                          variant="contained"
                          component={Link}
                          to={`/tournaments/${tournamentId}/rounds/${roundId}/group/${group.group_id}`}
                        >
                          {group.is_submitted ? 'View Scorecard' : 'Enter Scores'}
                        </Button>
                      </Box>
                    )}
                  </Paper>
                );
              })}
            </Box>
          )}
        </Grid>
      </Grid>

      {/* Auto-Generate dialog */}
      <Dialog open={autoGenOpen} onClose={() => setAutoGenOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Auto-Generate Playing Groups</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Creates one playing group per tournament team using their round tee times.
            Teams must be set up and players assigned to teams first.
          </Typography>
          {groups.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {groups.length} existing group{groups.length !== 1 ? 's' : ''} found.
            </Alert>
          )}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Button
              variant={!autoGenOverwrite ? 'contained' : 'outlined'}
              size="small"
              onClick={() => setAutoGenOverwrite(false)}
            >
              Keep existing groups, add new
            </Button>
            <Button
              variant={autoGenOverwrite ? 'contained' : 'outlined'}
              color="warning"
              size="small"
              onClick={() => setAutoGenOverwrite(true)}
            >
              Clear all groups and regenerate
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAutoGenOpen(false)} disabled={autoGenerating}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAutoGenerate}
            disabled={autoGenerating}
            startIcon={autoGenerating ? <CircularProgress size={16} /> : <AutoIcon />}
          >
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      {/* New Group dialog */}
      <Dialog open={newGroupOpen} onClose={() => setNewGroupOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>New Playing Group</DialogTitle>
        <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            label="Tee Time (optional)"
            type="time"
            value={newTeeTime}
            onChange={e => setNewTeeTime(e.target.value)}
            fullWidth
            InputLabelProps={{ shrink: true }}
          />
          <FormControl fullWidth>
            <InputLabel id="starting-hole-label">Starting Hole</InputLabel>
            <Select
              labelId="starting-hole-label"
              value={newStartingHole}
              label="Starting Hole"
              onChange={e => setNewStartingHole(e.target.value)}
            >
              {Array.from({ length: 18 }, (_, i) => i + 1).map(h => (
                <MenuItem key={h} value={String(h)}>Hole {h}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewGroupOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleCreateGroup}
            disabled={creatingGroup}
          >
            {creatingGroup ? <CircularProgress size={20} /> : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!snack}
        autoHideDuration={4000}
        onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snack?.sev ?? 'info'} onClose={() => setSnack(null)}>
          {snack?.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TeeSheetBuilder;
