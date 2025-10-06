import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Grid,
  Divider
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  Warning as WarningIcon,
  Delete as DeleteIcon,
  Preview as PreviewIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { useServiceFactory } from '../../contexts/ServiceContext';
import { SeasonResetService, SeasonResetSummary } from '@saps-golf/shared/services/testdatahelpers/seasonResetService';

interface TestSeason {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

interface PreviewData {
  seasonName: string;
  recordCounts: { [tableName: string]: number };
  totalRecords: number;
}

export const SeasonResetTool: React.FC = () => {
  const [testSeasons, setTestSeasons] = useState<TestSeason[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<TestSeason | null>(null);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [resetSummary, setResetSummary] = useState<SeasonResetSummary | null>(null);
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showResultDialog, setShowResultDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const serviceFactory = useServiceFactory();
  const [resetService, setResetService] = useState<SeasonResetService | null>(null);

  useEffect(() => {
    const initService = async () => {
      try {
        const supabase = serviceFactory.getSupabaseClient();
        const service = new SeasonResetService(supabase);
        setResetService(service);
        await loadTestSeasons(service);
      } catch (err) {
        setError('Failed to initialize reset service');
        setLoading(false);
      }
    };
    initService();
  }, [serviceFactory]);

  const loadTestSeasons = async (service: SeasonResetService) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await service.getTestSeasons();
      if (result.success) {
        setTestSeasons(result.data || []);
      } else {
        setError(result.message || 'Failed to load test seasons');
      }
    } catch (err) {
      setError('Failed to load test seasons');
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async (season: TestSeason) => {
    if (!resetService) return;
    
    setSelectedSeason(season);
    setIsProcessing(true);
    setError(null);
    
    try {
      const result = await resetService.previewSeasonReset(season.id);
      if (result.success) {
        setPreviewData(result.data || null);
        setShowPreviewDialog(true);
      } else {
        setError(result.message || 'Failed to preview reset');
      }
    } catch (err) {
      setError('Failed to preview reset');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = async () => {
    if (!resetService || !selectedSeason) return;
    
    setShowConfirmDialog(false);
    setIsProcessing(true);
    setError(null);
    
    try {
      const result = await resetService.resetTestSeason(selectedSeason.id);
      if (result.success) {
        setResetSummary(result.data || null);
        setShowResultDialog(true);
        // Reload test seasons to reflect changes
        await loadTestSeasons(resetService);
      } else {
        setError(result.message || 'Failed to reset season');
      }
    } catch (err) {
      setError('Failed to reset season');
    } finally {
      setIsProcessing(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
        <CircularProgress />
        <Typography variant="body1" sx={{ ml: 2 }}>Loading test seasons...</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h5" component="h2">
              🧪 Test Season Reset Tool
            </Typography>
            <Button
              startIcon={<RefreshIcon />}
              onClick={() => resetService && loadTestSeasons(resetService)}
              disabled={isProcessing}
            >
              Refresh
            </Button>
          </Box>

          <Alert severity="warning" sx={{ mb: 3 }}>
            <Typography variant="body2">
              <strong>⚠️ DANGER ZONE:</strong> This tool permanently deletes ALL data for test seasons including:
              drafts, teams, matches, scores, statistics, and tournament data. Only seasons with "test" or "TEST" 
              in the name can be reset. This action cannot be undone.
            </Typography>
          </Alert>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {testSeasons.length === 0 ? (
            <Alert severity="info">
              No test seasons found. Only seasons with "test" or "TEST" in the name are shown here.
            </Alert>
          ) : (
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Season Name</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {testSeasons.map((season) => (
                    <TableRow key={season.id}>
                      <TableCell>
                        <Typography variant="body1" fontWeight="bold">
                          {season.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          ID: {season.id}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={season.is_active ? 'Active' : 'Inactive'}
                          color={season.is_active ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{formatDate(season.created_at)}</TableCell>
                      <TableCell align="right">
                        <Button
                          startIcon={<PreviewIcon />}
                          onClick={() => handlePreview(season)}
                          disabled={isProcessing}
                          size="small"
                          sx={{ mr: 1 }}
                        >
                          Preview
                        </Button>
                        <Button
                          startIcon={<DeleteIcon />}
                          onClick={() => {
                            setSelectedSeason(season);
                            setShowConfirmDialog(true);
                          }}
                          disabled={isProcessing}
                          color="error"
                          size="small"
                        >
                          Reset
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Preview Dialog */}
      <Dialog open={showPreviewDialog} onClose={() => setShowPreviewDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box display="flex" alignItems="center">
            <PreviewIcon sx={{ mr: 1 }} />
            Reset Preview: {selectedSeason?.name}
          </Box>
        </DialogTitle>
        <DialogContent>
          {previewData && (
            <Box>
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>{previewData.totalRecords} total records</strong> would be permanently deleted from this test season.
                </Typography>
              </Alert>
              
              <Typography variant="h6" gutterBottom>Records by Table:</Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Table</TableCell>
                      <TableCell align="right">Records to Delete</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {Object.entries(previewData.recordCounts)
                      .filter(([_, count]) => count > 0)
                      .sort(([_, a], [__, b]) => b - a)
                      .map(([table, count]) => (
                        <TableRow key={table}>
                          <TableCell>{table}</TableCell>
                          <TableCell align="right">
                            <Chip label={count.toLocaleString()} size="small" />
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowPreviewDialog(false)}>Close</Button>
          <Button
            onClick={() => {
              setShowPreviewDialog(false);
              setShowConfirmDialog(true);
            }}
            color="error"
            variant="contained"
            startIcon={<DeleteIcon />}
          >
            Proceed to Reset
          </Button>
        </DialogActions>
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmDialog} onClose={() => setShowConfirmDialog(false)}>
        <DialogTitle>
          <Box display="flex" alignItems="center" color="error.main">
            <WarningIcon sx={{ mr: 1 }} />
            Confirm Season Reset
          </Box>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body1" gutterBottom>
            Are you absolutely sure you want to reset <strong>"{selectedSeason?.name}"</strong>?
          </Typography>
          <Typography variant="body2" color="text.secondary">
            This will permanently delete all data associated with this test season. This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowConfirmDialog(false)}>Cancel</Button>
          <Button
            onClick={handleReset}
            color="error"
            variant="contained"
            disabled={isProcessing}
            startIcon={isProcessing ? <CircularProgress size={16} /> : <DeleteIcon />}
          >
            {isProcessing ? 'Resetting...' : 'Yes, Reset Season'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Results Dialog */}
      <Dialog open={showResultDialog} onClose={() => setShowResultDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box display="flex" alignItems="center" color="success.main">
            ✅ Reset Complete
          </Box>
        </DialogTitle>
        <DialogContent>
          {resetSummary && (
            <Box>
              <Alert severity="success" sx={{ mb: 2 }}>
                <Typography variant="body1">
                  Successfully reset <strong>"{resetSummary.seasonName}"</strong>
                </Typography>
                <Typography variant="body2">
                  Deleted {resetSummary.totalRecordsDeleted.toLocaleString()} records in {formatDuration(resetSummary.resetDurationMs)}
                </Typography>
              </Alert>

              <Accordion>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="h6">Detailed Results</Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" gutterBottom>Summary:</Typography>
                      <Typography variant="body2">Season: {resetSummary.seasonName}</Typography>
                      <Typography variant="body2">Total Records: {resetSummary.totalRecordsDeleted.toLocaleString()}</Typography>
                      <Typography variant="body2">Tables Affected: {resetSummary.tablesReset.length}</Typography>
                      <Typography variant="body2">Duration: {formatDuration(resetSummary.resetDurationMs)}</Typography>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" gutterBottom>Records Deleted by Table:</Typography>
                      {Object.entries(resetSummary.recordsDeleted)
                        .filter(([_, count]) => count > 0)
                        .sort(([_, a], [__, b]) => b - a)
                        .map(([table, count]) => (
                          <Typography key={table} variant="body2">
                            {table}: {count.toLocaleString()}
                          </Typography>
                        ))}
                    </Grid>
                  </Grid>
                </AccordionDetails>
              </Accordion>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowResultDialog(false)} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
