import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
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
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import jsPDF from 'jspdf';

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
  index_performance_ratio: number | null;
}

interface Season {
  id: string;
  name: string;
  year: number;
}

type SortField = keyof PlayerRecap;
type SortDir = 'asc' | 'desc';

const DraftGuide: React.FC = () => {
  const supabase = useSupabase();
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
      setPlayers((data as unknown as PlayerRecap[]) || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load draft guide data');
    } finally {
      setLoading(false);
    }
  }, [supabase, selectedSeasonId]);

  useEffect(() => {
    if (selectedSeasonId) loadData();
  }, [selectedSeasonId, loadData]);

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
    result.sort((a, b) => {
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
  }, [players, sortField, sortDir, search]);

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
    const pageHeight = doc.internal.pageSize.getHeight();

    // Title
    doc.setFontSize(16);
    doc.text(`SAPS Golf Draft Guide — ${seasonName}`, 40, 30);
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(`Generated ${new Date().toLocaleDateString()} · ${sortedPlayers.length} players`, 40, 44);
    doc.setTextColor(0);

    // Column definitions
    const cols = [
      { header: 'Player', width: 120, align: 'left' as const },
      { header: 'Pos', width: 35, align: 'center' as const },
      { header: 'Start Idx', width: 50, align: 'right' as const },
      { header: 'Curr Idx', width: 50, align: 'right' as const },
      { header: 'Matches', width: 45, align: 'center' as const },
      { header: 'W', width: 25, align: 'center' as const },
      { header: 'L', width: 25, align: 'center' as const },
      { header: 'T', width: 25, align: 'center' as const },
      { header: 'Forfeits', width: 40, align: 'center' as const },
      { header: 'Avg Gross', width: 50, align: 'right' as const },
      { header: 'Avg Net', width: 50, align: 'right' as const },
      { header: 'Total Pts', width: 50, align: 'right' as const },
      { header: 'Pts/Match', width: 50, align: 'right' as const },
      { header: 'Tourn Rd', width: 40, align: 'center' as const },
      { header: 'Tourn Avg Gr', width: 45, align: 'right' as const },
      { header: 'Tourn Low Gr', width: 45, align: 'right' as const },
      { header: 'Tourn Avg Net', width: 45, align: 'right' as const },
      { header: 'Tourn Low Net', width: 45, align: 'right' as const },
      { header: 'Tourn Diff', width: 45, align: 'right' as const },
      { header: 'Tourn Idx', width: 45, align: 'right' as const },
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

      const values = [
        p.player_name || '',
        p.position != null ? String(p.position) : '-',
        numFmt(p.starting_index),
        numFmt(p.ending_index),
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
        numFmt(p.tournament_avg_gross),
        p.tournament_low_gross != null ? String(p.tournament_low_gross) : '-',
        numFmt(p.tournament_avg_net),
        p.tournament_low_net != null ? String(p.tournament_low_net) : '-',
        numFmt(p.tournament_best_diff),
        numFmt(p.tournament_index),
      ];

      cols.forEach((c, i) => {
        const x = c.align === 'right' ? colX[i + 1] - 3 : c.align === 'center' ? colX[i] + c.width / 2 : colX[i] + 3;
        doc.text(values[i], x, y, { align: c.align });
      });

      y += rowHeight;
      rowIdx++;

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

  const sortableColumns: { key: SortField; label: string; align?: 'left' | 'center' | 'right' }[] = [
    { key: 'player_name', label: 'Player' },
    { key: 'position', label: 'Pos', align: 'center' },
    { key: 'starting_index', label: 'Start Idx', align: 'right' },
    { key: 'ending_index', label: 'Curr Idx', align: 'right' },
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
    { key: 'tournament_avg_gross', label: 'Tourn Avg Gr', align: 'right' },
    { key: 'tournament_low_gross', label: 'Tourn Low Gr', align: 'right' },
    { key: 'tournament_avg_net', label: 'Tourn Avg Net', align: 'right' },
    { key: 'tournament_low_net', label: 'Tourn Low Net', align: 'right' },
    { key: 'tournament_best_diff', label: 'Tourn Diff', align: 'right' },
    { key: 'tournament_index', label: 'Tourn Idx', align: 'right' },
  ];

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Typography variant="h4" component="h1">
          Draft Guide
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={handleRefresh}
            disabled={refreshing || !selectedSeasonId}
          >
            {refreshing ? 'Refreshing...' : 'Refresh Data'}
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={handleDownloadPDF}
            disabled={sortedPlayers.length === 0}
          >
            Download PDF
          </Button>
        </Box>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Season snapshot for draft prep — sortable by any column. Click "Refresh Data" to pull the latest match results into the recap table.
      </Typography>

      <Grid container spacing={2} sx={{ mb: 2 }}>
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
                    <TableSortLabel
                      active={sortField === col.key}
                      direction={sortField === col.key ? sortDir : 'desc'}
                      onClick={() => handleSort(col.key)}
                    >
                      {col.label}
                    </TableSortLabel>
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
                  <TableCell>{p.player_name}</TableCell>
                  <TableCell align="center">{p.position ?? '-'}</TableCell>
                  <TableCell align="right">{numFmt(p.starting_index)}</TableCell>
                  <TableCell align="right">{numFmt(p.ending_index)}</TableCell>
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
                  <TableCell align="right">{numFmt(p.tournament_avg_gross)}</TableCell>
                  <TableCell align="right">{p.tournament_low_gross ?? '-'}</TableCell>
                  <TableCell align="right">{numFmt(p.tournament_avg_net)}</TableCell>
                  <TableCell align="right">{p.tournament_low_net ?? '-'}</TableCell>
                  <TableCell align="right">{numFmt(p.tournament_best_diff)}</TableCell>
                  <TableCell align="right">{numFmt(p.tournament_index)}</TableCell>
                  <TableCell>
                    {p.last_tournament_scores && p.last_tournament_scores.length > 0 ? (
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
                                <TableCell>{r.date ? new Date(r.date).toLocaleDateString() : '—'}</TableCell>
                                <TableCell>{r.name}</TableCell>
                                <TableCell align="right">{r.gross ?? '-'}</TableCell>
                                <TableCell align="right">{r.net ?? '-'}</TableCell>
                                <TableCell align="right">{numFmt(r.diff)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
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
