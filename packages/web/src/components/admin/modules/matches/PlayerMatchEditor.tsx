import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Typography,
  Alert,
  Autocomplete,
} from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useDebugLogger } from '../../../../contexts/DebugLoggingContext';

interface PlayerMatchEditorProps {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  matchId: string;
  playerMatchId?: string | null; // null for create, string for edit
  seasonId: string;
}

interface Player {
  id: string;
  name: string;
  index: number;
}

interface Tee {
  id: string;
  name: string;
  rating: number;
  slope: number;
  par_total: number;
  front_nine_rating: number;
  front_nine_slope: number;
  back_nine_rating: number;
  back_nine_slope: number;
  par_front: number;
  par_back: number;
}

interface PlayerMatchFormData {
  player_id: string;
  opponent_id: string;
  player_tee_id: string;
  opponent_tee_id: string;
  position: number;
  tee_time: Date | null;
  nine_played: 'front' | 'back';
  player_handicap?: number;
  opponent_handicap?: number;
}

const PlayerMatchEditor: React.FC<PlayerMatchEditorProps> = ({
  open,
  onClose,
  onSave,
  matchId,
  playerMatchId,
  seasonId: _seasonId,
}) => {
  const serviceFactory = useServiceFactory();
  const logger = useDebugLogger('matches', 'PlayerMatchEditor');
  
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [tees, setTees] = useState<Tee[]>([]);
  const [error, setError] = useState<string>('');
  
  const [formData, setFormData] = useState<PlayerMatchFormData>({
    player_id: '',
    opponent_id: '',
    player_tee_id: '',
    opponent_tee_id: '',
    position: 1,
    tee_time: null,
    nine_played: 'front',
  });

  useEffect(() => {
    if (open) {
      loadInitialData();
    }
  }, [open, matchId, playerMatchId]);

  useEffect(() => {
    // Auto-calculate handicaps when player, opponent, or tees change
    if (formData.player_id && (formData.player_tee_id || formData.opponent_tee_id)) {
      calculateHandicaps();
    }
  }, [formData.player_id, formData.opponent_id, formData.player_tee_id, formData.opponent_tee_id]);

  const loadInitialData = async () => {
    setLoading(true);
    setError('');
    
    try {
      const adminService = await serviceFactory.getAdminService();
      const supabase = adminService.supabase;
      
      // Get match details to find course_id
      const { data: matchData, error: matchError } = await supabase
        .from('matches')
        .select('course_id')
        .eq('id', matchId)
        .single();
      
      if (matchError) throw matchError;
      
      logger('Loaded match course', matchData.course_id);
      
      // Load players from the season
      const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('id, name, index')
        .eq('is_active', true)
        .order('name');
      
      if (playersError) throw playersError;
      setPlayers(playersData || []);
      
      logger('Loaded players count', playersData?.length ?? 0);
      
      // Load tees for the course using RPC function
      const { data: teesData, error: teesError } = await supabase
        .rpc('get_course_tees', { p_course_id: matchData.course_id });
      
      if (teesError) {
        logger('Error loading tees', teesError);
        throw teesError;
      }
      
      logger('Loaded tees', teesData);
      setTees(teesData || []);
      
      if (!teesData || teesData.length === 0) {
        setError('No tees found for this course. Please add tees to the course before creating player matches.');
      }
      
      // If editing, load existing player match data AFTER players and tees are loaded
      if (playerMatchId) {
        const { data: pmData, error: pmError } = await supabase
          .from('player_matches')
          .select('*')
          .eq('id', playerMatchId)
          .single();
        
        if (pmError) throw pmError;
        
        logger('Loaded player match data', pmData);
        logger('Available players when setting form', playersData?.map((p: Player) => ({ id: p.id, name: p.name })));
        
        // Parse tee_time if it exists.
        // Stored value may be a full datetime ('2026-02-18 08:00:00') or just time ('08:00:00').
        let teeTimeDate = null;
        if (pmData.tee_time) {
          const raw: string = pmData.tee_time;
          const timePart = raw.includes('T')
            ? raw.split('T')[1]
            : raw.includes(' ')
              ? raw.split(' ')[1]
              : raw;
          const [hours, minutes] = timePart.split(':').map(Number);
          if (!isNaN(hours) && !isNaN(minutes)) {
            teeTimeDate = new Date();
            teeTimeDate.setHours(hours, minutes, 0, 0);
          }
        }
        
        setFormData({
          player_id: pmData.player_id,
          opponent_id: pmData.opponent_id || '',
          player_tee_id: pmData.player_tee_id || '',
          opponent_tee_id: pmData.opponent_tee_id || '',
          position: pmData.position || 1,
          tee_time: teeTimeDate,
          nine_played: pmData.nine_played || 'front',
          player_handicap: pmData.player_handicap,
          opponent_handicap: pmData.opponent_handicap,
        });
        
        logger('Set form data with opponent_id', pmData.opponent_id);
        
        // Verify the opponent exists in the players list
        const opponentExists = playersData?.find((p: Player) => p.id === pmData.opponent_id);
        logger('Opponent exists in players list', opponentExists);
        
        // Force recalculate handicaps after setting form data
        setTimeout(() => {
          logger('Triggering handicap recalculation');
          calculateHandicaps();
        }, 100);
      }
    } catch (err) {
      logger('Error loading data', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const calculateHandicaps = () => {
    logger('=== Calculating Handicaps ===');
    logger('Form data', {
      player_id: formData.player_id,
      opponent_id: formData.opponent_id,
      player_tee_id: formData.player_tee_id,
      opponent_tee_id: formData.opponent_tee_id,
      nine_played: formData.nine_played
    });
    
    const player = players.find(p => p.id === formData.player_id);
    const opponent = players.find(p => p.id === formData.opponent_id);
    const playerTee = tees.find(t => t.id === formData.player_tee_id);
    // Use opponent tee if specified, otherwise fall back to player tee
    const opponentTee = tees.find(t => t.id === formData.opponent_tee_id) || playerTee;
    
    logger('Found players', { player: player?.name, opponent: opponent?.name });
    logger('Found tees', { playerTee: playerTee?.name, opponentTee: opponentTee?.name });
    
    // Calculate player handicap if player and player tee are selected
    if (player && playerTee) {
      const rating = formData.nine_played === 'front' ? playerTee.front_nine_rating : playerTee.back_nine_rating;
      const slope = formData.nine_played === 'front' ? playerTee.front_nine_slope : playerTee.back_nine_slope;
      const par = formData.nine_played === 'front' ? playerTee.par_front : playerTee.par_back;
      
      const playerHcp = Math.round(
        (player.index * slope / 113.0) + (rating - par)
      );
      logger('Player handicap calculation', { index: player.index, slope, rating, par, result: playerHcp });
      setFormData(prev => ({ ...prev, player_handicap: playerHcp }));
    } else {
      logger('Cannot calculate player handicap - missing player or tee');
    }
    
    // Calculate opponent handicap if opponent and opponent tee are available
    if (opponent && opponentTee) {
      const rating = formData.nine_played === 'front' ? opponentTee.front_nine_rating : opponentTee.back_nine_rating;
      const slope = formData.nine_played === 'front' ? opponentTee.front_nine_slope : opponentTee.back_nine_slope;
      const par = formData.nine_played === 'front' ? opponentTee.par_front : opponentTee.par_back;
      
      const opponentHcp = Math.round(
        (opponent.index * slope / 113.0) + (rating - par)
      );
      logger('Opponent handicap calculation', { index: opponent.index, slope, rating, par, result: opponentHcp });
      setFormData(prev => ({ ...prev, opponent_handicap: opponentHcp }));
    } else {
      logger('Cannot calculate opponent handicap - missing opponent or tee');
    }
    logger('=== End Handicap Calculation ===');
  };

  const handleSave = async () => {
    setLoading(true);
    setError('');
    
    try {
      // Force recalculate handicaps before saving
      logger('Recalculating handicaps before save');
      calculateHandicaps();
      
      // Wait a moment for state to update
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const adminService = await serviceFactory.getAdminService();
      const supabase = adminService.supabase;
      
      // Format tee_time
      let teeTimeString = null;
      if (formData.tee_time) {
        const hours = String(formData.tee_time.getHours()).padStart(2, '0');
        const minutes = String(formData.tee_time.getMinutes()).padStart(2, '0');
        teeTimeString = `${hours}:${minutes}:00`;
      }
      
      const playerMatchData = {
        match_id: matchId,
        player_id: formData.player_id,
        opponent_id: formData.opponent_id || null,
        player_tee_id: formData.player_tee_id,
        opponent_tee_id: formData.opponent_tee_id,
        position: formData.position,
        tee_time: teeTimeString,
        nine_played: formData.nine_played,
        player_handicap: formData.player_handicap,
        opponent_handicap: formData.opponent_handicap,
        status: 'scheduled',
      };
      
      logger('Saving player match data', playerMatchData);
      logger('Player match ID', playerMatchId);
      
      // Use RPC function to bypass RLS issues
      const { data, error: rpcError } = await supabase
        .rpc('upsert_player_match', {
          p_id: playerMatchId || null,
          p_match_id: matchId,
          p_player_id: formData.player_id,
          p_opponent_id: formData.opponent_id || null,
          p_player_tee_id: formData.player_tee_id,
          p_opponent_tee_id: formData.opponent_tee_id || formData.player_tee_id, // Use player tee if opponent tee not specified
          p_position: formData.position,
          p_tee_time: teeTimeString,
          p_nine_played: formData.nine_played,
          p_player_handicap: formData.player_handicap,
          p_opponent_handicap: formData.opponent_handicap,
          p_status: 'scheduled'
        });
      
      logger('RPC result', { data, error: rpcError });
      
      if (rpcError) throw rpcError;
      
      onSave();
      onClose();
    } catch (err) {
      logger('Error saving player match', err);
      setError(err instanceof Error ? err.message : 'Failed to save player match');
    } finally {
      setLoading(false);
    }
  };

  const selectedPlayer = players.find(p => p.id === formData.player_id);
  const selectedOpponent = players.find(p => p.id === formData.opponent_id);
  const selectedPlayerTee = tees.find(t => t.id === formData.player_tee_id);
  const selectedOpponentTee = tees.find(t => t.id === formData.opponent_tee_id);

  // Debug logging
  logger('Form data opponent_id', formData.opponent_id);
  logger('Players loaded', players.length);
  logger('Selected opponent', selectedOpponent);
  logger('All players', players.map((p: Player) => ({ id: p.id, name: p.name })));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {playerMatchId ? 'Edit Player Match' : 'Create Player Match'}
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        
        <Grid container spacing={2} sx={{ mt: 1 }}>
          {/* Player Selection */}
          <Grid item xs={12} sm={6}>
            <Autocomplete
              options={players}
              getOptionLabel={(option) => `${option.name} (${option.index})`}
              value={selectedPlayer || null}
              onChange={(_, newValue) => {
                setFormData(prev => ({ ...prev, player_id: newValue?.id || '' }));
              }}
              renderInput={(params) => (
                <TextField {...params} label="Player *" required />
              )}
              disabled={loading}
            />
          </Grid>
          
          {/* Opponent Selection */}
          <Grid item xs={12} sm={6}>
            <Autocomplete
              options={players.filter(p => p.id !== formData.player_id)}
              getOptionLabel={(option) => `${option.name} (${option.index})`}
              value={selectedOpponent || null}
              onChange={(_, newValue) => {
                setFormData(prev => ({ ...prev, opponent_id: newValue?.id || '' }));
              }}
              renderInput={(params) => (
                <TextField {...params} label="Opponent" />
              )}
              disabled={loading}
            />
          </Grid>
          
          {/* Position */}
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              type="number"
              label="Position *"
              value={formData.position}
              onChange={(e) => setFormData(prev => ({ ...prev, position: parseInt(e.target.value) || 1 }))}
              inputProps={{ min: 1, max: 6 }}
              required
              disabled={loading}
            />
          </Grid>
          
          {/* Player Tee Selection */}
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth required disabled={loading}>
              <InputLabel>Player Tee</InputLabel>
              <Select
                value={formData.player_tee_id}
                label="Player Tee"
                onChange={(e) => setFormData(prev => ({ ...prev, player_tee_id: e.target.value }))}
              >
                {tees.map(tee => (
                  <MenuItem key={tee.id} value={tee.id}>
                    {tee.name} ({tee.rating}/{tee.slope})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          
          {/* Opponent Tee Selection */}
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth disabled={loading || !formData.opponent_id}>
              <InputLabel>Opponent Tee</InputLabel>
              <Select
                value={formData.opponent_tee_id}
                label="Opponent Tee"
                onChange={(e) => setFormData(prev => ({ ...prev, opponent_tee_id: e.target.value }))}
              >
                <MenuItem value="">
                  <em>Same as Player</em>
                </MenuItem>
                {tees.map(tee => (
                  <MenuItem key={tee.id} value={tee.id}>
                    {tee.name} ({tee.rating}/{tee.slope})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          
          {/* Nine Played */}
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth required disabled={loading}>
              <InputLabel>Nine Played</InputLabel>
              <Select
                value={formData.nine_played}
                label="Nine Played"
                onChange={(e) => setFormData(prev => ({ ...prev, nine_played: e.target.value as 'front' | 'back' }))}
              >
                <MenuItem value="front">Front Nine</MenuItem>
                <MenuItem value="back">Back Nine</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          
          {/* Tee Time */}
          <Grid item xs={12} sm={6}>
            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <TimePicker
                label="Tee Time"
                value={formData.tee_time}
                onChange={(newValue) => setFormData(prev => ({ ...prev, tee_time: newValue }))}
                disabled={loading}
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />
            </LocalizationProvider>
          </Grid>
          
          {/* Calculated Handicaps */}
          <Grid item xs={12} sm={6}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Calculated Course Handicaps:
            </Typography>
            <Typography variant="body2">
              Player: {formData.player_handicap ?? '-'} | Opponent: {formData.opponent_handicap ?? '-'}
            </Typography>
          </Grid>
          
          {/* Tee Info */}
          {(selectedPlayerTee || selectedOpponentTee) && (
            <Grid item xs={12}>
              <Alert severity="info">
                <Typography variant="body2" component="div">
                  <strong>Tee Information ({formData.nine_played === 'front' ? 'Front' : 'Back'} Nine):</strong>
                </Typography>
                {selectedPlayerTee && (
                  <Typography variant="body2" component="div" sx={{ mt: 1 }}>
                    <strong>Player - {selectedPlayerTee.name}:</strong> Rating{' '}
                    {formData.nine_played === 'front' ? selectedPlayerTee.front_nine_rating : selectedPlayerTee.back_nine_rating}, Slope{' '}
                    {formData.nine_played === 'front' ? selectedPlayerTee.front_nine_slope : selectedPlayerTee.back_nine_slope}, Par{' '}
                    {formData.nine_played === 'front' ? selectedPlayerTee.par_front : selectedPlayerTee.par_back}
                  </Typography>
                )}
                {selectedOpponentTee && selectedOpponentTee.id !== selectedPlayerTee?.id && (
                  <Typography variant="body2" component="div" sx={{ mt: 1 }}>
                    <strong>Opponent - {selectedOpponentTee.name}:</strong> Rating{' '}
                    {formData.nine_played === 'front' ? selectedOpponentTee.front_nine_rating : selectedOpponentTee.back_nine_rating}, Slope{' '}
                    {formData.nine_played === 'front' ? selectedOpponentTee.front_nine_slope : selectedOpponentTee.back_nine_slope}, Par{' '}
                    {formData.nine_played === 'front' ? selectedOpponentTee.par_front : selectedOpponentTee.par_back}
                  </Typography>
                )}
                {!selectedOpponentTee && selectedPlayerTee && formData.opponent_id && (
                  <Typography variant="body2" component="div" sx={{ mt: 1 }}>
                    <em>Opponent will use same tee as player</em>
                  </Typography>
                )}
              </Alert>
            </Grid>
          )}
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button 
          onClick={handleSave} 
          variant="contained" 
          disabled={loading || !formData.player_id || !formData.player_tee_id}
        >
          {loading ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PlayerMatchEditor;
