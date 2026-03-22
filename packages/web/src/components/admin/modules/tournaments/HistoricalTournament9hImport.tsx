import React, { useState, useRef, useCallback, useEffect } from 'react';
import ExcelJS from 'exceljs';
import {
  Box,
  Button,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  AlertTitle,
  CircularProgress,
  Collapse,
  Link,
  Divider,
  TextField,
  Autocomplete,
  Chip,
} from '@mui/material';
import {
  Upload as UploadIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  DeleteSweep as DeleteSweepIcon,
  Search as SearchIcon,
  Replay as RetryIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface ParsedRound {
  player_name: string;
  source_sheet_name: string;
  round_number: number;
  course_nickname: string;
  gross_score: number;
  rating: number;
  slope: number;
  differential: number;
  season_name: string | null;
}

interface ImportResult {
  row: number;
  result: {
    success: boolean;
    error?: string;
    error_code?: string;
    id?: string;
    player_id?: string;
  };
}

interface BatchResult {
  total: number;
  success: number;
  failed: number;
  results: ImportResult[];
}

interface PlayerOption {
  id: string;
  name: string;
}

// Map from Excel player_name -> overridden player_id (uuid)
type PlayerOverrides = Record<string, { player_id: string; display_name: string }>;

const SKIP_SHEETS = ['2025 SAPS Teams', 'Main Sheet'];
const BATCH_SIZE = 200; // rows per RPC call

function isPlayerMappingError(result: ImportResult['result']): boolean {
  if (result.success) return false;
  if (result.error_code === 'player_not_found' || result.error_code === 'ambiguous_player_alias') {
    return true;
  }

  const msg = (result.error || '').toLowerCase();
  return msg.includes('player not found') || msg.includes('ambiguous player alias');
}

/**
 * Get a cell value as a number, returning NaN for empty/non-numeric.
 */
function cellNum(worksheet: ExcelJS.Worksheet, row: number, col: number): number {
  const cell = worksheet.getCell(row, col);
  const v = cell.value;
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  if (typeof v === 'object' && 'result' in v) return Number((v as any).result);
  return Number(v);
}

function cellStr(worksheet: ExcelJS.Worksheet, row: number, col: number): string {
  const cell = worksheet.getCell(row, col);
  const v = cell.value;
  if (v == null) return '';
  if (typeof v === 'object' && 'result' in v) return String((v as any).result ?? '');
  return String(v);
}

/**
 * Parse a single player sheet and extract tournament rounds (right side, cols J-O = 10-15).
 * ExcelJS uses 1-indexed rows and columns.
 */
function parsePlayerSheet(
  sheetName: string,
  worksheet: ExcelJS.Worksheet
): ParsedRound[] {
  // Full player name lives in row 1, col C; fall back to tab name
  const fullName = cellStr(worksheet, 1, 3).trim() || sheetName;

  const rounds: ParsedRound[] = [];

  // Rows 4–23 (1-indexed) contain rounds 1–20
  for (let r = 4; r <= 23; r++) {
    const roundNum = cellNum(worksheet, r, 10); // col J
    const course = cellStr(worksheet, r, 11).trim(); // col K
    const score = cellNum(worksheet, r, 12);   // col L
    const rating = cellNum(worksheet, r, 13);  // col M
    const slope = cellNum(worksheet, r, 14);   // col N
    const diff = cellNum(worksheet, r, 15);    // col O

    if (roundNum && score && rating && slope && !isNaN(diff)) {
      rounds.push({
        player_name: fullName,
        source_sheet_name: sheetName,
        round_number: roundNum,
        course_nickname: course,
        gross_score: score,
        rating,
        slope,
        differential: Math.round(diff * 100) / 100,
        season_name: null,
      });
    }
  }

  return rounds;
}

/**
 * Parse the entire workbook and return all tournament rounds.
 */
function parseWorkbook(workbook: ExcelJS.Workbook): ParsedRound[] {
  const allRounds: ParsedRound[] = [];

  workbook.eachSheet((worksheet) => {
    const sheetName = worksheet.name;
    if (SKIP_SHEETS.includes(sheetName)) return;
    const rounds = parsePlayerSheet(sheetName, worksheet);
    allRounds.push(...rounds);
  });

  return allRounds;
}

const HistoricalTournament9hImport: React.FC = () => {
  const supabase = useSupabase();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parsedRows, setParsedRows] = useState<ParsedRound[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string>('');
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Player name overrides for failed lookups
  const [playerOverrides, setPlayerOverrides] = useState<PlayerOverrides>({});
  const [playerSearchResults, setPlayerSearchResults] = useState<PlayerOption[]>([]);
  const [playerSearchLoading, setPlayerSearchLoading] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const searchPlayers = useCallback(async (query: string) => {
    if (query.length < 2) {
      setPlayerSearchResults([]);
      return;
    }
    setPlayerSearchLoading(true);
    try {
      const { data } = await supabase
        .from('players')
        .select('id, name')
        .ilike('name', `%${query}%`)
        .order('name')
        .limit(20);
      setPlayerSearchResults(
        (data || []).map((p: any) => ({ id: p.id, name: p.name }))
      );
    } finally {
      setPlayerSearchLoading(false);
    }
  }, [supabase]);

  const handlePlayerSearch = useCallback((query: string) => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => searchPlayers(query), 300);
  }, [searchPlayers]);

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setBatchResult(null);
    setParsedRows([]);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer;
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(arrayBuffer);
        const rounds = parseWorkbook(workbook);

        if (rounds.length === 0) {
          setParseError(
            'No tournament rounds found. Ensure the file has player tabs with tournament data in columns J–P.'
          );
          return;
        }
        setParsedRows(rounds);
      } catch (err) {
        setParseError(
          err instanceof Error ? err.message : 'Failed to parse Excel file'
        );
      }
    };
    reader.readAsArrayBuffer(file);

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;

    setImporting(true);
    setBatchResult(null);

    const aggregated: BatchResult = {
      total: 0,
      success: 0,
      failed: 0,
      results: [],
    };

    try {
      // Send in batches to avoid oversized payloads
      for (let i = 0; i < parsedRows.length; i += BATCH_SIZE) {
        const batch = parsedRows.slice(i, i + BATCH_SIZE);
        setImportProgress(
          `Importing rows ${i + 1}–${Math.min(i + BATCH_SIZE, parsedRows.length)} of ${parsedRows.length}...`
        );

        const payload = batch.map((row) => ({
          player_name: row.player_name,
          player_alias: row.source_sheet_name,
          round_number: row.round_number,
          course_nickname: row.course_nickname,
          gross_score: row.gross_score,
          rating: row.rating,
          slope: row.slope,
          differential: row.differential,
          season_name: row.season_name,
        }));

        const { data, error } = await supabase.rpc(
          'import_historical_tournament_9h_scores_batch' as any,
          { p_scores: payload }
        );

        if (error) throw error;

        const result = data as unknown as BatchResult;
        aggregated.total += result.total;
        aggregated.success += result.success;
        aggregated.failed += result.failed;
        if (result.results) {
          // Adjust row numbers for the batch offset
          const adjusted = result.results.map((r: ImportResult) => ({
            ...r,
            row: r.row + i,
          }));
          aggregated.results.push(...adjusted);
        }
      }

      setBatchResult(aggregated);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  const handleClear = () => {
    setParsedRows([]);
    setBatchResult(null);
    setParseError(null);
  };

  const handleClearAll = async () => {
    if (
      !window.confirm(
        'Delete ALL historical tournament scores from the database? This cannot be undone.'
      )
    )
      return;

    setClearing(true);
    try {
      const { data, error } = await supabase.rpc(
        'admin_clear_historical_tournament_scores' as any
      );
      if (error) {
        const details = [error.message, error.details, error.hint, error.code]
          .filter(Boolean)
          .join(' | ');
        throw new Error(details || 'Clear failed');
      }
      const result = data as any;
      if (!result?.success) throw new Error(result?.error || 'Clear failed');
      setParseError(null);
      setBatchResult(null);
      setParsedRows([]);
      alert(`Deleted ${result.deleted} historical tournament scores.`);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Failed to clear data'
      );
    } finally {
      setClearing(false);
    }
  };

  // Collect unique failed player names from import results
  const failedPlayerNames = React.useMemo(() => {
    if (!batchResult) return [];
    const names = new Set<string>();
    for (const r of batchResult.results) {
      if (isPlayerMappingError(r.result)) {
        const csvRow = parsedRows[r.row - 1];
        if (csvRow) names.add(csvRow.player_name);
      }
    }
    return [...names].sort();
  }, [batchResult, parsedRows]);

  const failedPlayerMeta = React.useMemo(() => {
    const meta = new Map<string, { rounds: number; sheet: string }>();

    for (const row of parsedRows) {
      if (!failedPlayerNames.includes(row.player_name)) continue;
      const existing = meta.get(row.player_name);
      if (existing) {
        existing.rounds += 1;
      } else {
        meta.set(row.player_name, {
          rounds: 1,
          sheet: row.source_sheet_name,
        });
      }
    }

    return meta;
  }, [failedPlayerNames, parsedRows]);

  // Retry import for rows that failed due to player-not-found, using overrides
  const handleRetryFailed = async () => {
    if (!batchResult || failedPlayerNames.length === 0) return;

    // Get rows that failed with player-not-found AND have an override set
    const retryRows: { row_idx: number; round: ParsedRound; override_player_id: string }[] = [];
    for (const r of batchResult.results) {
      if (isPlayerMappingError(r.result)) {
        const csvRow = parsedRows[r.row - 1];
        if (csvRow && playerOverrides[csvRow.player_name]) {
          retryRows.push({
            row_idx: r.row,
            round: csvRow,
            override_player_id: playerOverrides[csvRow.player_name].player_id,
          });
        }
      }
    }

    if (retryRows.length === 0) return;

    setImporting(true);
    setImportProgress(`Retrying ${retryRows.length} rows with player overrides...`);

    try {
      // Use direct inserts since we already have player_id
      let retrySuccess = 0;
      let retryFailed = 0;

      for (let i = 0; i < retryRows.length; i += BATCH_SIZE) {
        const batch = retryRows.slice(i, i + BATCH_SIZE);
        const payload = batch.map((r) => ({
          player_id: r.override_player_id,
          round_number: r.round.round_number,
          course_nickname: r.round.course_nickname,
          gross_score: r.round.gross_score,
          rating: r.round.rating,
          slope: r.round.slope,
          differential: r.round.differential,
        }));

        const { data, error } = await supabase.rpc(
          'import_historical_tournament_9h_scores_by_id_batch' as any,
          { p_scores: payload }
        );

        if (error) throw error;
        const result = data as any;
        retrySuccess += result.success || 0;
        retryFailed += result.failed || 0;
      }

      // Update the batch result
      setBatchResult((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          success: prev.success + retrySuccess,
          failed: prev.failed - retrySuccess,
          results: prev.results.map((r) => {
            const csvRow = parsedRows[r.row - 1];
            if (
              isPlayerMappingError(r.result) &&
              csvRow &&
              playerOverrides[csvRow.player_name]
            ) {
              return { ...r, result: { success: true } };
            }
            return r;
          }),
        };
      });

      if (retryFailed > 0) {
        setParseError(`Retry: ${retrySuccess} succeeded, ${retryFailed} still failed.`);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Retry failed');
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  // Group by player for preview
  const playerGroups = parsedRows.reduce<Record<string, ParsedRound[]>>(
    (acc, row) => {
      if (!acc[row.player_name]) acc[row.player_name] = [];
      acc[row.player_name].push(row);
      return acc;
    },
    {}
  );

  const playerCount = Object.keys(playerGroups).length;

  // Count failures for detail view
  const failedResults = batchResult?.results.filter(
    (r) => !r.result.success
  ) || [];

  const unmappedFailedNames = failedPlayerNames.filter((n) => !playerOverrides[n]);
  const mappedFailedNames = failedPlayerNames.filter((n) => !!playerOverrides[n]);

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Import 2025 Historical Tournament Scores (9-hole)
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Upload the <strong>2025 SAPS HCP Worksheet.xlsx</strong> file. The import parses
        tournament rounds (right side of each player tab) and stores them in the
        historical_tournament_scores table. These scores are used as a fallback
        for the tournament handicap index until real tournament data is entered.
      </Typography>

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button
          variant="contained"
          startIcon={<UploadIcon />}
          onClick={() => fileInputRef.current?.click()}
          size="small"
        >
          Select XLSX File
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        {parsedRows.length > 0 && !batchResult && (
          <>
            <Button
              variant="contained"
              color="success"
              onClick={handleImport}
              disabled={importing}
              size="small"
              startIcon={
                importing ? <CircularProgress size={16} /> : undefined
              }
            >
              {importing
                ? importProgress || 'Importing...'
                : `Import ${parsedRows.length} Scores (${playerCount} players)`}
            </Button>
            <Button variant="text" onClick={handleClear} size="small">
              Clear
            </Button>
          </>
        )}
        {batchResult && (
          <Button variant="outlined" onClick={handleClear} size="small">
            Import Another File
          </Button>
        )}
        <Divider orientation="vertical" flexItem />
        <Button
          variant="outlined"
          color="error"
          startIcon={
            clearing ? (
              <CircularProgress size={16} />
            ) : (
              <DeleteSweepIcon />
            )
          }
          onClick={handleClearAll}
          disabled={clearing || importing}
          size="small"
        >
          Clear All Historical Data
        </Button>
      </Box>

      {/* Parse error */}
      {parseError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <AlertTitle>Error</AlertTitle>
          {parseError}
        </Alert>
      )}

      {/* Import results */}
      {batchResult && (
        <Alert
          severity={
            batchResult.failed === 0
              ? 'success'
              : batchResult.success === 0
                ? 'error'
                : 'warning'
          }
          sx={{ mb: 2 }}
        >
          <AlertTitle>Import Complete</AlertTitle>
          <Typography variant="body2">
            <strong>{batchResult.success}</strong> of{' '}
            <strong>{batchResult.total}</strong> scores imported successfully.
            {batchResult.failed > 0 && (
              <>
                {' '}
                <strong>{batchResult.failed}</strong> failed.
              </>
            )}
          </Typography>
          {failedResults.length > 0 && (
            <Box sx={{ mt: 1 }}>
              <Link
                component="button"
                variant="body2"
                onClick={() => setShowDetails(!showDetails)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.5,
                }}
              >
                {showDetails ? 'Hide' : 'Show'} Failed Rows ({failedResults.length})
                {showDetails ? (
                  <ExpandLessIcon fontSize="small" />
                ) : (
                  <ExpandMoreIcon fontSize="small" />
                )}
              </Link>
              <Collapse in={showDetails}>
                {/* Player not found — link players */}
                {failedPlayerNames.length > 0 && (
                  <Paper variant="outlined" sx={{ mt: 1, p: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      <SearchIcon fontSize="small" sx={{ verticalAlign: 'middle', mr: 0.5 }} />
                      Players Not Found — Search &amp; Link
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                      Search for the correct player account for each name that failed. Then click &quot;Retry with Linked Players&quot;.
                    </Typography>
                    <TableContainer sx={{ maxHeight: 300 }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Excel Name</TableCell>
                            <TableCell>Sheet Tab</TableCell>
                            <TableCell>Rounds</TableCell>
                            <TableCell sx={{ minWidth: 280 }}>Link to Player</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {failedPlayerNames.map((excelName) => {
                            const playerMeta = failedPlayerMeta.get(excelName);
                            const override = playerOverrides[excelName];
                            return (
                              <TableRow key={excelName}>
                                <TableCell>
                                  {excelName}
                                  {override && (
                                    <Chip
                                      label={`→ ${override.display_name}`}
                                      size="small"
                                      color="success"
                                      sx={{ ml: 1 }}
                                      onDelete={() => {
                                        setPlayerOverrides((prev) => {
                                          const next = { ...prev };
                                          delete next[excelName];
                                          return next;
                                        });
                                      }}
                                    />
                                  )}
                                </TableCell>
                                <TableCell>{playerMeta?.sheet || '—'}</TableCell>
                                <TableCell>{playerMeta?.rounds || 0}</TableCell>
                                <TableCell>
                                  <Autocomplete
                                    size="small"
                                    options={playerSearchResults}
                                    getOptionLabel={(opt) => opt.name}
                                    loading={playerSearchLoading}
                                    onInputChange={(_e, value) => handlePlayerSearch(value)}
                                    onChange={(_e, value) => {
                                      if (value) {
                                        setPlayerOverrides((prev) => ({
                                          ...prev,
                                          [excelName]: { player_id: value.id, display_name: value.name },
                                        }));
                                      }
                                    }}
                                    renderInput={(params) => (
                                      <TextField
                                        {...params}
                                        placeholder="Search players..."
                                        variant="outlined"
                                        size="small"
                                      />
                                    )}
                                    isOptionEqualToValue={(opt, val) => opt.id === val.id}
                                    noOptionsText="Type to search..."
                                    sx={{ minWidth: 250 }}
                                  />
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                    <Box sx={{ mt: 1, display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Button
                        variant="contained"
                        color="primary"
                        size="small"
                        startIcon={importing ? <CircularProgress size={16} /> : <RetryIcon />}
                        onClick={handleRetryFailed}
                        disabled={importing || mappedFailedNames.length === 0}
                      >
                        Retry {mappedFailedNames.length} Linked Player(s)
                      </Button>
                      {unmappedFailedNames.length > 0 && (
                        <Typography variant="caption" color="text.secondary">
                          {unmappedFailedNames.length} player(s) still need linking
                        </Typography>
                      )}
                    </Box>
                  </Paper>
                )}

                {/* Other errors table */}
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ mt: 1, maxHeight: 400 }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>Row</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell>Round</TableCell>
                        <TableCell>Error</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {failedResults.map((r, i) => {
                        const csvRow = parsedRows[r.row - 1];
                        return (
                          <TableRow key={i}>
                            <TableCell>{r.row}</TableCell>
                            <TableCell>
                              {csvRow?.player_name || '—'}
                            </TableCell>
                            <TableCell>
                              {csvRow?.round_number || '—'}
                            </TableCell>
                            <TableCell>{r.result.error || ''}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Collapse>
            </Box>
          )}
        </Alert>
      )}

      {/* Preview parsed data */}
      {parsedRows.length > 0 && !batchResult && (
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Preview: {parsedRows.length} scores across {playerCount} players
          </Typography>
          <TableContainer
            component={Paper}
            variant="outlined"
            sx={{ maxHeight: 500 }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell align="center">Rounds</TableCell>
                  <TableCell>Courses</TableCell>
                  <TableCell align="right">Best Diff</TableCell>
                  <TableCell align="right">Worst Diff</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {Object.entries(playerGroups)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([name, rounds]) => {
                    const diffs = rounds.map((r) => r.differential);
                    const courses = [
                      ...new Set(
                        rounds.map((r) => r.course_nickname.toLowerCase())
                      ),
                    ];
                    return (
                      <TableRow key={name}>
                        <TableCell>{name}</TableCell>
                        <TableCell align="center">
                          {rounds.length}
                        </TableCell>
                        <TableCell>{courses.join(', ')}</TableCell>
                        <TableCell align="right">
                          {Math.min(...diffs).toFixed(1)}
                        </TableCell>
                        <TableCell align="right">
                          {Math.max(...diffs).toFixed(1)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* Empty state */}
      {parsedRows.length === 0 && !batchResult && !parseError && (
        <Paper
          variant="outlined"
          sx={{
            p: 4,
            textAlign: 'center',
            color: 'text.secondary',
            bgcolor: 'grey.50',
          }}
        >
          <UploadIcon sx={{ fontSize: 48, mb: 1, opacity: 0.5 }} />
          <Typography variant="body1">
            Select the 2025 SAPS HCP Worksheet Excel file to preview and import
          </Typography>
          <Typography variant="caption" display="block" sx={{ mt: 1 }}>
            The parser reads tournament rounds from each player tab (columns
            J–P, rows 4–23)
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default HistoricalTournament9hImport;
