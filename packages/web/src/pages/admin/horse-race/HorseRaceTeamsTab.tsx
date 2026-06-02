import React, { useState, useMemo } from 'react';
import {
  Box,
  Typography,
  Alert,
  Button,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Grid,
  Stack,
  TextField,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Tooltip,
  Chip,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
} from '@mui/icons-material';
import { Tournament, TournamentPlayer, TournamentTeam } from '@saps-golf/core';
import { useSupabase } from '../../../contexts/SupabaseContext';
import { nextTeamName } from './horseRaceUtils';

interface Props {
  tournament: Tournament & { team_size?: number | null };
  players: TournamentPlayer[];
  teams: TournamentTeam[];
  onChange: () => void;
}

const HorseRaceTeamsTab: React.FC<Props> = ({ tournament, players, teams, onChange }) => {
  const supabase = useSupabase();
  const teamSize = tournament.team_size || 2;

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [renamingTeamId, setRenamingTeamId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [assignMenu, setAssignMenu] = useState<{
    anchor: HTMLElement;
    playerId: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TournamentTeam | null>(null);

  // ── Derived state ─────────────────────────────────────────────────────────
  const unassigned = useMemo(
    () =>
      players
        .filter(p => !p.team_id)
        .sort((a, b) => {
          const an = (a as any).player?.name ?? '';
          const bn = (b as any).player?.name ?? '';
          return an.localeCompare(bn);
        }),
    [players]
  );

  const playersByTeam = useMemo(() => {
    const map = new Map<string, TournamentPlayer[]>();
    for (const team of teams) map.set(team.id, []);
    for (const p of players) {
      if (p.team_id && map.has(p.team_id)) map.get(p.team_id)!.push(p);
    }
    return map;
  }, [players, teams]);

  const sortedTeams = useMemo(
    () => [...teams].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    [teams]
  );

  // ── Mutations ─────────────────────────────────────────────────────────────
  const handleCreateTeam = async () => {
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_create_team', {
        p_tournament_id: tournament.id,
        p_name: nextTeamName(teams),
      });
      if (err) throw err;
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create team');
    } finally {
      setSaving(false);
    }
  };

  const handleRenameTeam = async (teamId: string) => {
    const newName = renameValue.trim();
    if (!newName) {
      setRenamingTeamId(null);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_rename_team', {
        p_team_id: teamId,
        p_name: newName,
      });
      if (err) throw err;
      setRenamingTeamId(null);
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to rename team');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError(null);
    try {
      // FK on tournament_players.team_id is ON DELETE SET NULL, so deleting the
      // team will leave its players in the unassigned column automatically.
      const { error: err } = await (supabase as any).rpc('hr_delete_team', {
        p_team_id: deleteTarget.id,
      });
      if (err) throw err;
      setDeleteTarget(null);
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete team');
    } finally {
      setSaving(false);
    }
  };

  const setPlayerTeam = async (playerId: string, teamId: string | null) => {
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_set_player_team', {
        p_tournament_player_id: playerId,
        p_team_id: teamId,
      });
      if (err) throw err;
      setAssignMenu(null);
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update player team');
    } finally {
      setSaving(false);
    }
  };

  // ── Render helpers ────────────────────────────────────────────────────────
  const playerName = (p: TournamentPlayer): string =>
    (p as any).player?.name ?? `Player ${p.player_id.slice(0, 8)}`;

  // ── UI ────────────────────────────────────────────────────────────────────
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="subtitle1">
            Build {teamSize}-player teams from signed-up players.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {unassigned.length} unassigned · {teams.length} team{teams.length !== 1 ? 's' : ''}
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleCreateTeam}
          disabled={saving}
        >
          Create Team
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* Unassigned players column */}
        <Grid item xs={12} md={4}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Unassigned ({unassigned.length})
              </Typography>
              {unassigned.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  All signed-up players are on a team.
                </Typography>
              ) : (
                <Stack spacing={0.5}>
                  {unassigned.map(p => (
                    <Box
                      key={p.id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1,
                        py: 0.5,
                        borderRadius: 1,
                        '&:hover': { backgroundColor: 'action.hover' },
                      }}
                    >
                      <Typography variant="body2">{playerName(p)}</Typography>
                      <Tooltip title="Add to team">
                        <span>
                          <IconButton
                            size="small"
                            disabled={saving || teams.length === 0}
                            onClick={e => setAssignMenu({ anchor: e.currentTarget, playerId: p.id })}
                          >
                            <PersonAddIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  ))}
                </Stack>
              )}
              {teams.length === 0 && unassigned.length > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  Create a team first to start assigning players.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Teams column */}
        <Grid item xs={12} md={8}>
          {sortedTeams.length === 0 ? (
            <Alert severity="info">
              No teams yet. Click <strong>Create Team</strong> to add one.
            </Alert>
          ) : (
            <Grid container spacing={2}>
              {sortedTeams.map(team => {
                const members = playersByTeam.get(team.id) ?? [];
                const isFull = members.length >= teamSize;
                const isOver = members.length > teamSize;
                return (
                  <Grid item xs={12} sm={6} key={team.id}>
                    <Card variant="outlined">
                      <CardContent>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                          {renamingTeamId === team.id ? (
                            <>
                              <TextField
                                size="small"
                                value={renameValue}
                                onChange={e => setRenameValue(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') handleRenameTeam(team.id);
                                  if (e.key === 'Escape') setRenamingTeamId(null);
                                }}
                                autoFocus
                                sx={{ flex: 1 }}
                              />
                              <IconButton size="small" onClick={() => handleRenameTeam(team.id)} disabled={saving}>
                                <CheckIcon fontSize="small" />
                              </IconButton>
                              <IconButton size="small" onClick={() => setRenamingTeamId(null)}>
                                <CloseIcon fontSize="small" />
                              </IconButton>
                            </>
                          ) : (
                            <>
                              <Typography variant="subtitle1" sx={{ flex: 1 }}>
                                {team.name}
                              </Typography>
                              <Chip
                                size="small"
                                label={`${members.length}/${teamSize}`}
                                color={isOver ? 'error' : isFull ? 'success' : 'default'}
                              />
                              <Tooltip title="Rename">
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    setRenameValue(team.name);
                                    setRenamingTeamId(team.id);
                                  }}
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </Box>

                        {members.length === 0 ? (
                          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                            No players assigned yet.
                          </Typography>
                        ) : (
                          <Stack spacing={0.5}>
                            {members.map(p => (
                              <Box
                                key={p.id}
                                sx={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  px: 1,
                                  py: 0.5,
                                  borderRadius: 1,
                                  '&:hover': { backgroundColor: 'action.hover' },
                                }}
                              >
                                <Typography variant="body2">{playerName(p)}</Typography>
                                <Tooltip title="Remove from team">
                                  <IconButton
                                    size="small"
                                    disabled={saving}
                                    onClick={() => setPlayerTeam(p.id, null)}
                                  >
                                    <PersonRemoveIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </Box>
                            ))}
                          </Stack>
                        )}
                      </CardContent>
                      <CardActions sx={{ justifyContent: 'flex-end' }}>
                        <Button
                          size="small"
                          color="error"
                          startIcon={<DeleteIcon />}
                          onClick={() => setDeleteTarget(team)}
                          disabled={saving}
                        >
                          Delete
                        </Button>
                      </CardActions>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Grid>
      </Grid>

      {/* Team picker menu for "add to team" */}
      <Menu
        anchorEl={assignMenu?.anchor ?? null}
        open={!!assignMenu}
        onClose={() => setAssignMenu(null)}
      >
        {sortedTeams.map(team => {
          const count = playersByTeam.get(team.id)?.length ?? 0;
          return (
            <MenuItem
              key={team.id}
              onClick={() => assignMenu && setPlayerTeam(assignMenu.playerId, team.id)}
            >
              {team.name} ({count}/{teamSize})
            </MenuItem>
          );
        })}
      </Menu>

      {/* Delete confirmation */}
      <Dialog open={!!deleteTarget} onClose={() => !saving && setDeleteTarget(null)}>
        <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {(playersByTeam.get(deleteTarget?.id ?? '')?.length ?? 0) > 0
              ? `This team has ${playersByTeam.get(deleteTarget?.id ?? '')?.length} player(s). They'll move back to the unassigned column.`
              : 'This team has no players assigned.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={saving}>
            Cancel
          </Button>
          <Button color="error" onClick={handleDeleteTeam} disabled={saving}>
            Delete Team
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default HorseRaceTeamsTab;
