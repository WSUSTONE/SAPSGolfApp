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
  Checkbox,
  FormControlLabel,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
  AccessTime as AccessTimeIcon,
  ArrowForward as ArrowForwardIcon,
  ArrowBack as ArrowBackIcon,
  AddAPhoto as AddAPhotoIcon,
} from '@mui/icons-material';
import { Tournament, TournamentPlayer, TournamentTeam } from '@saps-golf/core';
import { useSupabase } from '../../../contexts/SupabaseContext';
import { nextTeamName, buildZipperTeams, balanceWavesForPairing } from './horseRaceUtils';

interface Props {
  tournament: Tournament & { team_size?: number | null };
  players: TournamentPlayer[];
  teams: TournamentTeam[];
  onChange: () => void;
}

interface TeeTimePreviewRow {
  tournament_player_id: string;
  player_id: string;
  player_name: string;
  player_handicap: number | null;
  tee_time: string | null;
  suggested_round_id: string | null;
  suggested_round_number: number | null;
  suggested_session_number: number | null;
  reason: string;
}

const HorseRaceTeamsTab: React.FC<Props> = ({ tournament, players, teams, onChange }) => {
  const supabase = useSupabase();
  const teamSize = tournament.team_size || 2;

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [renamingTeamId, setRenamingTeamId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [uploadingPhotoTeamId, setUploadingPhotoTeamId] = useState<string | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);
  const photoTargetTeamId = React.useRef<string | null>(null);

  const [assignMenu, setAssignMenu] = useState<{
    anchor: HTMLElement;
    playerId: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TournamentTeam | null>(null);

  // Tee-time builder dialog state
  const [buildDialogOpen, setBuildDialogOpen] = useState(false);
  const [buildDate, setBuildDate] = useState(tournament.start_date);
  const [buildThreshold, setBuildThreshold] = useState('16:00');
  const [previewRows, setPreviewRows] = useState<TeeTimePreviewRow[]>([]);
  const [buildLoading, setBuildLoading] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [overwriteAcknowledged, setOverwriteAcknowledged] = useState(false);
  const [autoBalancedPlayer, setAutoBalancedPlayer] = useState<string | null>(null);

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

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const teamId = photoTargetTeamId.current;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!teamId || !file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    setUploadingPhotoTeamId(teamId);
    try {
      const path = `${teamId}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from('team-photos')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from('team-photos').getPublicUrl(path);
      const photoUrl = `${pub.publicUrl}?v=${Date.now()}`;

      const { error: rpcErr } = await (supabase as any).rpc('hr_set_team_photo', {
        p_team_id: teamId,
        p_photo_url: photoUrl,
      });
      if (rpcErr) throw rpcErr;

      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to upload photo');
    } finally {
      setUploadingPhotoTeamId(null);
      photoTargetTeamId.current = null;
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

  const fetchTeeTimePreview = async () => {
    setBuildLoading(true);
    setBuildError(null);
    setAutoBalancedPlayer(null);
    try {
      const { data, error: err } = await (supabase as any).rpc('hr_get_tee_time_split_preview', {
        p_tournament_id: tournament.id,
        p_date: buildDate,
        p_threshold_time: buildThreshold + ':00',
      });
      if (err) throw err;
      const rows = (data ?? []) as TeeTimePreviewRow[];

      // Auto-balance: if the early wave has an odd count, move the player with
      // the latest early tee time to the late wave so both waves are even.
      const earlyRaw = rows.filter(r => r.suggested_session_number === 1);
      const lateRaw  = rows.filter(r => r.suggested_session_number === 2);
      const { moved } = balanceWavesForPairing(earlyRaw, lateRaw);

      if (moved) {
        const lateRef = lateRaw[0];
        setAutoBalancedPlayer(moved.player_name);
        setPreviewRows(rows.map(r => {
          if (r.player_id !== moved.player_id) return r;
          return {
            ...r,
            suggested_session_number: 2,
            suggested_round_id: lateRef?.suggested_round_id ?? null,
            suggested_round_number: lateRef?.suggested_round_number ?? null,
          };
        }));
      } else {
        setPreviewRows(rows);
      }
    } catch (e: unknown) {
      setBuildError(rpcErrorMessage(e, 'Failed to load tee-time preview'));
    } finally {
      setBuildLoading(false);
    }
  };

  const handleBuildTeams = async () => {
    setBuildLoading(true);
    setBuildError(null);
    try {
      const assignments = previewRows.map(row => ({
        player_id: row.player_id,
        session_number: row.suggested_session_number,
      }));

      const { data, error: err } = await (supabase as any).rpc('hr_build_teams_by_tee_time', {
        p_tournament_id: tournament.id,
        p_date: buildDate,
        p_threshold_time: buildThreshold + ':00',
        p_overwrite: true,
        p_assignments: assignments,
      });
      if (err) throw err;
      if (data && !data.success) {
        throw new Error(data.message || 'Failed to build teams');
      }
      setBuildDialogOpen(false);
      setPreviewRows([]);
      onChange();
    } catch (e: unknown) {
      setBuildError(rpcErrorMessage(e, 'Failed to build teams'));
    } finally {
      setBuildLoading(false);
    }
  };

  const movePlayerWave = (playerId: string) => {
    setPreviewRows(prev =>
      prev.map(row => {
        if (row.player_id !== playerId) return row;
        const isEarly = row.suggested_session_number === 1;
        return {
          ...row,
          suggested_session_number: isEarly ? 2 : 1,
          suggested_round_id: isEarly
            ? (prev.find(r => r.suggested_session_number === 2)?.suggested_round_id ?? null)
            : (prev.find(r => r.suggested_session_number === 1)?.suggested_round_id ?? null),
          suggested_round_number: isEarly
            ? (prev.find(r => r.suggested_session_number === 2)?.suggested_round_number ?? null)
            : (prev.find(r => r.suggested_session_number === 1)?.suggested_round_number ?? null),
        };
      })
    );
  };

  const earlyRows = useMemo(
    () => previewRows.filter(r => r.suggested_session_number === 1),
    [previewRows]
  );
  const lateRows = useMemo(
    () => previewRows.filter(r => r.suggested_session_number === 2),
    [previewRows]
  );

  const proposedTeams = useMemo(() => {
    const build = (rows: TeeTimePreviewRow[]) =>
      buildZipperTeams(
        rows.map(r => ({
          player_id: r.player_id,
          player_name: r.player_name,
          player_handicap: r.player_handicap,
        }))
      );
    return {
      early: build(earlyRows),
      late: build(lateRows),
    };
  }, [earlyRows, lateRows]);

  // ── Render helpers ────────────────────────────────────────────────────────
  const playerName = (p: TournamentPlayer): string =>
    (p as any).player?.name ?? `Player ${p.player_id.slice(0, 8)}`;

  const rpcErrorMessage = (e: unknown, fallback: string): string => {
    console.error('Horse race RPC error:', e);
    if (e instanceof Error) return e.message;
    if (typeof e === 'object' && e !== null) {
      const msg = (e as any).message ?? (e as any).error_description ?? (e as any).details;
      if (typeof msg === 'string' && msg.trim()) return msg;
      const code = (e as any).code;
      const hint = (e as any).hint;
      if (code || hint) {
        return [code, hint].filter(Boolean).join(' — ') || fallback;
      }
    }
    return fallback;
  };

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
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={<AccessTimeIcon />}
            onClick={() => {
              setBuildDialogOpen(true);
              setOverwriteAcknowledged(false);
            }}
            disabled={saving || buildLoading}
          >
            Build Teams by Tee Time
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreateTeam}
            disabled={saving}
          >
            Create Team
          </Button>
        </Box>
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

        {/* Hidden file input shared across all team photo uploads */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handlePhotoFileSelected}
        />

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
                              {/* Team photo thumbnail */}
                              {team.photo_url && (
                                <Box
                                  component="img"
                                  src={team.photo_url}
                                  alt={team.name}
                                  sx={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: 1,
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                    border: '1px solid',
                                    borderColor: 'divider',
                                  }}
                                />
                              )}
                              <Typography variant="subtitle1" sx={{ flex: 1 }}>
                                {team.name}
                              </Typography>
                              <Chip
                                size="small"
                                label={`${members.length}/${teamSize}`}
                                color={isOver ? 'error' : isFull ? 'success' : 'default'}
                              />
                              <Tooltip title={team.photo_url ? 'Change photo' : 'Add team photo'}>
                                <IconButton
                                  size="small"
                                  disabled={uploadingPhotoTeamId === team.id}
                                  onClick={() => {
                                    photoTargetTeamId.current = team.id;
                                    photoInputRef.current?.click();
                                  }}
                                >
                                  <AddAPhotoIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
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

      {/* Tee-time builder dialog */}
      <Dialog
        open={buildDialogOpen}
        onClose={() => !buildLoading && setBuildDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Build Teams by Tee Time</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Players with a regular match tee time <strong>before</strong> the threshold go to the early wave (Round 1). Players at or after the threshold go to the late wave (Round 2). You can move players between waves before building teams.
          </DialogContentText>

          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <TextField
              label="Match date"
              type="date"
              value={buildDate}
              onChange={e => setBuildDate(e.target.value)}
              disabled={buildLoading}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              label="Threshold time"
              type="time"
              value={buildThreshold}
              onChange={e => setBuildThreshold(e.target.value)}
              disabled={buildLoading}
              InputLabelProps={{ shrink: true }}
              helperText="Early wave plays before this time"
            />
            <Button
              variant="outlined"
              onClick={fetchTeeTimePreview}
              disabled={buildLoading || !buildDate}
              sx={{ alignSelf: 'flex-start' }}
            >
              Preview Split
            </Button>
          </Box>

          {buildError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setBuildError(null)}>
              {buildError}
            </Alert>
          )}

          {autoBalancedPlayer && (
            <Alert severity="info" sx={{ mb: 2 }}>
              <strong>{autoBalancedPlayer}</strong> was moved to the late wave automatically — they had the latest early tee time, so they have the shortest wait before late-wave results come in. Move them back with the arrow if you prefer.
            </Alert>
          )}

          {previewRows.length > 0 && (
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Early wave — Round 1 ({earlyRows.length})
                </Typography>
                <Stack spacing={0.5}>
                  {earlyRows.map(row => (
                    <Box
                      key={row.player_id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1,
                        py: 0.5,
                        borderRadius: 1,
                        backgroundColor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Box>
                        <Typography variant="body2">{row.player_name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {row.tee_time ? `Tee time ${row.tee_time.slice(0, 5)}` : 'No tee time found'}
                          {row.player_handicap != null ? ` · Hcp ${row.player_handicap}` : ''}
                        </Typography>
                      </Box>
                      <Tooltip title="Move to late wave">
                        <IconButton size="small" onClick={() => movePlayerWave(row.player_id)}>
                          <ArrowForwardIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  ))}
                </Stack>
              </Grid>

              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Late wave — Round 2 ({lateRows.length})
                </Typography>
                <Stack spacing={0.5}>
                  {lateRows.map(row => (
                    <Box
                      key={row.player_id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1,
                        py: 0.5,
                        borderRadius: 1,
                        backgroundColor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Box>
                        <Typography variant="body2">{row.player_name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {row.tee_time ? `Tee time ${row.tee_time.slice(0, 5)}` : 'No tee time found'}
                          {row.player_handicap != null ? ` · Hcp ${row.player_handicap}` : ''}
                        </Typography>
                      </Box>
                      <Tooltip title="Move to early wave">
                        <IconButton size="small" onClick={() => movePlayerWave(row.player_id)}>
                          <ArrowBackIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  ))}
                </Stack>
              </Grid>
            </Grid>
          )}

          {previewRows.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Proposed auto-generated teams
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Early wave ({proposedTeams.early.length} team{proposedTeams.early.length !== 1 ? 's' : ''})
                  </Typography>
                  <Stack spacing={1}>
                    {proposedTeams.early.map((team, idx) => (
                      <Box
                        key={idx}
                        sx={{
                          px: 1,
                          py: 0.5,
                          borderRadius: 1,
                          backgroundColor: 'background.paper',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Typography variant="body2">
                          Team {idx + 1}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {team.players.map(p => `${p.player_name}${p.player_handicap != null ? ` (Hcp ${p.player_handicap})` : ''}`).join(' · ')}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Late wave ({proposedTeams.late.length} team{proposedTeams.late.length !== 1 ? 's' : ''})
                  </Typography>
                  <Stack spacing={1}>
                    {proposedTeams.late.map((team, idx) => (
                      <Box
                        key={idx}
                        sx={{
                          px: 1,
                          py: 0.5,
                          borderRadius: 1,
                          backgroundColor: 'background.paper',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Typography variant="body2">
                          Team {proposedTeams.early.length + idx + 1}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {team.players.map(p => `${p.player_name}${p.player_handicap != null ? ` (Hcp ${p.player_handicap})` : ''}`).join(' · ')}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Grid>
              </Grid>
            </Box>
          )}

          {teams.length > 0 && previewRows.length > 0 && (
            <Alert severity="warning" sx={{ mt: 3 }}>
              <FormControlLabel
                control={(
                  <Checkbox
                    checked={overwriteAcknowledged}
                    onChange={e => setOverwriteAcknowledged(e.target.checked)}
                    disabled={buildLoading}
                  />
                )}
                label={`Building will delete ${teams.length} existing team${teams.length !== 1 ? 's' : ''} and replace them with the teams above. Any manual edits will be lost.`}
              />
            </Alert>
          )}

          {previewRows.length === 0 && !buildLoading && !buildError && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Choose a date and threshold, then click <strong>Preview Split</strong> to see the proposed groups.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBuildDialogOpen(false)} disabled={buildLoading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleBuildTeams}
            disabled={
              buildLoading ||
              previewRows.length === 0 ||
              (teams.length > 0 && !overwriteAcknowledged)
            }
          >
            {buildLoading ? 'Building...' : 'Build Teams'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default HorseRaceTeamsTab;
