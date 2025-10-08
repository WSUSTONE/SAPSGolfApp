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
  tee_id: string;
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
  seasonId,
}) => {
  const serviceFactory = useServiceFactory();
  
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [tees, setTees] = useState<Tee[]>([]);
  const [error, setError] = useState<string>('');
  
  const [formData, setFormData] = useState<PlayerMatchFormData>({
    player_id: '',
    opponent_id: '',
    tee_id: '',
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
    // Auto-calculate handicaps when player, opponent, or tee changes
    if (formData.player_id && formData.tee_id) {
      calculateHandicaps();
    }
  }, [formData.player_id, formData.opponent_id, formData.tee_id]);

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
      
      console.log('Match course_id:', matchData.course_id);
      
      // Load players from the season
      const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('id, name, index')
        .eq('is_active', true)
        .order('name');
      
      if (playersError) throw playersError;
      setPlayers(playersData || []);
      
      console.log('Loaded players:', playersData?.length);
      
      // Load tees for the course using RPC function
      const { data: teesData, error: teesError } = await supabase
        .rpc('get_course_tees', { p_course_id: matchData.course_id });
      
      if (teesError) {
        console.error('Error loading tees:', teesError);
        throw teesError;
      }
      
      console.log('Loaded tees:', teesData);
      setTees(teesData || []);
      
      if (!teesData || teesData.length === 0) {
        setError('No tees found for this course. Please add tees to the course before creating player matches.');
      }
      
      // If editing, load existing player match data
      if (playerMatchId) {
        const { data: pmData, error: pmError } = await supabase
          .from('player_matches')
          .select('*')
          .eq('id', playerMatchId)
          .single();
        
        if (pmError) throw pmError;
        
        // Parse tee_time if it exists
        let teeTimeDate = null;
        if (pmData.tee_time) {
          const [hours, minutes] = pmData.tee_time.split(':').map(Number);
          teeTimeDate = new Date();
          teeTimeDate.setHours(hours, minutes, 0, 0);
        }
        
        setFormData({
          player_id: pmData.player_id,
          opponent_id: pmData.opponent_id || '',
          tee_id: pmData.tee_id || '',
          position: pmData.position || 1,
          tee_time: teeTimeDate,
          nine_played: pmData.nine_played || 'front',
          player_handicap: pmData.player_handicap,
          opponent_handicap: pmData.opponent_handicap,
        });
      }
    } catch (err) {
      console.error('Error loading data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const calculateHandicaps = () => {
    const player = players.find(p => p.id === formData.player_id);
    const opponent = players.find(p => p.id === formData.opponent_id);
    const tee = tees.find(t => t.id === formData.tee_id);
    
    if (!tee) return;
    
    // Get the correct rating, slope, and par based on which nine is being played
    const rating = formData.nine_played === 'front' ? tee.front_nine_rating : tee.back_nine_rating;
    const slope = formData.nine_played === 'front' ? tee.front_nine_slope : tee.back_nine_slope;
    const par = formData.nine_played === 'front' ? tee.par_front : tee.par_back;
    
    // Course Handicap = (Player Index × Slope / 113) + (Course Rating - Par)
    if (player) {
      const playerHcp = Math.round(
        (player.index * slope / 113.0) + (rating - par)
      );
      setFormData(prev => ({ ...prev, player_handicap: playerHcp }));
    }
    
    if (opponent) {
      const opponentHcp = Math.round(
        (opponent.index * slope / 113.0) + (rating - par)
      );
      setFormData(prev => ({ ...prev, opponent_handicap: opponentHcp }));
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setError('');
    
    try {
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
        tee_id: formData.tee_id,
        position: formData.position,
        tee_time: teeTimeString,
        nine_played: formData.nine_played,
        player_handicap: formData.player_handicap,
        opponent_handicap: formData.opponent_handicap,
        status: 'scheduled',
      };
      
      console.log('Saving player match data:', playerMatchData);
      console.log('Player match ID:', playerMatchId);
      
      // Use RPC function to bypass RLS issues
      const { data, error: rpcError } = await supabase
        .rpc('upsert_player_match', {
          p_id: playerMatchId || null,
          p_match_id: matchId,
          p_player_id: formData.player_id,
          p_opponent_id: formData.opponent_id || null,
          p_tee_id: formData.tee_id,
          p_position: formData.position,
          p_tee_time: teeTimeString,
          p_nine_played: formData.nine_played,
          p_player_handicap: formData.player_handicap,
          p_opponent_handicap: formData.opponent_handicap,
          p_status: 'scheduled'
        });
      
      console.log('RPC result:', { data, error: rpcError });
      
      if (rpcError) throw rpcError;
      
      onSave();
      onClose();
    } catch (err) {
      console.error('Error saving player match:', err);
      setError(err instanceof Error ? err.message : 'Failed to save player match');
    } finally {
      setLoading(false);
    }
  };

  const selectedPlayer = players.find(p => p.id === formData.player_id);
  const selectedOpponent = players.find(p => p.id === formData.opponent_id);
  const selectedTee = tees.find(t => t.id === formData.tee_id);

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
          
          {/* Tee Selection */}
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth required disabled={loading}>
              <InputLabel>Tee</InputLabel>
              <Select
                value={formData.tee_id}
                label="Tee"
                onChange={(e) => setFormData(prev => ({ ...prev, tee_id: e.target.value }))}
              >
                {tees.map(tee => (
                  <MenuItem key={tee.id} value={tee.id}>
                    {tee.name} ({tee.rating}/{tee.slope})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          
          {/* Nine Played */}
          <Grid item xs={12} sm={4}>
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
          {selectedTee && (
            <Grid item xs={12}>
              <Alert severity="info">
                <strong>{selectedTee.name} Tee ({formData.nine_played === 'front' ? 'Front' : 'Back'} Nine):</strong> Rating{' '}
                {formData.nine_played === 'front' ? selectedTee.front_nine_rating : selectedTee.back_nine_rating}, Slope{' '}
                {formData.nine_played === 'front' ? selectedTee.front_nine_slope : selectedTee.back_nine_slope}, Par{' '}
                {formData.nine_played === 'front' ? selectedTee.par_front : selectedTee.par_back}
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
          disabled={loading || !formData.player_id || !formData.tee_id}
        >
          {loading ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PlayerMatchEditor;
