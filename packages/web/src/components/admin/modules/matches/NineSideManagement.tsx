import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from '@mui/material';
import { SwapHoriz as SwapIcon, Refresh as RefreshIcon, Warning as WarningIcon } from '@mui/icons-material';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import { useAdmin } from '../../../../contexts/AdminContext';

interface NineSideSlot {
  match_id: string;
  nine_played: string;
  tee_time: string;
  week_number: number;
  match_date: string;
  course_name: string;
  home_team_name: string;
  away_team_name: string;
  tee_time_slot: string;
  players_at_slot: number;
  players: Array<{
    player_match_id: string;
    player_id: string;
    player_name: string;
    opponent_id: string;
    opponent_name: string;
    position: number;
    team_name: string;
    is_home: boolean;
    tee_time_preference?: string | null;
  }>;
}

interface SwapDialogProps {
  open: boolean;
  onClose: () => void;
  onSwap: (sourceNine: string, sourceTime: string, targetNine: string, targetTime: string) => void;
  availableSlots: NineSideSlot[];
  sourceSlot?: NineSideSlot;
}

const SwapDialog: React.FC<SwapDialogProps> = ({ open, onClose, onSwap, availableSlots, sourceSlot }) => {
  const [targetNine, setTargetNine] = useState<string>('');
  const [targetTime, setTargetTime] = useState<string>('');
  const [swapping, setSwapping] = useState(false);

  const handleSwap = async () => {
    if (!sourceSlot || !targetNine || !targetTime) return;
    
    setSwapping(true);
    try {
      await onSwap(sourceSlot.nine_played, sourceSlot.tee_time, targetNine, targetTime);
      onClose();
      setTargetNine('');
      setTargetTime('');
    } catch (error) {
      console.error('Swap failed:', error);
    } finally {
      setSwapping(false);
    }
  };

  // Filter available slots by nine and exclude source slot
  const filteredSlots = availableSlots.filter(
    slot => slot.nine_played === targetNine && 
    slot.tee_time_slot !== sourceSlot?.tee_time_slot
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Swap Player Groups</DialogTitle>
      <DialogContent>
        {sourceSlot && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>
              Moving from:
            </Typography>
            <Paper sx={{ p: 2, backgroundColor: 'grey.50' }}>
              <Typography variant="body1" fontWeight="bold">
                {sourceSlot.nine_played.toUpperCase()} - {sourceSlot.tee_time || 'No Time'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {sourceSlot.players_at_slot} players • {sourceSlot.course_name}
              </Typography>
            </Paper>
          </Box>
        )}

        <FormControl fullWidth sx={{ mb: 2 }}>
          <InputLabel>Target Nine</InputLabel>
          <Select
            value={targetNine}
            onChange={(e) => setTargetNine(e.target.value)}
            label="Target Nine"
          >
            <MenuItem value="front">Front Nine</MenuItem>
            <MenuItem value="back">Back Nine</MenuItem>
          </Select>
        </FormControl>

        <FormControl fullWidth sx={{ mb: 2 }}>
          <InputLabel>Target Tee Time</InputLabel>
          <Select
            value={targetTime}
            onChange={(e) => setTargetTime(e.target.value)}
            label="Target Tee Time"
            disabled={!targetNine || filteredSlots.length === 0}
          >
            {filteredSlots.map((slot) => (
              <MenuItem key={slot.tee_time_slot} value={slot.tee_time}>
                {slot.tee_time} ({slot.players_at_slot} players)
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {filteredSlots.length === 0 && targetNine && (
          <Alert severity="info">
            No available {targetNine} nine slots to swap to.
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={handleSwap}
          variant="contained"
          disabled={!targetNine || !targetTime || filteredSlots.length === 0 || swapping}
          startIcon={swapping ? <CircularProgress size={20} /> : <SwapIcon />}
        >
          {swapping ? 'Swapping...' : 'Swap Groups'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const NineSideManagement: React.FC = () => {
  const serviceFactory = useServiceFactory();
  const matchesService = serviceFactory.getMatchesService();
  const { supabase } = useSupabase();
  const { seasons } = useAdmin();
  const [slots, setSlots] = useState<NineSideSlot[]>([]);
  const [prefMap, setPrefMap] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(false);
  const [swapDialog, setSwapDialog] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<NineSideSlot | null>(null);
  const [weekNumber, setWeekNumber] = useState<number>(1);
  const [seasonId, setSeasonId] = useState<string>('');

  // Sync season from context
  useEffect(() => {
    if (seasons.length === 0) return;
    const activeSeason = seasons.find((s) => s.is_active) || seasons[0];
    if (activeSeason) setSeasonId(activeSeason.id);
  }, [seasons]);

  // Load slots
  const loadSlots = async () => {
    if (!seasonId) return;
    
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('nine_side_tee_time_view')
        .select('*')
        .eq('week_number', weekNumber)
        .order('nine_played', { ascending: true })
      .order('tee_time', { ascending: true });

      if (error) throw error;
      setSlots(data || []);

      if (data && data.length > 0) {
        const ids = [...new Set((data as NineSideSlot[]).flatMap((slot) => slot.players.map((p) => p.player_id)))];
        if (ids.length > 0) {
          const { data: playerData } = await (supabase as any).from('players').select('id, tee_time_preference').in('id', ids);
          if (playerData) {
            const map: Record<string, string | null> = {};
            for (const p of playerData) map[p.id] = p.tee_time_preference ?? null;
            setPrefMap(map);
          }
        }
      }
    } catch (error) {
      console.error('Failed to load nine-side slots:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots();
  }, [weekNumber, seasonId]);

  const handleSwap = async (sourceNine: string, sourceTime: string, targetNine: string, targetTime: string) => {
    try {
      const result = await matchesService.swapPlayerMatchGroups(
        sourceNine as 'front' | 'back',
        sourceTime,
        targetNine as 'front' | 'back',
        targetTime,
        weekNumber,
        seasonId
      );

      if (result.success) {
        await loadSlots(); // Refresh the data
        return;
      }

      throw new Error(result.error || 'Swap failed');
    } catch (error) {
      console.error('Swap failed:', error);
      throw error;
    }
  };

  const getTeeTimeConflict = (playerId: string, teeTime: string | null): string | null => {
    if (!teeTime) return null;
    const pref = prefMap[playerId];
    if (!pref || pref === 'dont_care' || pref === 'other') return null;
    const hhmm = teeTime.substring(0, 5);
    if (pref === 'before_4pm' && hhmm >= '16:00') return 'Prefers before 4 PM';
    if (pref === 'after_4pm' && hhmm < '16:00') return 'Prefers after 4 PM';
    return null;
  };

  // Group slots by nine for better organization
  const frontSlots = slots.filter(slot => slot.nine_played === 'front');
  const backSlots = slots.filter(slot => slot.nine_played === 'back');

  const renderSlotTable = (slotList: NineSideSlot[]) => (
    <TableContainer component={Paper} sx={{ mb: 3 }}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Tee Time</TableCell>
            <TableCell>Players</TableCell>
            <TableCell>Course</TableCell>
            <TableCell>Matches</TableCell>
            <TableCell>Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {slotList.map((slot) => (
            <TableRow key={slot.tee_time_slot}>
              <TableCell>
                <Typography variant="body2" fontWeight="bold">
                  {slot.tee_time || 'No Time'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {slot.match_date}
                </Typography>
              </TableCell>
              <TableCell>
                <Box display="flex" alignItems="center" gap={1}>
                  <Chip
                    label={slot.players_at_slot}
                    color={slot.players_at_slot === 4 ? 'success' : slot.players_at_slot > 4 ? 'warning' : 'error'}
                    size="small"
                  />
                  {slot.players.some((p) => getTeeTimeConflict(p.player_id, slot.tee_time)) && (
                    <Tooltip title={slot.players.filter((p) => getTeeTimeConflict(p.player_id, slot.tee_time)).map((p) => `${p.player_name}: ${getTeeTimeConflict(p.player_id, slot.tee_time)}`).join(', ')}>
                      <WarningIcon sx={{ fontSize: 16, color: 'warning.main' }} />
                    </Tooltip>
                  )}
                </Box>
              </TableCell>
              <TableCell>{slot.course_name}</TableCell>
              <TableCell>
                <Typography variant="body2">
                  {slot.home_team_name} vs {slot.away_team_name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Week {slot.week_number}
                </Typography>
              </TableCell>
              <TableCell>
                <Tooltip title="Swap this group with another time slot">
                  <IconButton
                    size="small"
                    onClick={() => {
                      setSelectedSlot(slot);
                      setSwapDialog(true);
                    }}
                  >
                    <SwapIcon />
                  </IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5">Nine-Side Tee Time Management</Typography>
        <Box display="flex" gap={2} alignItems="center">
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Week</InputLabel>
            <Select
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              label="Week"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((week) => (
                <MenuItem key={week} value={week}>Week {week}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadSlots}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          This view shows player matches grouped by nine (front/back) and tee time. 
          Use the swap button to exchange entire groups between time slots while maintaining the 4-player limit.
        </Typography>
      </Alert>

      {loading ? (
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
          <CircularProgress />
        </Box>
      ) : (
        <Box>
          <Accordion defaultExpanded>
            <AccordionSummary>
              <Typography variant="h6">Front Nine ({frontSlots.length} slots)</Typography>
            </AccordionSummary>
            <AccordionDetails>
              {frontSlots.length > 0 ? (
                renderSlotTable(frontSlots)
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                  No front nine slots found
                </Typography>
              )}
            </AccordionDetails>
          </Accordion>

          <Accordion>
            <AccordionSummary>
              <Typography variant="h6">Back Nine ({backSlots.length} slots)</Typography>
            </AccordionSummary>
            <AccordionDetails>
              {backSlots.length > 0 ? (
                renderSlotTable(backSlots)
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                  No back nine slots found
                </Typography>
              )}
            </AccordionDetails>
          </Accordion>
        </Box>
      )}

      <SwapDialog
        open={swapDialog}
        onClose={() => {
          setSwapDialog(false);
          setSelectedSlot(null);
        }}
        onSwap={handleSwap}
        availableSlots={slots}
        sourceSlot={selectedSlot || undefined}
      />
    </Box>
  );
};

export default NineSideManagement;
