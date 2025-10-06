import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Grid,
  Typography,
  TextField,
  Box,
  Alert,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  Edit as EditIcon,
  History as HistoryIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import { useAdmin } from '../../../../contexts/AdminContext';

interface MatchEditorProps {
  matchId: string | null;
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

interface MatchData {
  match: any;
  players: Array<{id: string, name: string, team_id: string}>;
  scores: Array<{hole_number: number, player_id: string, gross_score: number}>;
}

interface EditHistory {
  edit_id: string;
  admin_name: string;
  edit_reason: string;
  edit_timestamp: string;
  changes_summary: string;
}

export default function MatchEditor({ matchId, open, onClose, onSaved }: MatchEditorProps) {
  const { adminService, showNotification } = useAdmin();
  
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [matchData, setMatchData] = useState<MatchData | null>(null);
  const [editHistory, setEditHistory] = useState<EditHistory[]>([]);
  const [editReason, setEditReason] = useState('');
  const [editedScores, setEditedScores] = useState<{[key: string]: number}>({});
  const [hasChanges, setHasChanges] = useState(false);

  // Load match data when dialog opens
  useEffect(() => {
    if (open && matchId && adminService) {
      loadMatchData();
      loadEditHistory();
    }
  }, [open, matchId, adminService]);

  const loadMatchData = async () => {
    if (!adminService || !matchId) return;
    
    setLoading(true);
    try {
      const result = await adminService.getMatchForEditing(matchId);
      if (result.success && result.data) {
        setMatchData(result.data);
        
        // Initialize edited scores with current values
        const scoresMap: {[key: string]: number} = {};
        result.data.scores.forEach(score => {
          const key = `${score.player_id}-${score.hole_number}`;
          scoresMap[key] = score.gross_score;
        });
        setEditedScores(scoresMap);
      } else {
        showNotification('Failed to load match data', 'error');
      }
    } catch (error) {
      console.error('Error loading match data:', error);
      showNotification('Error loading match data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadEditHistory = async () => {
    if (!adminService || !matchId) return;
    
    try {
      const result = await adminService.getMatchEditHistory(matchId);
      if (result.success && result.data) {
        setEditHistory(result.data);
      }
    } catch (error) {
      console.error('Error loading edit history:', error);
    }
  };

  const handleScoreChange = (playerId: string, holeNumber: number, newScore: number) => {
    const key = `${playerId}-${holeNumber}`;
    const originalScore = matchData?.scores.find(s => s.player_id === playerId && s.hole_number === holeNumber)?.gross_score || 0;
    
    setEditedScores(prev => ({
      ...prev,
      [key]: newScore
    }));
    
    // Check if there are any changes
    const hasAnyChanges = Object.entries({...editedScores, [key]: newScore}).some(([scoreKey, score]) => {
      const [pId, hNum] = scoreKey.split('-');
      const original = matchData?.scores.find(s => s.player_id === pId && s.hole_number === parseInt(hNum))?.gross_score || 0;
      return score !== original;
    });
    
    setHasChanges(hasAnyChanges);
  };

  const handleSave = async () => {
    if (!adminService || !matchId || !matchData || !hasChanges) return;
    
    setSaving(true);
    try {
      // Convert edited scores to the format expected by the API
      const scoresToUpdate = Object.entries(editedScores).map(([key, score]) => {
        const [playerId, holeNumber] = key.split('-');
        return {
          player_id: playerId,
          hole_number: parseInt(holeNumber),
          gross_score: score
        };
      });

      const result = await adminService.editMatchScores(matchId, scoresToUpdate, editReason);
      
      if (result.success) {
        showNotification('Match scores updated successfully', 'success');
        setHasChanges(false);
        setEditReason('');
        loadEditHistory(); // Reload history to show the new edit
        onSaved?.();
      } else {
        showNotification('Failed to update match scores', 'error');
      }
    } catch (error) {
      console.error('Error saving match scores:', error);
      showNotification('Error saving match scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (hasChanges) {
      if (window.confirm('You have unsaved changes. Are you sure you want to close?')) {
        setHasChanges(false);
        setEditedScores({});
        setEditReason('');
        onClose();
      }
    } else {
      onClose();
    }
  };

  if (!matchData) {
    return (
      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogContent>
          <Box display="flex" justifyContent="center" p={3}>
            {loading ? 'Loading match data...' : 'No match data available'}
          </Box>
        </DialogContent>
      </Dialog>
    );
  }

  const { match, players, scores } = matchData;
  const holes = Array.from({length: 9}, (_, i) => i + 1); // Assuming 9 holes

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" gap={1}>
          <EditIcon />
          Edit Match Scores
        </Box>
        <Typography variant="subtitle2" color="text.secondary">
          {match.course?.name} - {new Date(match.match_date).toLocaleDateString()}
        </Typography>
      </DialogTitle>
      
      <DialogContent>
        {hasChanges && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            You have unsaved changes. Don't forget to save before closing.
          </Alert>
        )}

        {/* Match Info */}
        <Box mb={3}>
          <Typography variant="h6" gutterBottom>Match Information</Typography>
          <Grid container spacing={2}>
            <Grid item xs={6}>
              <Typography variant="body2" color="text.secondary">Status</Typography>
              <Chip 
                label={match.status} 
                color={match.status === 'completed' ? 'success' : 'default'}
                size="small"
              />
            </Grid>
            <Grid item xs={6}>
              <Typography variant="body2" color="text.secondary">Players</Typography>
              <Typography variant="body1">
                {players.map(p => p.name).join(' vs ')}
              </Typography>
            </Grid>
          </Grid>
        </Box>

        {/* Score Editing Table */}
        <Box mb={3}>
          <Typography variant="h6" gutterBottom>Edit Scores</Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  {holes.map(hole => (
                    <TableCell key={hole} align="center">H{hole}</TableCell>
                  ))}
                  <TableCell align="center">Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {players.map(player => {
                  const playerScores = holes.map(hole => {
                    const key = `${player.id}-${hole}`;
                    return editedScores[key] || 0;
                  });
                  const total = playerScores.reduce((sum, score) => sum + score, 0);
                  
                  return (
                    <TableRow key={player.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {player.name}
                        </Typography>
                      </TableCell>
                      {holes.map(hole => {
                        const key = `${player.id}-${hole}`;
                        const currentScore = editedScores[key] || 0;
                        const originalScore = scores.find(s => s.player_id === player.id && s.hole_number === hole)?.gross_score || 0;
                        const isChanged = currentScore !== originalScore;
                        
                        return (
                          <TableCell key={hole} align="center">
                            <TextField
                              type="number"
                              value={currentScore || ''}
                              onChange={(e) => handleScoreChange(player.id, hole, parseInt(e.target.value) || 0)}
                              size="small"
                              inputProps={{ min: 1, max: 15, style: { textAlign: 'center' } }}
                              sx={{
                                width: 60,
                                '& .MuiOutlinedInput-root': {
                                  backgroundColor: isChanged ? 'warning.light' : 'transparent',
                                }
                              }}
                            />
                          </TableCell>
                        );
                      })}
                      <TableCell align="center">
                        <Typography variant="body2" fontWeight="medium">
                          {total}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        {/* Edit Reason */}
        <Box mb={3}>
          <TextField
            fullWidth
            label="Reason for Edit (Optional)"
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            multiline
            rows={2}
            placeholder="e.g., Corrected scoring error on hole 5"
          />
        </Box>

        {/* Edit History */}
        {editHistory.length > 0 && (
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box display="flex" alignItems="center" gap={1}>
                <HistoryIcon />
                <Typography>Edit History ({editHistory.length})</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Admin</TableCell>
                      <TableCell>Reason</TableCell>
                      <TableCell>Changes</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {editHistory.map(edit => (
                      <TableRow key={edit.edit_id}>
                        <TableCell>
                          {new Date(edit.edit_timestamp).toLocaleString()}
                        </TableCell>
                        <TableCell>{edit.admin_name}</TableCell>
                        <TableCell>{edit.edit_reason || 'No reason provided'}</TableCell>
                        <TableCell>{edit.changes_summary}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </AccordionDetails>
          </Accordion>
        )}
      </DialogContent>
      
      <DialogActions>
        <Button onClick={handleClose} startIcon={<CancelIcon />}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!hasChanges || saving}
          startIcon={<SaveIcon />}
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
