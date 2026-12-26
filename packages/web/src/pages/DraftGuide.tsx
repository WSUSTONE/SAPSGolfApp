import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Box,
  CircularProgress,
  Typography,
  Paper,
  TextField,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Button,
  Alert,
  Grid,
  Collapse,
  IconButton,
  Chip,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import jsPDF from 'jspdf';
import MainHero from '../components/common/MainHero';

interface PlayerRecap {
  id: string;
  player_id: string;
  player_name: string;
  team_name: string | null;
  position: number | null;
  matches_played: number;
  wins: number;
  losses: number;
  ties: number;
  total_points: number;
  points_per_match: number | null;
  starting_index: number | null;
  ending_index: number | null;
  /** Live players.index (the recap's ending_index is fixed at season end). */
  current_index: number | null;
  avg_gross: number | null;
  avg_net: number | null;
  forfeits: number;
  tournament_rounds_played: number;
  tournament_avg_gross: number | null;
  tournament_low_gross: number | null;
  tournament_avg_net: number | null;
  tournament_low_net: number | null;
  tournament_best_diff: number | null;
  tournament_index: number | null;
  last_tournament_scores: { date: string | null; name: string; gross: number; net: number | null; diff: number }[] | null;
  tournament_season_scores: { date: string | null; name: string; gross: number | null; diff: number | null; mult: number }[] | null;
  index_performance_ratio: number | null;
}

interface Season {
  id: string;
  name: string;
  year: number;
}

interface DraftTournament {
  id: string;
  name: string;
}

type Bucket = 'captain' | 'A' | 'B' | 'C';
const BUCKET_ORDER: Record<Bucket, number> = { captain: 0, A: 1, B: 2, C: 3 };
const BUCKET_LABEL: Record<Bucket, string> = { captain: 'Cap', A: 'A', B: 'B', C: 'C' };

interface DraftSlot {
  bucket: Bucket | null; // null = came from signups fallback (no draft buckets)
  index: number | null;
}

type SortField = keyof PlayerRecap;
type SortDir = 'asc' | 'desc';

const DraftGuide: React.FC = () => {
  const supabase = useSupabase();
  const { isAdmin: hasAdminRole, adminModeEnabled, isImpersonating } = useAuth();
  // Generating data is admin-only; must be a real admin with admin mode ON and
  // not previewing another player via impersonation.
  const canRefresh = hasAdminRole && adminModeEnabled && !isImpersonating;
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [players, setPlayers] = useState<PlayerRecap[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('total_points');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [search, setSearch] = useState('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [tournaments, setTournaments] = useState<DraftTournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  // player_id -> draft slot (bucket + index) for the selected tournament's draft.
  const [draftSlots, setDraftSlots] = useState<Map<string, DraftSlot>>(new Map());
  // Explains what the tournament filter did (drafted field, signups fallback, or why nothing loaded).
  const [draftNote, setDraftNote] = useState<string | null>(null);

  // Load seasons
  useEffect(() => {
    const loadSeasons = async () => {
      try {
        const { data, error: err } = await supabase
          .from('seasons')
          .select('id, name, start_date')
          .order('start_date', { ascending: false });
        if (err) throw err;
        const sorted = (data || []).map((s: any) => ({
          id: s.id,
          name: s.name,
          year: new Date(s.start_date).getFullYear(),
        }));
        setSeasons(sorted);
        if (sorted.length > 0 && !selectedSeasonId) {
          setSelectedSeasonId(sorted[0].id);
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load seasons');
      }
    };
    loadSeasons();
  }, [supabase]);

  // Load player recap data
  const loadData = useCallback(async () => {
    if (!selectedSeasonId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('player_season_recap')
        .select('*')
        .eq('season_id', selectedSeasonId)
        .order('total_points', { ascending: false });
      if (err) throw err;
      const recaps = (data as unknown as PlayerRecap[]) || [];
      // "Curr Idx" is the live index, not the recap's season-end value.
      const ids = recaps.map(r => r.player_id).filter(Boolean);
      const live = new Map<string, number | null>();
      if (ids.length > 0) {
        const { data: rows, error: idxErr } = await supabase.from('players').select('id, index').in('id', ids);
        if (idxErr) throw idxErr;
        (rows || []).forEach((r: any) => live.set(r.id, r.index ?? null));
      }
      setPlayers(recaps.map(r => ({ ...r, current_index: live.has(r.player_id) ? live.get(r.player_id)! : r.ending_index })));
    } catch (e: any) {
      setError(e.message || 'Failed to load draft guide data');
    } finally {
      setLoading(false);
    }
  }, [supabase, selectedSeasonId]);

  useEffect(() => {
    if (selectedSeasonId) loadData();
  }, [selectedSeasonId, loadData]);

  // Load draft tournaments for the selected season (for the participant + bucket filter)
  useEffect(() => {
    setSelectedTournamentId('');
    setDraftSlots(new Map());
    if (!selectedSeasonId) { setTournaments([]); return; }
    (async () => {
      try {
        const { data, error: err } = await (supabase as any)
          .from('tournaments')
          .select('id, name, start_date')
          .eq('season_id', selectedSeasonId)
          .eq('uses_draft', true)
          .order('start_date', { ascending: false });
        if (err) throw err;
        setTournaments((data || []).map((t: any) => ({ id: t.id, name: t.name })));
      } catch {
        setTournaments([]);
      }
    })();
  }, [supabase, selectedSeasonId]);

  // Load the drafted field + buckets for the selected tournament. If the draft
  // hasn't been scheduled (no tournament_drafts row / no draft players), fall
  // back to tournament_signups so the participant filter still works (no buckets).
  useEffect(() => {
    setDraftNote(null);
    if (!selectedTournamentId) { setDraftSlots(new Map()); return; }
    (async () => {
      const map = new Map<string, DraftSlot>();
      try {
        const { data: draft, error: dErr } = await (supabase as any)
          .from('tournament_drafts')
          .select('id')
          .eq('tournament_id', selectedTournamentId)
          .maybeSingle();
        if (dErr) throw dErr;

        if (draft?.id) {
          const { data: rows, error: pErr } = await (supabase as any)
            .from('tournament_draft_players')
            .select('player_id, bucket, player_index')
            .eq('draft_id', draft.id);
          if (pErr) throw pErr;
          (rows || []).forEach((r: any) => {
            map.set(r.player_id, { bucket: r.bucket as Bucket, index: r.player_index });
          });
        }

        if (map.size === 0) {
          // Fallback: tournament signups (participants only, no buckets).
          // Exclude withdrawn signups (withdrawn_at IS NULL) to match the admin
          // signups view (get_tournament_signups), which filters them out.
          const { data: signups, error: sErr } = await (supabase as any)
            .from('tournament_signups')
            .select('player_id')
            .eq('tournament_id', selectedTournamentId)
            .is('withdrawn_at', null);
          if (sErr) throw sErr;
          (signups || []).forEach((s: any) => {
            if (s.player_id) map.set(s.player_id, { bucket: null, index: null });
          });
          setDraftNote(
            map.size > 0
              ? `No scheduled draft yet — filtered to ${map.size} signed-up players (no buckets).`
              : 'No drafted field or signups found for this tournament — showing all players.'
          );
        } else {
          setDraftNote(`Filtered to ${map.size} drafted players, grouped by bucket.`);
        }
        setDraftSlots(map);
      } catch (e: any) {
        setDraftNote(`Couldn't load the draft field: ${e?.message || e}`);
        setDraftSlots(new Map());
      }
    })();
  }, [supabase, selectedTournamentId]);

  // Refresh recap data via RPC
  const handleRefresh = async () => {
    if (!selectedSeasonId) return;
    setRefreshing(true);
    setError(null);
    try {
      const { error: rpcErr } = await (supabase as any).rpc('refresh_player_season_recap', {
        p_season_id: selectedSeasonId,
      });
      if (rpcErr) throw rpcErr;
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to refresh data');
    } finally {
      setRefreshing(false);
    }
  };

  const tournamentSelected = selectedTournamentId !== '' && draftSlots.size > 0;

  // Sorted + filtered players
  const sortedPlayers = useMemo(() => {
    let result = [...players];
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter(p =>
        p.player_name?.toLowerCase().includes(q) ||
        p.team_name?.toLowerCase().includes(q)
      );
    }
    // When a tournament is selected, keep only its drafted field.
    if (tournamentSelected) {
      result = result.filter(p => draftSlots.has(p.player_id));
    }
    result.sort((a, b) => {
      // Primary grouping: draft bucket (captain -> A -> B -> C), then draft index.
      if (tournamentSelected) {
        const sa = draftSlots.get(a.player_id);
        const sb = draftSlots.get(b.player_id);
        const ba = sa?.bucket ? BUCKET_ORDER[sa.bucket] : 99;
        const bb = sb?.bucket ? BUCKET_ORDER[sb.bucket] : 99;
        if (ba !== bb) return ba - bb;
        const ia = sa?.index ?? Number.POSITIVE_INFINITY;
        const ib = sb?.index ?? Number.POSITIVE_INFINITY;
        if (ia !== ib) return ia - ib;
      }
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
      }
      return sortDir === 'asc'
        ? String(aVal).localeCompare(String(bVal))
        : String(bVal).localeCompare(String(aVal));
    });
    return result;
  }, [players, sortField, sortDir, search, tournamentSelected, draftSlots]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  // Download PDF
  const handleDownloadPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const seasonName = seasons.find(s => s.id === selectedSeasonId)?.name || 'Season';
    const tournamentName = tournaments.find(t => t.id === selectedTournamentId)?.name;
    const pageHeight = doc.internal.pageSize.getHeight();

    // Title
    doc.setFontSize(16);
    doc.text(
      `SAPS Golf Draft Guide — ${seasonName}${tournamentSelected && tournamentName ? ` · ${tournamentName}` : ''}`,
      40, 30
    );
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(
      `Generated ${new Date().toLocaleDateString()} · ${sortedPlayers.length} players${tournamentSelected ? ' · drafted field, by bucket' : ''}`,
      40, 44
    );
    doc.setTextColor(0);

    // Column definitions -- tournament scores are printed as an expanded
    // sub-section under each player row instead of a cramped inline column.
    const cols = [
      { header: 'Player', width: 120, align: 'left' as const },
      { header: 'Pos', width: 32, align: 'center' as const },
      { header: 'Start Idx', width: 48, align: 'right' as const },
      { header: 'Curr Idx', width: 48, align: 'right' as const },
      { header: 'Matches', width: 44, align: 'center' as const },
      { header: 'W', width: 22, align: 'center' as const },
      { header: 'L', width: 22, align: 'center' as const },
      { header: 'T', width: 22, align: 'center' as const },
      { header: 'Forfeits', width: 38, align: 'center' as const },
      { header: 'Avg Gross', width: 50, align: 'right' as const },
      { header: 'Avg Net', width: 50, align: 'right' as const },
      { header: 'Total Pts', width: 48, align: 'right' as const },
      { header: 'Pts/Match', width: 48, align: 'right' as const },
      { header: 'Tourn Rd', width: 40, align: 'center' as const },
      { header: 'Tourn Diff', width: 44, align: 'right' as const },
      { header: 'Tourn Idx', width: 46, align: 'right' as const },
    ];

    const colX = [40];
    for (let i = 0; i < cols.length; i++) {
      colX.push(colX[i] + cols[i].width);
    }

    const rowHeight = 16;
    const headerY = 55;
    const fontSize = 7.5;
    doc.setFontSize(fontSize);

    // Header row
    doc.setFillColor(37, 99, 235);
    doc.rect(40, headerY - 10, colX[colX.length - 1] - 40, rowHeight, 'F');
    doc.setTextColor(255);
    cols.forEach((c, i) => {
      const x = c.align === 'right' ? colX[i + 1] - 3 : c.align === 'center' ? colX[i] + c.width / 2 : colX[i] + 3;
      doc.text(c.header, x, headerY, { align: c.align });
    });
    doc.setTextColor(0);

    // Data rows
    let y = headerY + rowHeight;
    let rowIdx = 0;
    for (const p of sortedPlayers) {
      // Alternate row background
      if (rowIdx % 2 === 1) {
        doc.setFillColor(245, 247, 250);
        doc.rect(40, y - 10, colX[colX.length - 1] - 40, rowHeight, 'F');
      }

      const bucketSlot = tournamentSelected ? draftSlots.get(p.player_id) : undefined;
      const values = [
        `${bucketSlot?.bucket ? `[${BUCKET_LABEL[bucketSlot.bucket]}] ` : ''}${p.player_name || ''}`,
        p.position != null ? String(p.position) : '-',
        numFmt(p.starting_index),
        numFmt(p.current_index),
        String(p.matches_played),
        String(p.wins),
        String(p.losses),
        String(p.ties),
        String(p.forfeits),
        numFmt(p.avg_gross),
        numFmt(p.avg_net),
        numFmt(p.total_points, 1),
        numFmt(p.points_per_match, 3),
        String(p.tournament_rounds_played),
        numFmt(p.tournament_best_diff),
        numFmt(p.tournament_index),
      ];

      cols.forEach((c, i) => {
        const x = c.align === 'right' ? colX[i + 1] - 3 : c.align === 'center' ? colX[i] + c.width / 2 : colX[i] + 3;
        doc.text(values[i], x, y, { align: c.align });
      });

      y += rowHeight;
      rowIdx++;

      // Expanded tournament scores sub-section (always printed in PDF)
      const seasonScores = p.tournament_season_scores || [];
      const historyScores = p.last_tournament_scores || [];
      if (seasonScores.length > 0 || historyScores.length > 0) {
        const subFontSize = 6.5;
        const subRowHeight = 12;
        const indent = 48;
        const labelX = colX[0] + indent;
        const tableX = labelX + 60;
        const tableWidth = colX[colX.length - 1] - tableX;

        // Season tournament scores
        if (seasonScores.length > 0) {
          doc.setFontSize(subFontSize);
          doc.setTextColor(100);
          if (y > pageHeight - 20) { doc.addPage(); y = 30; }
          doc.text('Tourn Scores:', labelX, y);
          const scoreStr = seasonScores.map(r =>
            `${r.gross ?? '-'} (${numFmt(r.diff, 1)})${r.mult > 1 ? ` ${r.mult}x` : ''}`
          ).join('  |  ');
          const wrapped = doc.splitTextToSize(scoreStr, tableWidth);
          doc.setTextColor(60);
          wrapped.forEach((line: string) => {
            if (y > pageHeight - 20) { doc.addPage(); y = 30; }
            doc.text(line, tableX, y);
            y += subRowHeight;
          });
          doc.setTextColor(0);
        }

        // 3-year tournament history
        if (historyScores.length > 0) {
          doc.setFontSize(subFontSize);
          doc.setTextColor(100);
          if (y > pageHeight - 20) { doc.addPage(); y = 30; }
          doc.text('History:', labelX, y);
          const histStr = historyScores.map(r =>
            `${r.date ? new Date(r.date).toLocaleDateString() : '--'} ${r.name}: ${r.gross ?? '-'} diff ${numFmt(r.diff)}`
          ).join('  |  ');
          const wrappedHist = doc.splitTextToSize(histStr, tableWidth);
          doc.setTextColor(60);
          wrappedHist.forEach((line: string) => {
            if (y > pageHeight - 20) { doc.addPage(); y = 30; }
            doc.text(line, tableX, y);
            y += subRowHeight;
          });
          doc.setTextColor(0);
        }

        doc.setFontSize(fontSize);
      }

      // Page break
      if (y > pageHeight - 30) {
        doc.addPage();
        y = 30;
        rowIdx = 0;
        // Re-draw header on new page
        doc.setFillColor(37, 99, 235);
        doc.rect(40, y - 10, colX[colX.length - 1] - 40, rowHeight, 'F');
        doc.setTextColor(255);
        cols.forEach((c, i) => {
          const x = c.align === 'right' ? colX[i + 1] - 3 : c.align === 'center' ? colX[i] + c.width / 2 : colX[i] + 3;
          doc.text(c.header, x, y, { align: c.align });
        });
        doc.setTextColor(0);
        y += rowHeight;
      }
    }

    doc.save(`saps-draft-guide-${seasonName.replace(/\s+/g, '-').toLowerCase()}.pdf`);
  };

  const numFmt = (v: number | null, digits = 2) => v == null ? '-' : v.toFixed(digits);

  const sortableColumns: { key: SortField; label: string; align?: 'left' | 'center' | 'right'; sortable?: boolean }[] = [
    { key: 'player_name', label: 'Player' },
    { key: 'position', label: 'Pos', align: 'center' },
    { key: 'starting_index', label: 'Start Idx', align: 'right' },
    { key: 'current_index', label: 'Curr Idx', align: 'right' },
    { key: 'matches_played', label: 'Matches', align: 'center' },
    { key: 'wins', label: 'W', align: 'center' },
    { key: 'losses', label: 'L', align: 'center' },
    { key: 'ties', label: 'T', align: 'center' },
    { key: 'forfeits', label: 'Forfeits', align: 'center' },
    { key: 'avg_gross', label: 'Avg Gross', align: 'right' },
    { key: 'avg_net', label: 'Avg Net', align: 'right' },
    { key: 'total_points', label: 'Total Pts', align: 'right' },
    { key: 'points_per_match', label: 'Pts/Match', align: 'right' },
    { key: 'tournament_rounds_played', label: 'Tourn Rd', align: 'center' },
    { key: 'tournament_best_diff', label: 'Tourn Diff', align: 'right' },
    { key: 'tournament_index', label: 'Tourn Idx', align: 'right' },
  ];

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Draft Guide"
        subtitle="Season snapshot for draft prep — sortable by any column and exportable to PDF."
        customActions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {canRefresh && (
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={handleRefresh}
                disabled={refreshing || !selectedSeasonId}
              >
                {refreshing ? 'Refreshing...' : 'Refresh Data'}
              </Button>
            )}
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={handleDownloadPDF}
              disabled={sortedPlayers.length === 0}
            >
              Download PDF
            </Button>
          </Box>
        }
      />

      <Grid container spacing={2} sx={{ mt: 2, mb: 2 }}>
        <Grid item xs={12} sm={6} md={3}>
          <FormControl fullWidth size="small">
            <InputLabel>Season</InputLabel>
            <Select
              value={selectedSeasonId}
              label="Season"
              onChange={e => setSelectedSeasonId(e.target.value)}
            >
              {seasons.map(s => (
                <MenuItem key={s.id} value={s.id}>{s.name} ({s.year})</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <FormControl fullWidth size="small" disabled={tournaments.length === 0}>
            <InputLabel>Tournament (draft field)</InputLabel>
            <Select
              value={selectedTournamentId}
              label="Tournament (draft field)"
              onChange={e => setSelectedTournamentId(e.target.value)}
            >
              <MenuItem value=""><em>All players</em></MenuItem>
              {tournaments.map(t => (
                <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            size="small"
            label="Search player or team"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </Grid>
      </Grid>

      {selectedTournamentId && draftNote && (
        <Alert severity={tournamentSelected ? 'info' : 'warning'} sx={{ mb: 2 }}>
          {draftNote}
        </Alert>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : sortedPlayers.length === 0 ? (
        <Alert severity="info">
          No recap data for this season. Click "Refresh Data" to generate it from live match results.
        </Alert>
      ) : (
        <TableContainer component={Paper} elevation={2}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {sortableColumns.map(col => (
                  <TableCell
                    key={col.key}
                    align={col.align || 'left'}
                    sortDirection={sortField === col.key ? sortDir : false}
                  >
                    {col.sortable === false ? (
                      col.label
                    ) : (
                      <TableSortLabel
                        active={sortField === col.key}
                        direction={sortField === col.key ? sortDir : 'desc'}
                        onClick={() => handleSort(col.key)}
                      >
                        {col.label}
                      </TableSortLabel>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedPlayers.map((p, idx) => (
                <React.Fragment key={p.id}>
                <TableRow
                  sx={{ backgroundColor: idx % 2 === 1 ? 'action.hover' : 'inherit' }}
                >
                  <TableCell>
                    {tournamentSelected && draftSlots.get(p.player_id)?.bucket && (
                      <Chip
                        size="small"
                        label={BUCKET_LABEL[draftSlots.get(p.player_id)!.bucket!]}
                        color={draftSlots.get(p.player_id)!.bucket === 'captain' ? 'primary' : 'default'}
                        sx={{ mr: 1, height: 20, fontWeight: 700 }}
                      />
                    )}
                    {p.player_name}
                  </TableCell>
                  <TableCell align="center">{p.position ?? '-'}</TableCell>
                  <TableCell align="right">{numFmt(p.starting_index)}</TableCell>
                  <TableCell align="right">{numFmt(p.current_index)}</TableCell>
                  <TableCell align="center">{p.matches_played}</TableCell>
                  <TableCell align="center">{p.wins}</TableCell>
                  <TableCell align="center">{p.losses}</TableCell>
                  <TableCell align="center">{p.ties}</TableCell>
                  <TableCell align="center">{p.forfeits}</TableCell>
                  <TableCell align="right">{numFmt(p.avg_gross)}</TableCell>
                  <TableCell align="right">{numFmt(p.avg_net)}</TableCell>
                  <TableCell align="right">{numFmt(p.total_points, 1)}</TableCell>
                  <TableCell align="right">{numFmt(p.points_per_match, 3)}</TableCell>
                  <TableCell align="center">{p.tournament_rounds_played}</TableCell>
                  <TableCell align="right">{numFmt(p.tournament_best_diff)}</TableCell>
                  <TableCell align="right">{numFmt(p.tournament_index)}</TableCell>
                  <TableCell>
                    {(p.tournament_season_scores?.length || 0) > 0 || (p.last_tournament_scores?.length || 0) > 0 ? (
                      <IconButton size="small" onClick={() => setExpandedRow(expandedRow === p.id ? null : p.id)}>
                        {expandedRow === p.id ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                      </IconButton>
                    ) : null}
                  </TableCell>
                </TableRow>
                <TableRow key={`${p.id}-detail`}>
                  <TableCell colSpan={sortableColumns.length + 1} sx={{ py: 0, borderBottom: expandedRow === p.id ? 1 : 0 }}>
                    <Collapse in={expandedRow === p.id} timeout="auto" unmountOnExit>
                      <Box sx={{ p: 2 }}>
                        {p.tournament_season_scores && p.tournament_season_scores.length > 0 && (
                          <>
                            <Typography variant="subtitle2" sx={{ mb: 1 }}>Season Tournament Scores</Typography>
                            <Table size="small" sx={{ mb: 3 }}>
                              <TableHead>
                                <TableRow>
                                  <TableCell>Date</TableCell>
                                  <TableCell>Tournament</TableCell>
                                  <TableCell align="right">Gross</TableCell>
                                  <TableCell align="right">Diff (9h)</TableCell>
                                  <TableCell align="right">Mult</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {p.tournament_season_scores.map((r, i) => (
                                  <TableRow key={i}>
                                    <TableCell>{r.date ? new Date(r.date).toLocaleDateString() : '--'}</TableCell>
                                    <TableCell>{r.name}</TableCell>
                                    <TableCell align="right">{r.gross ?? '-'}</TableCell>
                                    <TableCell align="right">{numFmt(r.diff)}</TableCell>
                                    <TableCell align="right">{r.mult > 1 ? `${r.mult}x` : '-'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </>
                        )}
                        {p.last_tournament_scores && p.last_tournament_scores.length > 0 && (
                          <>
                            <Typography variant="subtitle2" sx={{ mb: 1 }}>Tournament History (Last 3 Years)</Typography>
                            <Table size="small">
                              <TableHead>
                                <TableRow>
                                  <TableCell>Date</TableCell>
                                  <TableCell>Tournament</TableCell>
                                  <TableCell align="right">Gross</TableCell>
                                  <TableCell align="right">Net</TableCell>
                                  <TableCell align="right">Diff</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {(p.last_tournament_scores || []).map((r, i) => (
                                  <TableRow key={i}>
                                    <TableCell>{r.date ? new Date(r.date).toLocaleDateString() : '--'}</TableCell>
                                    <TableCell>{r.name}</TableCell>
                                    <TableCell align="right">{r.gross ?? '-'}</TableCell>
                                    <TableCell align="right">{r.net ?? '-'}</TableCell>
                                    <TableCell align="right">{numFmt(r.diff)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </>
                        )}
                      </Box>
                    </Collapse>
                  </TableCell>
                </TableRow>
                </React.Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default DraftGuide;
