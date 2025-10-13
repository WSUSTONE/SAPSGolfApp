import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Alert,
  Box,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress
} from '@mui/material';
import { Lock as LockIcon, Edit as EditIcon } from '@mui/icons-material';
import { PlayerTeePreferenceService, PlayerTeeEligibilityInfo } from '@saps-golf/shared/services/playerTeePreferenceService';
import { PlayerTeePreferences } from '../../../player/PlayerTeePreferences';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface SeasonTeePreference {
  player_id: string;
  player_name: string;
  preferred_tee_name: string;
  use_age_adjusted_tee: boolean;
  is_locked: boolean;
  eligibility_info: PlayerTeeEligibilityInfo;
}

interface PlayerTeePreferenceManagementProps {
  seasonId?: string;
}

export const PlayerTeePreferenceManagement: React.FC<PlayerTeePreferenceManagementProps> = ({
  seasonId
}) => {
  const supabase = useSupabase();
  const [preferences, setPreferences] = useState<SeasonTeePreference[]>([]);
  const [seasons, setSeasons] = useState<Array<{ id: string; name: string; is_active: boolean | null }>>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(seasonId || '');
  const [loading, setLoading] = useState(true);
  const [lockingPreferences, setLockingPreferences] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const teePreferenceService = new PlayerTeePreferenceService(supabase);

  useEffect(() => {
    loadSeasons();
  }, []);

  useEffect(() => {
    if (selectedSeasonId) {
      loadPreferences();
    }
  }, [selectedSeasonId]);

  const loadSeasons = async () => {
    try {
      const { data, error } = await supabase
        .from('seasons')
        .select('id, name, is_active')
        .order('is_active', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;

      setSeasons(data || []);
      
      // Auto-select active season if no season provided
      if (!seasonId && data && data.length > 0) {
        const activeSeason = data.find(s => s.is_active);
        if (activeSeason) {
          setSelectedSeasonId(activeSeason.id);
        }
      }
    } catch (err) {
      console.error('Error loading seasons:', err);
      setError('Failed to load seasons');
    }
  };

  const loadPreferences = async () => {
    if (!selectedSeasonId) return;

    setLoading(true);
    setError(null);

    try {
      const data = await teePreferenceService.getSeasonTeePreferences(selectedSeasonId);
      setPreferences(data || []);
    } catch (err) {
      console.error('Error loading preferences:', err);
      setError('Failed to load tee preferences');
    } finally {
      setLoading(false);
    }
  };

  const handleLockPreferences = async () => {
    if (!selectedSeasonId) return;

    setLockingPreferences(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await teePreferenceService.lockTeePreferencesForSeason(selectedSeasonId);
      
      if (result.success) {
        setSuccess(`Successfully locked ${result.lockedCount} tee preferences for this season`);
        await loadPreferences(); // Reload to show locked status
      } else {
        setError(result.error || 'Failed to lock preferences');
      }
    } catch (err) {
      console.error('Error locking preferences:', err);
      setError('Failed to lock tee preferences');
    } finally {
      setLockingPreferences(false);
    }
  };

  const getTeeEligibilityChip = (eligibilityInfo: PlayerTeeEligibilityInfo) => {
    if (!eligibilityInfo.current_age) {
      return <Chip label="Age Unknown" variant="outlined" size="small" />;
    }

    if (eligibilityInfo.eligible_for_yellow) {
      return <Chip label={`Age ${eligibilityInfo.current_age} - Yellow Eligible`} color="secondary" size="small" />;
    } else if (eligibilityInfo.eligible_for_white) {
      return <Chip label={`Age ${eligibilityInfo.current_age} - White Eligible`} color="primary" size="small" />;
    } else {
      const yearsToWhite = eligibilityInfo.years_until_white_tee;
      return <Chip label={`Age ${eligibilityInfo.current_age} - ${yearsToWhite}y to White`} variant="outlined" size="small" />;
    }
  };

  const getPreferenceDisplay = (pref: SeasonTeePreference) => {
    if (pref.use_age_adjusted_tee) {
      return (
        <Box>
          <Typography variant="body2" fontWeight="bold">
            {pref.preferred_tee_name} Tees
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Age-adjusted
          </Typography>
        </Box>
      );
    } else {
      return (
        <Box>
          <Typography variant="body2">
            Position-based
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Default tees
          </Typography>
        </Box>
      );
    }
  };

  return (
    <Card>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6">
            Player Tee Preference Management
          </Typography>
          
          <Box display="flex" gap={2} alignItems="center">
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Season</InputLabel>
              <Select
                value={selectedSeasonId}
                label="Season"
                onChange={(e) => setSelectedSeasonId(e.target.value)}
              >
                {seasons.map((season) => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active && '(Active)'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Button
              variant="contained"
              startIcon={<LockIcon />}
              onClick={handleLockPreferences}
              disabled={lockingPreferences || !selectedSeasonId}
              color="warning"
            >
              {lockingPreferences ? 'Locking...' : 'Lock All Preferences'}
            </Button>
          </Box>
        </Box>

        {/* Status Messages */}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        {/* Preferences Table */}
        {loading ? (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell>Age Eligibility</TableCell>
                  <TableCell>Current Preference</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {preferences.map((pref) => (
                  <TableRow key={pref.player_id}>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {pref.player_name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {getTeeEligibilityChip(pref.eligibility_info)}
                    </TableCell>
                    <TableCell>
                      {getPreferenceDisplay(pref)}
                    </TableCell>
                    <TableCell>
                      {pref.is_locked ? (
                        <Chip 
                          label="Locked" 
                          color="warning" 
                          size="small" 
                          icon={<LockIcon />}
                        />
                      ) : (
                        <Chip 
                          label="Unlocked" 
                          color="success" 
                          size="small" 
                          variant="outlined"
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        startIcon={<EditIcon />}
                        onClick={() => setEditingPlayer(pref.player_id)}
                      >
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {preferences.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography color="text.secondary">
                        No tee preferences found for this season
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* Edit Player Dialog */}
        <Dialog 
          open={!!editingPlayer} 
          onClose={() => setEditingPlayer(null)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>
            Edit Tee Preference - {preferences.find(p => p.player_id === editingPlayer)?.player_name}
          </DialogTitle>
          <DialogContent>
            {editingPlayer && (
              <PlayerTeePreferences
                playerId={editingPlayer}
                seasonId={selectedSeasonId}
                isAdminView={true}
                onPreferenceUpdated={() => {
                  setEditingPlayer(null);
                  loadPreferences();
                  setSuccess('Tee preference updated successfully');
                }}
              />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditingPlayer(null)}>
              Close
            </Button>
          </DialogActions>
        </Dialog>

        {/* Help Text */}
        <Box mt={2}>
          <Typography variant="body2" color="text.secondary">
            <strong>Tee Eligibility Rules:</strong> Players aged 60+ can use White tees, players aged 70+ can use Yellow tees. 
            Preferences are locked when the season starts and can only be changed by administrators.
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};
