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
  Stack,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  ToggleButton,
  ToggleButtonGroup,
  Chip,
  Divider,
  Tooltip,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { Tournament, TournamentTeam, TournamentRound } from '@saps-golf/core';
import { useSupabase } from '../../../contexts/SupabaseContext';
import { groupRoundsBySession, nextSessionNumber } from './horseRaceUtils';

interface RoundTeam {
  id: string;
  round_id: string;
  team_id: string;
  tee_time: string | null;
  advanced: boolean | null;
  eliminated_at_round: number | null;
  advancement_notes: string | null;
}

// Extend the core TournamentRound with columns added by the horse race migrations
// until packages/core/src/types/supabase.ts is regenerated.
type HRTournamentRound = TournamentRound & {
  session_number?: number | null;
  hole_numbers?: number[] | null;
  name?: string | null;
  winners_count?: number | null;
};

interface Props {
  tournament: Tournament & { start_date?: string | null; course_id?: string | null };
  teams: TournamentTeam[];
  rounds: HRTournamentRound[];
  roundTeams: RoundTeam[];
  onChange: () => void;
}

interface RoundFormState {
  id: string | null;            // null = creating
  session_number: number | '';
  date: string;                  // yyyy-mm-dd
  hole_numbers: number[];
  name: string;
  team_ids: string[];
  winners_count: number | '';
}

const ALL_HOLES = Array.from({ length: 18 }, (_, i) => i + 1);

const HorseRaceRoundsTab: React.FC<Props> = ({ tournament, teams, rounds, roundTeams, onChange }) => {
  const supabase = useSupabase();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RoundFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HRTournamentRound | null>(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const teamsById = useMemo(() => {
    const map = new Map<string, TournamentTeam>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const roundTeamsByRound = useMemo(() => {
    const map = new Map<string, RoundTeam[]>();
    for (const rt of roundTeams) {
      const list = map.get(rt.round_id) ?? [];
      list.push(rt);
      map.set(rt.round_id, list);
    }
    return map;
  }, [roundTeams]);

  // Group rounds by session_number (NULL → "Unassigned")
  const sessions = useMemo(() => groupRoundsBySession(rounds), [rounds]);

  const nextSession = useMemo(() => nextSessionNumber(rounds), [rounds]);

  // ── Form helpers ──────────────────────────────────────────────────────────
  const openCreate = () => {
    setEditing({
      id: null,
      session_number: nextSession,
      date: tournament.start_date || new Date().toISOString().slice(0, 10),
      hole_numbers: [],
      name: '',
      team_ids: [],
      winners_count: '',
    });
  };

  const openEdit = (round: HRTournamentRound) => {
    const currentTeams = roundTeamsByRound.get(round.id) ?? [];
    setEditing({
      id: round.id,
      session_number: round.session_number ?? '',
      date: (round.date as unknown as string) || tournament.start_date || new Date().toISOString().slice(0, 10),
      hole_numbers: round.hole_numbers ?? [],
      name: round.name ?? '',
      team_ids: currentTeams.map(rt => rt.team_id),
      winners_count: round.winners_count ?? '',
    });
  };

  const toggleHole = (hole: number) => {
    if (!editing) return;
    const set = new Set(editing.hole_numbers);
    if (set.has(hole)) set.delete(hole);
    else set.add(hole);
    setEditing({ ...editing, hole_numbers: Array.from(set).sort((a, b) => a - b) });
  };

  const toggleTeam = (teamId: string) => {
    if (!editing) return;
    const set = new Set(editing.team_ids);
    if (set.has(teamId)) set.delete(teamId);
    else set.add(teamId);
    setEditing({ ...editing, team_ids: Array.from(set) });
  };

  // ── Mutations ─────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const sessionNumber = editing.session_number === '' ? null : Number(editing.session_number);
      const holeNumbers = editing.hole_numbers.length > 0 ? editing.hole_numbers : null;
      const trimmedName = editing.name.trim() || null;

      const winnersCount = editing.winners_count === '' ? null : Number(editing.winners_count);

      let roundId = editing.id;
      if (roundId == null) {
        const { data, error: err } = await (supabase as any).rpc('hr_create_round', {
          p_tournament_id: tournament.id,
          p_session_number: sessionNumber,
          p_date: editing.date,
          p_hole_numbers: holeNumbers,
          p_course_id: tournament.course_id ?? null,
          p_name: trimmedName,
          p_winners_count: winnersCount,
        });
        if (err) throw err;
        roundId = data?.id ?? null;
      } else {
        const { error: err } = await (supabase as any).rpc('hr_update_round', {
          p_round_id: roundId,
          p_session_number: sessionNumber,
          p_date: editing.date,
          p_hole_numbers: holeNumbers,
          p_course_id: tournament.course_id ?? null,
          p_name: trimmedName,
          p_clear_session: sessionNumber === null,
          p_clear_holes: holeNumbers === null,
          p_clear_course: false,
          p_clear_name: trimmedName === null,
          p_winners_count: winnersCount,
          p_clear_winners: winnersCount === null,
        });
        if (err) throw err;
      }

      if (roundId) {
        const { error: tErr } = await (supabase as any).rpc('hr_set_round_teams', {
          p_round_id: roundId,
          p_team_ids: editing.team_ids,
        });
        if (tErr) throw tErr;
      }

      setEditing(null);
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save round');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRound = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_delete_round', {
        p_round_id: deleteTarget.id,
      });
      if (err) throw err;
      setDeleteTarget(null);
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete round');
    } finally {
      setSaving(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="subtitle1">Sessions & Rounds</Typography>
          <Typography variant="body2" color="text.secondary">
            Group simultaneous rounds into sessions. Survivors flow to the next session.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={openCreate}
          disabled={saving || teams.length === 0}
        >
          Add Round
        </Button>
      </Box>

      {teams.length === 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Build teams on the Teams tab before adding rounds.
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {rounds.length === 0 ? (
        <Alert severity="info">
          No rounds yet. Click <strong>Add Round</strong> to define the first session.
        </Alert>
      ) : (
        sessions.map(([key, sessionRounds]) => (
          <Box key={String(key)} sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="subtitle2">
                {key === 'unassigned' ? 'Unassigned' : `Session ${key}`}
              </Typography>
              <Chip size="small" label={`${sessionRounds.length} round${sessionRounds.length !== 1 ? 's' : ''}`} />
            </Box>
            <Stack spacing={1}>
              {sessionRounds.map(round => {
                const rTeams = roundTeamsByRound.get(round.id) ?? [];
                return (
                  <Card key={round.id} variant="outlined">
                    <CardContent sx={{ pb: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle1">
                          {round.name || `Round ${round.round_number}`}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          #{round.round_number} · {round.date as unknown as string}
                          {round.winners_count != null && ` · Top ${round.winners_count} advance`}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                        <Typography variant="caption" color="text.secondary">Holes:</Typography>
                        {round.hole_numbers && round.hole_numbers.length > 0 ? (
                          round.hole_numbers.map((h: number) => (
                            <Chip key={h} size="small" label={h} variant="outlined" />
                          ))
                        ) : (
                          <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                            no holes selected
                          </Typography>
                        )}
                      </Box>
                      <Divider sx={{ my: 1 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="caption" color="text.secondary">
                          Teams ({rTeams.length}):
                        </Typography>
                        {rTeams.length === 0 ? (
                          <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                            no teams assigned
                          </Typography>
                        ) : (
                          rTeams.map(rt => {
                            const team = teamsById.get(rt.team_id);
                            const label = team?.name ?? `Team ${rt.team_id.slice(0, 6)}`;
                            const advanced = rt.advanced;
                            return (
                              <Chip
                                key={rt.id}
                                size="small"
                                label={label}
                                color={advanced === true ? 'success' : advanced === false ? 'default' : 'primary'}
                                variant={advanced === false ? 'outlined' : 'filled'}
                              />
                            );
                          })
                        )}
                      </Box>
                    </CardContent>
                    <CardActions sx={{ justifyContent: 'flex-end' }}>
                      <Tooltip title="Edit round">
                        <IconButton size="small" onClick={() => openEdit(round)} disabled={saving}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete round">
                        <IconButton size="small" color="error" onClick={() => setDeleteTarget(round)} disabled={saving}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </CardActions>
                  </Card>
                );
              })}
            </Stack>
          </Box>
        ))
      )}

      {/* Round editor dialog */}
      <Dialog open={!!editing} onClose={() => !saving && setEditing(null)} maxWidth="md" fullWidth>
        <DialogTitle>{editing?.id == null ? 'Add Round' : 'Edit Round'}</DialogTitle>
        <DialogContent>
          {editing && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                  label="Session number"
                  type="number"
                  size="small"
                  value={editing.session_number}
                  onChange={e =>
                    setEditing({
                      ...editing,
                      session_number: e.target.value === '' ? '' : Math.max(1, Number(e.target.value)),
                    })
                  }
                  inputProps={{ min: 1 }}
                  sx={{ width: 160 }}
                />
                <TextField
                  label="Date"
                  type="date"
                  size="small"
                  value={editing.date}
                  onChange={e => setEditing({ ...editing, date: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 200 }}
                />
                <TextField
                  label="Winners to advance"
                  type="number"
                  size="small"
                  value={editing.winners_count}
                  onChange={e =>
                    setEditing({
                      ...editing,
                      winners_count: e.target.value === '' ? '' : Math.max(1, Number(e.target.value)),
                    })
                  }
                  inputProps={{ min: 1 }}
                  placeholder="e.g. 1"
                  helperText="Top N teams advance"
                  sx={{ width: 160 }}
                />
                <TextField
                  label="Name (optional)"
                  size="small"
                  value={editing.name}
                  onChange={e => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Quarterfinals"
                  sx={{ flex: 1, minWidth: 200 }}
                />
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Holes ({editing.hole_numbers.length} selected)
                </Typography>
                <ToggleButtonGroup
                  value={editing.hole_numbers}
                  onChange={(_e, val) => setEditing({ ...editing, hole_numbers: (val as number[]).sort((a, b) => a - b) })}
                  size="small"
                  sx={{ flexWrap: 'wrap' }}
                >
                  {ALL_HOLES.map(h => (
                    <ToggleButton
                      key={h}
                      value={h}
                      selected={editing.hole_numbers.includes(h)}
                      onClick={() => toggleHole(h)}
                      sx={{ width: 40 }}
                    >
                      {h}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Teams ({editing.team_ids.length} selected of {teams.length})
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                  {teams.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No teams available — create teams first.
                    </Typography>
                  ) : (
                    teams.map(t => {
                      const selected = editing.team_ids.includes(t.id);
                      return (
                        <Chip
                          key={t.id}
                          label={t.name}
                          color={selected ? 'primary' : 'default'}
                          variant={selected ? 'filled' : 'outlined'}
                          onClick={() => toggleTeam(t.id)}
                          clickable
                        />
                      );
                    })
                  )}
                </Box>
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving || !editing || editing.hole_numbers.length === 0}
          >
            {editing?.id == null ? 'Create' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleteTarget} onClose={() => !saving && setDeleteTarget(null)}>
        <DialogTitle>Delete round?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Delete {deleteTarget?.name || `Round ${deleteTarget?.round_number}`}? Team assignments
            and any scores tied to this round will be removed.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={saving}>
            Cancel
          </Button>
          <Button color="error" onClick={handleDeleteRound} disabled={saving}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default HorseRaceRoundsTab;
