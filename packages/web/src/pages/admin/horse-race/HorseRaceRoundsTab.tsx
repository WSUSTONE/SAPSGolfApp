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
  PictureAsPdf as PdfIcon,
} from '@mui/icons-material';
import jsPDF from 'jspdf';
import { Tournament, TournamentTeam, TournamentPlayer, TournamentRound } from '@saps-golf/core';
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
  players: TournamentPlayer[];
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

const HorseRaceRoundsTab: React.FC<Props> = ({ tournament, teams, players, rounds, roundTeams, onChange }) => {
  const supabase = useSupabase();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RoundFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HRTournamentRound | null>(null);

  // PDF export dialog state
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfRunBy, setPdfRunBy] = useState('');
  const [pdfRules, setPdfRules] = useState('');
  const [pdfReduceBy, setPdfReduceBy] = useState('Reduce by 50%');
  const [pdfReduceTo, setPdfReduceTo] = useState('');

  // ── PDF export ─────────────────────────────────────────────────────────────
  const playersByTeam = useMemo(() => {
    const map = new Map<string, TournamentPlayer[]>();
    for (const t of teams) map.set(t.id, []);
    for (const p of players) {
      if (p.team_id && map.has(p.team_id)) map.get(p.team_id)!.push(p);
    }
    return map;
  }, [players, teams]);

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 36;
    const contentW = pageW - margin * 2;

    // ── Column layout ──────────────────────────────────────────────────────
    // Portrait letter = 612pt wide. margin=36 each side → contentW = 540pt.
    // Columns: [name(wide)] [hole1] [hole2] [hole3] [Both Paid?]
    // "Reduce by 50%" and "Reduce to Final 4" are header labels above hole
    // columns 1 and 2 — not separate columns.
    const labelColW = 60;   // "Both Paid?" column
    const paidColX = (nw: number, hcw: number, mh: number) => margin + nw + hcw * mh;

    // Sort rounds with holes, used to determine max hole count for column sizing
    const roundsWithHoles = rounds
      .filter(r => (r.hole_numbers?.length ?? 0) > 0)
      .sort((a, b) => {
        const sa = a.session_number ?? 999;
        const sb = b.session_number ?? 999;
        return sa !== sb ? sa - sb : a.round_number - b.round_number;
      });

    const maxHoles = roundsWithHoles.reduce((m, r) => Math.max(m, r.hole_numbers?.length ?? 0), 0);
    const holeColW = maxHoles > 0
      ? Math.floor((contentW - labelColW) * 0.50 / maxHoles)
      : 70;
    const nameColW = contentW - holeColW * maxHoles - labelColW;

    // Column x positions
    const col = {
      name: margin,
      holes: (i: number) => margin + nameColW + i * holeColW,
      paid: paidColX(nameColW, holeColW, maxHoles),
    };

    const rowH = 16;   // height of each data row
    const pad = 4;     // text padding from top of row

    const drawBorder = (x: number, y: number, w: number, h: number) => {
      doc.setDrawColor(160, 160, 160);
      doc.setLineWidth(0.4);
      doc.rect(x, y, w, h);
    };

    const fillCell = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
      doc.setFillColor(r, g, b);
      doc.rect(x, y, w, h, 'F');
      drawBorder(x, y, w, h);
    };

    // ── Per-round sections ─────────────────────────────────────────────────
    // Each round/wave prints as its own self-contained table on a fresh page
    // so the sheets can be handed out to different holes for manual scoring
    // alongside the digital scoring. The only color is a per-wave title bar so
    // the brackets are easy to tell apart; everything else is white/neutral.
    const roundTitleColors: Array<[number, number, number]> = [
      [33, 97, 140],   // blue
      [140, 74, 20],   // amber
      [40, 110, 70],   // green
      [110, 45, 120],  // purple
    ];
    const headerFill: [number, number, number] = [255, 255, 255];  // white, like original group 1

    let y = margin;
    let roundIndex = 0;

    for (const round of roundsWithHoles) {
      const holes = round.hole_numbers ?? [];
      const teamsInRound = roundTeams
        .filter(rt => rt.round_id === round.id)
        .map(rt => teams.find(t => t.id === rt.team_id))
        .filter(Boolean) as TournamentTeam[];

      if (teamsInRound.length === 0) continue;

      const reduceByLabel = pdfReduceBy || 'Reduce by 50%';
      const reduceToLabel = pdfReduceTo || 'Reduce to Final 4';

      // Start each round on its own page → one printable sheet per bracket
      if (roundIndex > 0) {
        doc.addPage();
        y = margin;
      }
      const titleColor = roundTitleColors[roundIndex % roundTitleColors.length];
      roundIndex++;

      // ── Title bar: Wave / Round name (full-width, accent color) ──────────
      const waveLabel = round.session_number != null ? `Wave ${round.session_number}` : 'Unassigned Wave';
      const roundLabel = round.name || `Round ${round.round_number}`;
      const titleH = rowH + 4;
      fillCell(col.name, y, contentW, titleH, ...titleColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text(`${waveLabel} — ${roundLabel}`, col.name + pad, y + titleH - pad - 1);
      if (round.winners_count != null) {
        doc.setFontSize(8);
        doc.text(`Top ${round.winners_count} advance`, margin + contentW - pad, y + titleH - pad - 1, { align: 'right' });
      }
      y += titleH;

      // ── Full header rows (rendered on EVERY round) ───────────────────────
      // Row 1: "Run By …" in name col | "Reduce by 50%" above hole 0 |
      //        "Reduce to Final 4" above hole 1 | empty for rest | "Both"
      fillCell(col.name, y, nameColW, rowH, ...headerFill);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      if (pdfRunBy) doc.text(`Run By ${pdfRunBy}`, col.name + pad, y + rowH - pad);

      const rb1Lines = doc.splitTextToSize(reduceByLabel, holeColW - pad * 2);
      const rb2Lines = doc.splitTextToSize(reduceToLabel, holeColW - pad * 2);

      holes.forEach((_, i) => {
        fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(0, 0, 0);
        if (i === 0) doc.text(rb1Lines[0] ?? reduceByLabel, col.holes(i) + holeColW / 2, y + rowH - pad, { align: 'center' });
        else if (i === 1) doc.text(rb2Lines[0] ?? reduceToLabel, col.holes(i) + holeColW / 2, y + rowH - pad, { align: 'center' });
      });
      for (let i = holes.length; i < maxHoles; i++) fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
      fillCell(col.paid, y, labelColW, rowH, ...headerFill);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text('Both', col.paid + labelColW / 2, y + rowH - pad, { align: 'center' });
      y += rowH;

      // Row 2: rules text in name col | 2nd line of reduce labels above holes 0 & 1 | "Paid?"
      fillCell(col.name, y, nameColW, rowH, ...headerFill);
      if (pdfRules) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(40, 40, 40);
        const rulesClip = doc.splitTextToSize(pdfRules, nameColW - pad * 2)[0];
        doc.text(rulesClip, col.name + pad, y + rowH - pad);
      }
      holes.forEach((_, i) => {
        fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(0, 0, 0);
        if (i === 0 && rb1Lines[1]) doc.text(rb1Lines[1], col.holes(i) + holeColW / 2, y + rowH - pad, { align: 'center' });
        else if (i === 1 && rb2Lines[1]) doc.text(rb2Lines[1], col.holes(i) + holeColW / 2, y + rowH - pad, { align: 'center' });
      });
      for (let i = holes.length; i < maxHoles; i++) fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
      fillCell(col.paid, y, labelColW, rowH, ...headerFill);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(0, 0, 0);
      doc.text('Paid?', col.paid + labelColW / 2, y + rowH - pad, { align: 'center' });
      y += rowH;

      // Row 3: "Holes 16 / 17 / 18" | "16 Score" | "17 Score" | "18 Score" | empty
      fillCell(col.name, y, nameColW, rowH, ...headerFill);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.text(`Holes ${holes.join(' / ')}`, col.name + pad, y + rowH - pad);
      holes.forEach((h, i) => {
        fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text(`${h} Score`, col.holes(i) + holeColW / 2, y + rowH - pad, { align: 'center' });
      });
      for (let i = holes.length; i < maxHoles; i++) fillCell(col.holes(i), y, holeColW, rowH, ...headerFill);
      fillCell(col.paid, y, labelColW, rowH, ...headerFill);
      y += rowH;

      // ── Team rows ───────────────────────────────────────────────────────
      const sortedTeams = [...teamsInRound].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      );

      for (const team of sortedTeams) {
        if (y + rowH * 2 > pageH - margin) {
          doc.addPage();
          y = margin;
        }

        // Team name row — light grey band, spans full width
        const teamRowColor: [number, number, number] = [224, 224, 224];
        fillCell(col.name, y, nameColW, rowH, ...teamRowColor);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        doc.text(team.name, col.name + pad, y + rowH - pad);
        holes.forEach((_, i) => fillCell(col.holes(i), y, holeColW, rowH, ...teamRowColor));
        for (let i = holes.length; i < maxHoles; i++) fillCell(col.holes(i), y, holeColW, rowH, ...teamRowColor);
        fillCell(col.paid, y, labelColW, rowH, ...teamRowColor);
        y += rowH;

        // Player names row — all white, cells delineated by borders only
        const teamPlayers = playersByTeam.get(team.id) ?? [];
        const playerLine = teamPlayers
          .map(p => {
            const name = (p as any).player?.name ?? `Player ${p.player_id.slice(0, 6)}`;
            const idx = p.index_override != null
              ? p.index_override
              : ((p as any).player?.index ?? null);
            return idx != null ? `${name} (Hcp ${Number(idx).toFixed(1)})` : name;
          })
          .join(' · ');

        fillCell(col.name, y, nameColW, rowH, 255, 255, 255);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(30, 30, 30);
        const nameTrunc = doc.splitTextToSize(playerLine, nameColW - pad * 2)[0] ?? playerLine;
        doc.text(nameTrunc, col.name + pad, y + rowH - pad);

        holes.forEach((_, i) => {
          fillCell(col.holes(i), y, holeColW, rowH, 255, 255, 255);
        });
        for (let i = holes.length; i < maxHoles; i++) {
          fillCell(col.holes(i), y, holeColW, rowH, 255, 255, 255);
        }
        fillCell(col.paid, y, labelColW, rowH, 255, 255, 255);
        y += rowH;
      }
    }

    // ── Page numbers ──────────────────────────────────────────────────────
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 160);
      doc.text(`Page ${i} of ${pageCount}`, pageW / 2, pageH - 14, { align: 'center' });
    }

    const safeName = (tournament.name ?? 'horse_race').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    doc.save(`${safeName}_tee_sheet.pdf`);
    setPdfDialogOpen(false);
  };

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
          <Typography variant="subtitle1">Waves & Rounds</Typography>
          <Typography variant="body2" color="text.secondary">
            Organize rounds into waves. Teams that advance move to the next wave.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<PdfIcon />}
            onClick={() => setPdfDialogOpen(true)}
            disabled={rounds.length === 0 || teams.length === 0}
          >
            Export PDF
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreate}
            disabled={saving || teams.length === 0}
          >
            Add Round
          </Button>
        </Box>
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
          No rounds yet. Click <strong>Add Round</strong> to create your first round.
        </Alert>
      ) : (
        sessions.map(([key, sessionRounds]) => (
          <Box key={String(key)} sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="subtitle2">
                {key === 'unassigned' ? 'Unassigned' : `Wave ${key}`}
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
                  label="Wave"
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
                  sx={{ width: 120 }}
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

      {/* PDF Export dialog */}
      <Dialog open={pdfDialogOpen} onClose={() => setPdfDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Export Horse Race Tee Sheet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Run By (name)"
              size="small"
              fullWidth
              placeholder="e.g. Juston Morgan"
              value={pdfRunBy}
              onChange={e => setPdfRunBy(e.target.value)}
            />
            <TextField
              label="Format / Rules"
              size="small"
              fullWidth
              multiline
              rows={2}
              placeholder="e.g. Alternate Shot / Alternate Tee... chip off for ties..."
              value={pdfRules}
              onChange={e => setPdfRules(e.target.value)}
            />
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Reduce By column label"
                size="small"
                fullWidth
                placeholder="Reduce by 50%"
                value={pdfReduceBy}
                onChange={e => setPdfReduceBy(e.target.value)}
              />
              <TextField
                label="Reduce To column label"
                size="small"
                fullWidth
                placeholder="Final 4"
                value={pdfReduceTo}
                onChange={e => setPdfReduceTo(e.target.value)}
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPdfDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" startIcon={<PdfIcon />} onClick={handleExportPdf}>
            Download PDF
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
