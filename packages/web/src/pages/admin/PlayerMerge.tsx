import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  Autocomplete,
  TextField,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  MergeType as MergeIcon,
  ArrowForward as ArrowIcon,
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  Info as InfoIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useAdmin } from '../../contexts/AdminContext';
import { Player, PlayerMergeFieldOverrides, PlayerReferenceCounts, PlayerMergeResult } from '@saps-golf/shared';

interface FieldSelection {
  field: keyof PlayerMergeFieldOverrides;
  label: string;
  source: 'source' | 'target' | 'custom';
  customValue?: string;
}

const MERGEABLE_FIELDS: { field: keyof PlayerMergeFieldOverrides; label: string }[] = [
  { field: 'name', label: 'Name' },
  { field: 'email', label: 'Email' },
  { field: 'phone', label: 'Phone' },
  { field: 'handicap_index', label: 'Handicap Index' },
  { field: 'date_of_birth', label: 'Date of Birth' },
];

const PlayerMerge: React.FC = () => {
  const navigate = useNavigate();
  const { players, showNotification, fetchData, adminService } = useAdmin();
  const serviceReady = Boolean(adminService);

  // State
  const [sourcePlayer, setSourcePlayer] = useState<Player | null>(null);
  const [targetPlayer, setTargetPlayer] = useState<Player | null>(null);
  const [fieldSelections, setFieldSelections] = useState<FieldSelection[]>(
    MERGEABLE_FIELDS.map((f) => ({ ...f, source: 'target' }))
  );
  const [sourceRefCounts, setSourceRefCounts] = useState<PlayerReferenceCounts | null>(null);
  const [targetRefCounts, setTargetRefCounts] = useState<PlayerReferenceCounts | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState<PlayerMergeResult | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [merging, setMerging] = useState(false);

  // Fetch reference counts when players are selected
  useEffect(() => {
    const fetchCounts = async () => {
      if (sourcePlayer && adminService) {
        const result = await adminService.getPlayerReferenceCounts(sourcePlayer.id);
        if (result.success && result.data) {
          setSourceRefCounts(result.data);
        }
      } else {
        setSourceRefCounts(null);
      }
    };
    fetchCounts();
  }, [sourcePlayer, adminService]);

  useEffect(() => {
    const fetchCounts = async () => {
      if (targetPlayer && adminService) {
        const result = await adminService.getPlayerReferenceCounts(targetPlayer.id);
        if (result.success && result.data) {
          setTargetRefCounts(result.data);
        }
      } else {
        setTargetRefCounts(null);
      }
    };
    fetchCounts();
  }, [targetPlayer, adminService]);

  // Build field overrides from selections
  const buildFieldOverrides = useCallback((): PlayerMergeFieldOverrides => {
    const overrides: PlayerMergeFieldOverrides = {};
    
    fieldSelections.forEach((selection) => {
      if (selection.source === 'source' && sourcePlayer) {
        const value = sourcePlayer[selection.field as keyof Player];
        if (value !== undefined) {
          (overrides as any)[selection.field] = value;
        }
      } else if (selection.source === 'custom' && selection.customValue !== undefined) {
        if (selection.field === 'handicap_index') {
          overrides[selection.field] = parseFloat(selection.customValue) || null;
        } else {
          (overrides as any)[selection.field] = selection.customValue || null;
        }
      }
      // 'target' means keep target's value, so no override needed
    });
    
    return overrides;
  }, [fieldSelections, sourcePlayer]);

  // Preview merge (dry run)
  const handlePreview = async () => {
    console.log('[PlayerMerge] handlePreview called', { sourcePlayer, targetPlayer, adminService: !!adminService });
    if (!sourcePlayer || !targetPlayer) {
      console.log('[PlayerMerge] Missing source or target player');
      return;
    }
    if (!adminService) {
      console.log('[PlayerMerge] adminService not ready');
      showNotification('Admin services are still loading. Please try again in a moment.', 'info');
      return;
    }
    
    setLoading(true);
    try {
      const overrides = buildFieldOverrides();
      console.log('[PlayerMerge] Calling mergePlayers with dry_run=true', {
        sourceId: sourcePlayer.id,
        targetId: targetPlayer.id,
        overrides,
      });
      const result = await adminService.mergePlayers(
        sourcePlayer.id,
        targetPlayer.id,
        overrides,
        undefined,
        true // dry run
      );
      console.log('[PlayerMerge] mergePlayers result:', result);
      
      if (result.success && result.data) {
        setPreviewResult(result.data);
      } else {
        console.error('[PlayerMerge] Preview failed:', result.error);
        showNotification(result.error?.message || 'Preview failed', 'error');
      }
    } catch (error) {
      console.error('[PlayerMerge] Exception in handlePreview:', error);
      showNotification('Error running preview', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Execute merge
  const handleMerge = async () => {
    if (!sourcePlayer || !targetPlayer) return;
    if (!adminService) {
      showNotification('Admin services are still loading. Please try again shortly.', 'info');
      return;
    }
    
    setMerging(true);
    try {
      const overrides = buildFieldOverrides();
      const result = await adminService!.mergePlayers(
        sourcePlayer.id,
        targetPlayer.id,
        overrides,
        undefined,
        false // actual merge
      );
      
      if (result.success && result.data) {
        showNotification(
          `Successfully merged "${sourcePlayer.name}" into "${targetPlayer.name}"`,
          'success'
        );
        setConfirmDialogOpen(false);
        setSourcePlayer(null);
        setTargetPlayer(null);
        setPreviewResult(null);
        setFieldSelections(MERGEABLE_FIELDS.map((f) => ({ ...f, source: 'target' })));
        await fetchData(); // Refresh player list
      } else {
        showNotification(result.error?.message || 'Merge failed', 'error');
      }
    } catch (error) {
      showNotification('Error executing merge', 'error');
    } finally {
      setMerging(false);
    }
  };

  // Update field selection
  const handleFieldSelectionChange = (field: keyof PlayerMergeFieldOverrides, source: 'source' | 'target' | 'custom') => {
    setFieldSelections((prev) =>
      prev.map((s) => (s.field === field ? { ...s, source } : s))
    );
    setPreviewResult(null); // Clear preview when selection changes
  };

  const handleCustomValueChange = (field: keyof PlayerMergeFieldOverrides, value: string) => {
    setFieldSelections((prev) =>
      prev.map((s) => (s.field === field ? { ...s, customValue: value } : s))
    );
    setPreviewResult(null);
  };

  // Get display value for a field
  const getFieldValue = (player: Player | null, field: keyof PlayerMergeFieldOverrides): string => {
    if (!player) return '-';
    const value = player[field as keyof Player];
    if (value === null || value === undefined) return '-';
    if (field === 'handicap_index' && typeof value === 'number') {
      return value.toFixed(1);
    }
    return String(value);
  };

  // Calculate total references
  const getTotalRefs = (counts: PlayerReferenceCounts | null): number => {
    if (!counts) return 0;
    return Object.values(counts).reduce((sum: number, val) => sum + (val || 0), 0);
  };

  const canMerge = sourcePlayer && targetPlayer && sourcePlayer.id !== targetPlayer.id;

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <MergeIcon sx={{ fontSize: 32, mr: 1, color: 'primary.main' }} />
        <Typography variant="h4">Merge Players</Typography>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          Merge two player records into one. The <strong>source player</strong> will be deleted and all their
          records (scores, matches, tournament data) will be transferred to the <strong>target player</strong>.
          You can choose which personal information to keep from each player.
        </Typography>
        {!serviceReady && (
          <Typography variant="body2" color="warning.main" mt={1}>
            Admin services are still loading. Selection is available, but preview/merge actions will be enabled once
            loading completes.
          </Typography>
        )}
      </Alert>

      {/* Player Selection */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Typography variant="h6" color="error.main" gutterBottom>
                Source Player (will be deleted)
              </Typography>
              <Autocomplete
                options={players.filter((p) => p.id !== targetPlayer?.id)}
                getOptionLabel={(option) => `${option.name}${option.email ? ` (${option.email})` : ''}`}
                value={sourcePlayer}
                onChange={(_, value) => {
                  setSourcePlayer(value);
                  setPreviewResult(null);
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Select source player" variant="outlined" />
                )}
                isOptionEqualToValue={(option, value) => option.id === value.id}
              />
              {sourcePlayer && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="body2" color="text.secondary">
                    References: {getTotalRefs(sourceRefCounts)} records across tables
                  </Typography>
                  {sourceRefCounts && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                      {Object.entries(sourceRefCounts).map(([table, count]) =>
                        count ? (
                          <Chip key={table} label={`${table}: ${count}`} size="small" variant="outlined" />
                        ) : null
                      )}
                    </Box>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={2} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ArrowIcon sx={{ fontSize: 48, color: 'text.secondary' }} />
        </Grid>

        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Typography variant="h6" color="success.main" gutterBottom>
                Target Player (will be kept)
              </Typography>
              <Autocomplete
                options={players.filter((p) => p.id !== sourcePlayer?.id)}
                getOptionLabel={(option) => `${option.name}${option.email ? ` (${option.email})` : ''}`}
                value={targetPlayer}
                onChange={(_, value) => {
                  setTargetPlayer(value);
                  setPreviewResult(null);
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Select target player" variant="outlined" />
                )}
                isOptionEqualToValue={(option, value) => option.id === value.id}
              />
              {targetPlayer && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="body2" color="text.secondary">
                    References: {getTotalRefs(targetRefCounts)} records across tables
                  </Typography>
                  {targetRefCounts && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                      {Object.entries(targetRefCounts).map(([table, count]) =>
                        count ? (
                          <Chip key={table} label={`${table}: ${count}`} size="small" variant="outlined" />
                        ) : null
                      )}
                    </Box>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Field Selection */}
      {canMerge && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            Field Selection
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Choose which value to keep for each field. By default, target player values are kept.
          </Typography>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Field</TableCell>
                  <TableCell>Source Value</TableCell>
                  <TableCell>Target Value</TableCell>
                  <TableCell>Keep From</TableCell>
                  <TableCell>Custom Value</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {fieldSelections.map((selection) => (
                  <TableRow key={selection.field}>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {selection.label}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography
                        variant="body2"
                        sx={{
                          color: selection.source === 'source' ? 'primary.main' : 'text.secondary',
                          fontWeight: selection.source === 'source' ? 'bold' : 'normal',
                        }}
                      >
                        {getFieldValue(sourcePlayer, selection.field)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography
                        variant="body2"
                        sx={{
                          color: selection.source === 'target' ? 'success.main' : 'text.secondary',
                          fontWeight: selection.source === 'target' ? 'bold' : 'normal',
                        }}
                      >
                        {getFieldValue(targetPlayer, selection.field)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <FormControl>
                        <RadioGroup
                          row
                          value={selection.source}
                          onChange={(e) =>
                            handleFieldSelectionChange(
                              selection.field,
                              e.target.value as 'source' | 'target' | 'custom'
                            )
                          }
                        >
                          <FormControlLabel value="source" control={<Radio size="small" />} label="Source" />
                          <FormControlLabel value="target" control={<Radio size="small" />} label="Target" />
                          <FormControlLabel value="custom" control={<Radio size="small" />} label="Custom" />
                        </RadioGroup>
                      </FormControl>
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        disabled={selection.source !== 'custom'}
                        value={selection.customValue || ''}
                        onChange={(e) => handleCustomValueChange(selection.field, e.target.value)}
                        placeholder="Enter custom value"
                        sx={{ minWidth: 150 }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Preview Result */}
      {previewResult && (
        <Paper sx={{ p: 3, mb: 3, bgcolor: 'action.hover' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
            <InfoIcon sx={{ mr: 1, color: 'info.main' }} />
            <Typography variant="h6">Preview Results (Dry Run)</Typography>
          </Box>
          
          <Typography variant="body2" sx={{ mb: 2 }}>
            The following changes would be made:
          </Typography>

          <Grid container spacing={2}>
            {previewResult.table_updates &&
              Object.entries(previewResult.table_updates).map(([table, count]) => (
                <Grid item xs={6} sm={4} md={3} key={table}>
                  <Chip
                    label={`${table}: ${typeof count === 'object' ? JSON.stringify(count) : count}`}
                    color={typeof count === 'number' && count > 0 ? 'primary' : 'default'}
                    variant="outlined"
                  />
                </Grid>
              ))}
          </Grid>

          {previewResult.warnings && previewResult.warnings.length > 0 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              <Typography variant="body2" fontWeight="bold">
                Warnings:
              </Typography>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {previewResult.warnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            </Alert>
          )}
        </Paper>
      )}

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
        <Button variant="outlined" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button
          variant="outlined"
          color="info"
          onClick={handlePreview}
          disabled={!canMerge || loading || !serviceReady}
          startIcon={loading ? <CircularProgress size={20} /> : <RefreshIcon />}
        >
          Preview Changes
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={() => setConfirmDialogOpen(true)}
          disabled={!canMerge || !previewResult || !serviceReady}
          startIcon={<MergeIcon />}
        >
          Merge Players
        </Button>
      </Box>

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onClose={() => setConfirmDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <WarningIcon sx={{ mr: 1, color: 'warning.main' }} />
            Confirm Player Merge
          </Box>
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            This action cannot be undone!
          </Alert>
          <Typography variant="body1" gutterBottom>
            You are about to merge:
          </Typography>
          <Box sx={{ pl: 2, mb: 2 }}>
            <Typography variant="body2">
              <strong>Source:</strong> {sourcePlayer?.name} (will be deleted)
            </Typography>
            <Typography variant="body2">
              <strong>Target:</strong> {targetPlayer?.name} (will be kept)
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            All records from the source player will be transferred to the target player.
            The source player record will be permanently deleted.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialogOpen(false)} disabled={merging}>
            Cancel
          </Button>
          <Button
            onClick={handleMerge}
            color="error"
            variant="contained"
            disabled={merging}
            startIcon={merging ? <CircularProgress size={20} /> : <CheckIcon />}
          >
            {merging ? 'Merging...' : 'Confirm Merge'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PlayerMerge;
