import React, { useState, useRef } from 'react';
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
  Chip,
  Collapse,
  Link,
} from '@mui/material';
import {
  Upload as UploadIcon,
  Download as DownloadIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface CsvRow {
  tournament_name: string;
  tournament_date: string;
  season_name: string;
  course_name: string;
  player_name: string;
  tee_name: string;
  handicap: string;
  gross_score: string;
  net_score: string;
}

interface ImportResult {
  row: number;
  result: {
    success: boolean;
    error?: string;
    tournament_id?: string;
    player_id?: string;
    differential?: number;
    tee?: string;
    rating?: number;
    slope?: number;
  };
}

interface BatchResult {
  total: number;
  success: number;
  failed: number;
  results: ImportResult[];
}

const CSV_HEADERS = [
  'tournament_name',
  'tournament_date',
  'season_name',
  'course_name',
  'player_name',
  'tee_name',
  'handicap',
  'gross_score',
  'net_score',
];

const SAMPLE_CSV = `tournament_name,tournament_date,season_name,course_name,player_name,tee_name,handicap,gross_score,net_score
Spring Classic,2024-04-15,2024,Sycamore Canyon,John Smith,Blue,12,85,73
Spring Classic,2024-04-15,2024,Sycamore Canyon,Bob Jones,White,18,92,74
Fall Invitational,2024-10-05,2024,Sycamore Canyon,John Smith,Blue,11,82,71`;

function parseCsv(text: string): CsvRow[] {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());

  // Validate headers
  const missingHeaders = CSV_HEADERS.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    throw new Error(`Missing CSV columns: ${missingHeaders.join(', ')}`);
  }

  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] || '';
    });
    return row as unknown as CsvRow;
  });
}

const TournamentScoreImport: React.FC = () => {
  const supabase = useSupabase();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parsedRows, setParsedRows] = useState<CsvRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setBatchResult(null);
    setParsedRows([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const rows = parseCsv(text);
        if (rows.length === 0) {
          setParseError('CSV file is empty or has no data rows.');
          return;
        }
        setParsedRows(rows);
      } catch (err) {
        setParseError(err instanceof Error ? err.message : 'Failed to parse CSV');
      }
    };
    reader.readAsText(file);

    // Reset file input so same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;

    setImporting(true);
    setBatchResult(null);

    try {
      const payload = parsedRows.map((row) => ({
        tournament_name: row.tournament_name,
        tournament_date: row.tournament_date,
        season_name: row.season_name,
        course_name: row.course_name,
        player_name: row.player_name,
        tee_name: row.tee_name,
        handicap: row.handicap,
        gross_score: row.gross_score,
        net_score: row.net_score,
      }));

      const { data, error } = await supabase.rpc(
        'import_historical_tournament_scores_batch' as any,
        { p_scores: payload }
      );

      if (error) throw error;
      setBatchResult(data as unknown as BatchResult);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tournament_scores_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setParsedRows([]);
    setBatchResult(null);
    setParseError(null);
  };

  // Group parsed rows by tournament for preview
  const tournamentGroups = parsedRows.reduce<Record<string, CsvRow[]>>((acc, row) => {
    const key = `${row.tournament_name} (${row.tournament_date})`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(row);
    return acc;
  }, {});

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Import Historical Tournament Scores
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Upload a CSV file with tournament scores. The import will auto-create tournaments, rounds,
        and player entries as needed. Course and tee data must already exist in the database.
      </Typography>

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button
          variant="outlined"
          startIcon={<DownloadIcon />}
          onClick={handleDownloadTemplate}
          size="small"
        >
          Download Template
        </Button>
        <Button
          variant="contained"
          startIcon={<UploadIcon />}
          onClick={() => fileInputRef.current?.click()}
          size="small"
        >
          Select CSV File
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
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
              startIcon={importing ? <CircularProgress size={16} /> : undefined}
            >
              {importing ? 'Importing...' : `Import ${parsedRows.length} Scores`}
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
          severity={batchResult.failed === 0 ? 'success' : batchResult.success === 0 ? 'error' : 'warning'}
          sx={{ mb: 2 }}
        >
          <AlertTitle>Import Complete</AlertTitle>
          <Typography variant="body2">
            <strong>{batchResult.success}</strong> of <strong>{batchResult.total}</strong> scores imported successfully.
            {batchResult.failed > 0 && (
              <> <strong>{batchResult.failed}</strong> failed.</>
            )}
          </Typography>
          {batchResult.results && batchResult.results.length > 0 && (
            <Box sx={{ mt: 1 }}>
              <Link
                component="button"
                variant="body2"
                onClick={() => setShowDetails(!showDetails)}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
              >
                {showDetails ? 'Hide' : 'Show'} Details
                {showDetails ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
              </Link>
              <Collapse in={showDetails}>
                <TableContainer component={Paper} variant="outlined" sx={{ mt: 1, maxHeight: 400 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>Row</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell>Tee</TableCell>
                        <TableCell>Differential</TableCell>
                        <TableCell>Details</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {batchResult.results.map((r, i) => {
                        const csvRow = parsedRows[r.row - 1];
                        return (
                          <TableRow key={i}>
                            <TableCell>{r.row}</TableCell>
                            <TableCell>
                              {r.result.success ? (
                                <Chip label="OK" color="success" size="small" icon={<CheckCircleIcon />} />
                              ) : (
                                <Chip label="Failed" color="error" size="small" icon={<ErrorIcon />} />
                              )}
                            </TableCell>
                            <TableCell>{csvRow?.player_name || '—'}</TableCell>
                            <TableCell>
                              {r.result.success
                                ? `${r.result.tee} (${r.result.rating}/${r.result.slope})`
                                : '—'}
                            </TableCell>
                            <TableCell>
                              {r.result.differential != null ? r.result.differential : '—'}
                            </TableCell>
                            <TableCell>
                              {r.result.error || ''}
                            </TableCell>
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
            Preview: {parsedRows.length} scores in {Object.keys(tournamentGroups).length} tournament(s)
          </Typography>
          {Object.entries(tournamentGroups).map(([tournamentKey, rows]) => (
            <Paper key={tournamentKey} variant="outlined" sx={{ mb: 2 }}>
              <Box sx={{ px: 2, py: 1, bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle2">{tournamentKey}</Typography>
                <Typography variant="caption" color="text.secondary">
                  Season: {rows[0].season_name} · Course: {rows[0].course_name} · {rows.length} players
                </Typography>
              </Box>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Player</TableCell>
                      <TableCell>Tee</TableCell>
                      <TableCell align="right">HCP</TableCell>
                      <TableCell align="right">Gross</TableCell>
                      <TableCell align="right">Net</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row, i) => (
                      <TableRow key={i}>
                        <TableCell>{row.player_name}</TableCell>
                        <TableCell>{row.tee_name}</TableCell>
                        <TableCell align="right">{row.handicap}</TableCell>
                        <TableCell align="right">{row.gross_score}</TableCell>
                        <TableCell align="right">{row.net_score}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          ))}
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
            bgcolor: 'background.paper',
          }}
        >
          <UploadIcon sx={{ fontSize: 48, mb: 1, opacity: 0.5 }} />
          <Typography variant="body1">
            Select a CSV file to preview and import historical tournament scores
          </Typography>
          <Typography variant="caption" display="block" sx={{ mt: 1 }}>
            Required columns: {CSV_HEADERS.join(', ')}
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default TournamentScoreImport;
