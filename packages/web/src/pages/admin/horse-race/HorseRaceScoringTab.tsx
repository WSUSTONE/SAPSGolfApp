import React, { useState, useMemo, useEffect } from 'react';
import {
  Box,
  Typography,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Tooltip,
  Chip,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import { Save as SaveIcon, EmojiEvents as AdvanceIcon } from '@mui/icons-material';
import { Tournament, TournamentTeam, TournamentPlayer, TournamentRound } from '@saps-golf/core';
import { useSupabase } from '../../../contexts/SupabaseContext';
import { sumCellValues, ordinal } from './horseRaceUtils';

interface RoundTeam {
  id: string;
  round_id: string;
  team_id: string;
  advanced: boolean | null;
  eliminated_at_round: number | null;
  advancement_notes: string | null;
  // Per-hole elimination + finishing-position fields (20260618 migration).
  // Optional in case the migration hasn't been applied yet — the UI degrades
  // gracefully to the legacy advanced/eliminated_at_round model.
  eliminated_at_hole?: number | null;
  finishing_position?: number | null;
}

interface HRScore {
  id: string;
  tournament_id: string;
  round_id: string;
  team_id: string;
  hole_scores: Record<string, number>;
  gross_total: number | null;
  notes: string | null;
}

type HRTournamentRound = TournamentRound & {
  session_number?: number | null;
  hole_numbers?: number[] | null;
  name?: string | null;
  winners_count?: number | null;
};

interface Props {
  tournament: Tournament & { id: string };
  teams: TournamentTeam[];
  players: TournamentPlayer[];
  rounds: HRTournamentRound[];
  roundTeams: RoundTeam[];
  scores: HRScore[];
  onChange: () => void;
}

interface CellState {
  // local edits, keyed by `${teamId}.${holeNumber}` → string (raw input value)
  [key: string]: string;
}

const HorseRaceScoringTab: React.FC<Props> = ({ tournament, teams, rounds, roundTeams, scores, onChange }) => {
  const supabase = useSupabase();

  const [selectedRoundId, setSelectedRoundId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cellEdits, setCellEdits] = useState<CellState>({});
  const [notesEdits, setNotesEdits] = useState<Record<string, string>>({}); // teamId → notes draft
  const [advanceDialogOpen, setAdvanceDialogOpen] = useState(false);
  const [advanceName, setAdvanceName] = useState('');

  // Default to first round with teams + holes
  useEffect(() => {
    if (selectedRoundId || rounds.length === 0) return;
    const firstReady = rounds.find(
      r =>
        (r.hole_numbers?.length ?? 0) > 0 &&
        roundTeams.some(rt => rt.round_id === r.id)
    );
    if (firstReady) setSelectedRoundId(firstReady.id);
  }, [rounds, roundTeams, selectedRoundId]);

  // ── Derived for the selected round ────────────────────────────────────────
  const round = useMemo(
    () => rounds.find(r => r.id === selectedRoundId) ?? null,
    [rounds, selectedRoundId]
  );

  const holes = useMemo(() => round?.hole_numbers ?? [], [round]);

  const roundTeamsInRound = useMemo(
    () => roundTeams.filter(rt => rt.round_id === selectedRoundId),
    [roundTeams, selectedRoundId]
  );

  const teamsById = useMemo(() => {
    const map = new Map<string, TournamentTeam>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const scoresByTeam = useMemo(() => {
    const map = new Map<string, HRScore>();
    for (const s of scores) {
      if (s.round_id === selectedRoundId) map.set(s.team_id, s);
    }
    return map;
  }, [scores, selectedRoundId]);

  // ── Cell value resolution: local edit > saved score > '' ───────────────────
  const cellKey = (teamId: string, hole: number) => `${teamId}.${hole}`;

  const cellValue = (teamId: string, hole: number): string => {
    const key = cellKey(teamId, hole);
    if (key in cellEdits) return cellEdits[key];
    const saved = scoresByTeam.get(teamId)?.hole_scores?.[String(hole)];
    return saved != null ? String(saved) : '';
  };

  const setCellValue = (teamId: string, hole: number, value: string) => {
    setCellEdits(prev => ({ ...prev, [cellKey(teamId, hole)]: value }));
  };

  const grossTotal = (teamId: string): number =>
    sumCellValues(holes.map(h => cellValue(teamId, h)));

  // ── Save handlers ─────────────────────────────────────────────────────────
  const saveTeamScores = async (teamId: string) => {
    if (!round) return;
    const holeMap: Record<string, number> = {};
    for (const h of holes) {
      const raw = cellValue(teamId, h).trim();
      if (raw === '') continue;
      const n = parseInt(raw, 10);
      if (!Number.isNaN(n)) holeMap[String(h)] = n;
    }
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_upsert_team_score', {
        p_round_id: round.id,
        p_team_id: teamId,
        p_hole_scores: holeMap,
        p_notes: null,
      });
      if (err) throw err;
      // Clear local cell edits for this team
      setCellEdits(prev => {
        const next = { ...prev };
        for (const h of holes) delete next[cellKey(teamId, h)];
        return next;
      });
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save score');
    } finally {
      setSaving(false);
    }
  };

  const setAdvancement = async (
    teamId: string,
    advanced: boolean | null,
    notes: string | null
  ) => {
    if (!round) return;
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_set_team_advancement', {
        p_round_id: round.id,
        p_team_id: teamId,
        p_advanced: advanced,
        p_notes: notes,
      });
      if (err) throw err;
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update advancement');
    } finally {
      setSaving(false);
    }
  };

  // Outcome value encoding for the per-row Select:
  //   ''            → pending (clear both fields, reset advanced to NULL)
  //   'out:{hole}'  → eliminated_at_hole = hole
  //   'pos:{rank}'  → finishing_position = rank
  // The two RPCs handle resetting the *other* field so admins don't have to
  // toggle through "pending" between an elimination and a position pick.
  const handleOutcomeChange = async (rt: RoundTeam, value: string) => {
    if (!round) return;
    const teamId = rt.team_id;
    const notes = notesEdits[teamId] ?? rt.advancement_notes ?? '';
    setSaving(true);
    setError(null);
    try {
      if (value === '') {
        // Clear both — call hole-elimination RPC with NULL hole; it nulls
        // advanced/eliminated_at_round too. finishing_position is preserved
        // by the RPC when p_hole_number is NULL, so we have to clear it
        // explicitly with the position RPC.
        const { error: e1 } = await (supabase as any).rpc('hr_set_team_hole_elimination', {
          p_round_id: round.id,
          p_team_id: teamId,
          p_hole_number: null,
          p_notes: notes || null,
        });
        if (e1) throw e1;
        if (rt.finishing_position != null) {
          const { error: e2 } = await (supabase as any).rpc('hr_set_team_finishing_position', {
            p_round_id: round.id,
            p_team_id: teamId,
            p_position: null,
            p_notes: notes || null,
          });
          if (e2) throw e2;
        }
      } else if (value.startsWith('out:')) {
        const hole = parseInt(value.slice(4), 10);
        const { error: err } = await (supabase as any).rpc('hr_set_team_hole_elimination', {
          p_round_id: round.id,
          p_team_id: teamId,
          p_hole_number: hole,
          p_notes: notes || null,
        });
        if (err) throw err;
      } else if (value.startsWith('pos:')) {
        const pos = parseInt(value.slice(4), 10);
        const { error: err } = await (supabase as any).rpc('hr_set_team_finishing_position', {
          p_round_id: round.id,
          p_team_id: teamId,
          p_position: pos,
          p_notes: notes || null,
        });
        if (err) throw err;
      }
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update outcome');
    } finally {
      setSaving(false);
    }
  };

  // Notes blur still flows through the legacy advancement RPC so we don't
  // disturb the team's current outcome — only the notes field changes.
  const handleNotesBlur = (rt: RoundTeam) => {
    const teamId = rt.team_id;
    const draft = notesEdits[teamId];
    if (draft === undefined) return; // not edited
    if (draft === (rt.advancement_notes ?? '')) return;
    setAdvancement(teamId, rt.advanced, draft || null);
  };

  const handleAdvanceSession = async () => {
    if (!round?.session_number) return;
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any).rpc('hr_advance_session_winners', {
        p_tournament_id: tournament.id,
        p_session_number: round.session_number,
        p_hole_numbers: round.hole_numbers ?? null,
        p_date: null,
        p_name: advanceName.trim() || null,
        p_winners_count: null,
      });
      if (err) throw err;
      setAdvanceDialogOpen(false);
      setAdvanceName('');
      onChange();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to advance winners');
    } finally {
      setSaving(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const eligibleRounds = useMemo(
    () =>
      rounds.filter(
        r =>
          (r.hole_numbers?.length ?? 0) > 0 &&
          roundTeams.some(rt => rt.round_id === r.id)
      ),
    [rounds, roundTeams]
  );

  // Can advance session when all teams in the round have been marked advance or eliminate
  const allResolved = roundTeamsInRound.length > 0 &&
    roundTeamsInRound.every(rt => rt.advanced !== null);
  const winnersInRound = roundTeamsInRound.filter(rt => rt.advanced === true);
  const canAdvanceSession = allResolved && winnersInRound.length > 0 && round?.session_number != null;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 280 }}>
          <InputLabel>Round</InputLabel>
          <Select
            value={selectedRoundId}
            label="Round"
            onChange={e => setSelectedRoundId(e.target.value)}
          >
            {eligibleRounds.length === 0 ? (
              <MenuItem value="" disabled>
                No rounds with holes + teams assigned
              </MenuItem>
            ) : (
              eligibleRounds.map(r => (
                <MenuItem key={r.id} value={r.id}>
                  {r.session_number != null ? `S${r.session_number} · ` : ''}
                  {r.name || `Round ${r.round_number}`}
                  {' '}({(r.hole_numbers ?? []).join(', ')})
                </MenuItem>
              ))
            )}
          </Select>
        </FormControl>
        {round && (
          <Typography variant="body2" color="text.secondary">
            {roundTeamsInRound.length} team{roundTeamsInRound.length !== 1 ? 's' : ''} · {holes.length} hole{holes.length !== 1 ? 's' : ''}
          </Typography>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {canAdvanceSession && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              variant="contained"
              color="success"
              startIcon={<AdvanceIcon />}
              onClick={() => setAdvanceDialogOpen(true)}
              disabled={saving}
            >
              Advance {winnersInRound.length} winner{winnersInRound.length !== 1 ? 's' : ''} →
            </Button>
          }
        >
          All teams resolved. Ready to advance winners to Session {(round?.session_number ?? 0) + 1}.
        </Alert>
      )}

      {!round || holes.length === 0 || roundTeamsInRound.length === 0 ? (
        <Alert severity="info">
          Select a round above to start entering scores. Rounds need at least one hole and one
          team assigned.
        </Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 160, fontWeight: 700 }}>Team</TableCell>
                {holes.map(h => (
                  <TableCell key={h} align="center" sx={{ width: 70, fontWeight: 700 }}>
                    Hole {h}
                  </TableCell>
                ))}
                <TableCell align="center" sx={{ width: 70, fontWeight: 700 }}>Total</TableCell>
                <TableCell align="center" sx={{ width: 200, fontWeight: 700 }}>Outcome</TableCell>
                <TableCell sx={{ minWidth: 200, fontWeight: 700 }}>Notes</TableCell>
                <TableCell sx={{ width: 60 }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {roundTeamsInRound.map(rt => {
                const team = teamsById.get(rt.team_id);
                const teamName = team?.name ?? `Team ${rt.team_id.slice(0, 6)}`;
                const savedNotes = rt.advancement_notes ?? '';
                const notesValue = notesEdits[rt.team_id] ?? savedNotes;
                const dirty = holes.some(h => cellKey(rt.team_id, h) in cellEdits);

                // Compute current outcome encoding for the Select. Per-hole
                // elimination and finishing position take priority over the
                // legacy advanced bool.
                const outcomeValue =
                  rt.eliminated_at_hole != null ? `out:${rt.eliminated_at_hole}`
                  : rt.finishing_position != null ? `pos:${rt.finishing_position}`
                  : '';

                // Status chip text + color
                const status = (() => {
                  if (rt.finishing_position != null) {
                    return { label: ordinal(rt.finishing_position), color: 'success' as const };
                  }
                  if (rt.eliminated_at_hole != null) {
                    return { label: `Out at H${rt.eliminated_at_hole}`, color: 'default' as const };
                  }
                  if (rt.advanced === true) return { label: 'Advanced', color: 'success' as const };
                  if (rt.advanced === false) return { label: 'Eliminated', color: 'default' as const };
                  return null;
                })();

                return (
                  <TableRow key={rt.id} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Typography variant="body2" fontWeight={600}>
                          {teamName}
                        </Typography>
                        {status && <Chip size="small" label={status.label} color={status.color} />}
                      </Box>
                    </TableCell>
                    {holes.map(h => {
                      // Lock out holes past the team's elimination hole.
                      const lockedOut =
                        rt.eliminated_at_hole != null && h > rt.eliminated_at_hole;
                      return (
                        <TableCell key={h} align="center" sx={{ p: 0.5 }}>
                          {lockedOut ? (
                            <Typography variant="body2" color="text.disabled">—</Typography>
                          ) : (
                            <TextField
                              size="small"
                              type="number"
                              value={cellValue(rt.team_id, h)}
                              onChange={e => setCellValue(rt.team_id, h, e.target.value)}
                              inputProps={{ min: 0, max: 20, style: { textAlign: 'center', padding: '6px 0', width: 50 } }}
                              sx={{
                                '& .MuiInputBase-root': {
                                  backgroundColor: cellKey(rt.team_id, h) in cellEdits
                                    ? 'warning.light'
                                    : 'transparent',
                                },
                              }}
                            />
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell align="center">
                      <Typography variant="body2" fontWeight={700}>
                        {grossTotal(rt.team_id) || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Select
                        size="small"
                        value={outcomeValue}
                        displayEmpty
                        disabled={saving}
                        onChange={e => handleOutcomeChange(rt, e.target.value as string)}
                        sx={{ minWidth: 160 }}
                      >
                        <MenuItem value=""><em>Pending</em></MenuItem>
                        {holes.map(h => (
                          <MenuItem key={`out-${h}`} value={`out:${h}`}>
                            Out at H{h}
                          </MenuItem>
                        ))}
                        {Array.from({ length: roundTeamsInRound.length }, (_, i) => i + 1).map(p => (
                          <MenuItem key={`pos-${p}`} value={`pos:${p}`}>
                            {ordinal(p)} place
                          </MenuItem>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="e.g. won chip-off"
                        value={notesValue}
                        onChange={e => setNotesEdits(prev => ({ ...prev, [rt.team_id]: e.target.value }))}
                        onBlur={() => handleNotesBlur(rt)}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title={dirty ? 'Save row' : 'No pending changes'}>
                        <span>
                          <IconButton
                            size="small"
                            onClick={() => saveTeamScores(rt.team_id)}
                            disabled={saving || !dirty}
                            color={dirty ? 'primary' : 'default'}
                          >
                            <SaveIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Advance session dialog */}
      <Dialog open={advanceDialogOpen} onClose={() => !saving && setAdvanceDialogOpen(false)}>
        <DialogTitle>Advance winners to next session</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            This will create a new round in <strong>Session {(round?.session_number ?? 0) + 1}</strong> and
            assign the {winnersInRound.length} advancing team{winnersInRound.length !== 1 ? 's' : ''} to it.
            You can rename and adjust the new round after it is created.
          </DialogContentText>
          <TextField
            label="New round name (optional)"
            size="small"
            fullWidth
            placeholder={`Session ${(round?.session_number ?? 0) + 1} Round`}
            value={advanceName}
            onChange={e => setAdvanceName(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdvanceDialogOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" color="success" onClick={handleAdvanceSession} disabled={saving}>
            {saving ? 'Creating...' : 'Create next round'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default HorseRaceScoringTab;
