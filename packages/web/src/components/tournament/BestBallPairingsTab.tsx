import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Button, Paper, Table, TableHead, TableBody,
  TableRow, TableCell, TableContainer, Chip, CircularProgress,
  Alert, Dialog, DialogTitle, DialogContent, DialogContentText,
  DialogActions, Tooltip, IconButton, TextField, MenuItem, Select,
  FormControl, InputLabel, Divider,
} from '@mui/material';
import {
  Shuffle as ShuffleIcon,
  SwapHoriz as SwapIcon,
  People as PeopleIcon,
  EmojiEvents as TrophyIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

interface TournamentPlayer {
  id: string;
  player_id: string;
  player_name: string;
  index_override: number | null;
  best_ball_team_id: number | null;
  tee_name: string | null;
}

interface BestBallTeam {
  team_num: number;
  players: TournamentPlayer[];
}

interface BestBallPairingsTabProps {
  tournamentId: string;
}

const BestBallPairingsTab: React.FC<BestBallPairingsTabProps> = ({ tournamentId }) => {
  const supabase = useSupabase();
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [overwrite, setOverwrite] = useState(false);

  // Drag-reassign state
  const [swapDialog, setSwapDialog] = useState<{ player: TournamentPlayer } | null>(null);
  const [swapTargetTeam, setSwapTargetTeam] = useState<number | ''>('');

  const fetchPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await (supabase as any)
        .from('tournament_players')
        .select(`
          id, player_id, index_override, best_ball_team_id, tee_id,
          player:players(name)
        `)
        .eq('tournament_id', tournamentId)
        .order('index_override', { ascending: true, nullsFirst: false });

      if (err) throw err;

      const rows = data ?? [];

      // Fetch tee names for any tee_ids present
      const teeIds = [...new Set(rows.map((r: any) => r.tee_id).filter(Boolean))];
      const teeMap: Record<string, string> = {};
      if (teeIds.length > 0) {
        const { data: teeRows } = await (supabase as any)
          .from('tees')
          .select('id, name')
          .in('id', teeIds);
        for (const t of (teeRows ?? [])) teeMap[t.id] = t.name;
      }

      setPlayers(rows.map((r: any) => ({
        id: r.id,
        player_id: r.player_id,
        player_name: r.player?.name ?? 'Unknown',
        index_override: r.index_override,
        best_ball_team_id: r.best_ball_team_id,
        tee_name: r.tee_id ? (teeMap[r.tee_id] ?? null) : null,
      })));
    } catch (e: any) {
      setError(e.message || 'Failed to load players');
    } finally {
      setLoading(false);
    }
  }, [tournamentId, supabase]);

  useEffect(() => { fetchPlayers(); }, [fetchPlayers]);

  const handleGeneratePairings = async () => {
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const { data, error: err } = await (supabase as any).rpc('admin_generate_best_ball_pairings', {
        p_tournament_id: tournamentId,
        p_round_id: null,
        p_overwrite: overwrite,
      });
      if (err) throw err;
      if (!data?.success) throw new Error(data?.error || 'Pairing failed');
      setSuccessMsg(`Generated ${data.teams_created} teams for ${data.players_paired} players`);
      setGenerateDialogOpen(false);
      await fetchPlayers();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSwapTeam = async () => {
    if (!swapDialog || swapTargetTeam === '') return;
    setSaving(true);
    setError(null);
    try {
      const { error: err } = await (supabase as any)
        .from('tournament_players')
        .update({ best_ball_team_id: swapTargetTeam === 0 ? null : swapTargetTeam })
        .eq('id', swapDialog.player.id);
      if (err) throw err;
      setSwapDialog(null);
      setSwapTargetTeam('');
      await fetchPlayers();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Group players into teams
  const teams: BestBallTeam[] = [];
  const unpaired: TournamentPlayer[] = [];
  const teamMap = new Map<number, TournamentPlayer[]>();

  for (const p of players) {
    if (p.best_ball_team_id == null) {
      unpaired.push(p);
    } else {
      if (!teamMap.has(p.best_ball_team_id)) teamMap.set(p.best_ball_team_id, []);
      teamMap.get(p.best_ball_team_id)!.push(p);
    }
  }
  teamMap.forEach((ps, num) => teams.push({ team_num: num, players: ps }));
  teams.sort((a, b) => a.team_num - b.team_num);

  const allTeamNums = teams.map(t => t.team_num);
  const maxTeamNum = allTeamNums.length > 0 ? Math.max(...allTeamNums) : 0;

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PeopleIcon color="primary" />
            Best Ball Pairings
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {players.length} players · {teams.length} teams · {unpaired.length} unpaired
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            startIcon={<ShuffleIcon />}
            onClick={() => { setOverwrite(false); setGenerateDialogOpen(true); }}
            disabled={saving || players.length < 2}
          >
            Auto-Generate Pairings
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Zipper pairing:</strong> Lowest index + highest index = Team 1, 2nd lowest + 2nd highest = Team 2, etc.
        Handicaps use <strong>85% of each player's index</strong> (USGA 2-man best ball rule).
      </Alert>

      {/* Team cards */}
      {teams.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 2, mb: 3 }}>
          {teams.map(team => (
            <Paper key={team.team_num} variant="outlined" sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <TrophyIcon fontSize="small" color="primary" />
                <Typography variant="subtitle2" fontWeight={700}>
                  Team {team.team_num}
                </Typography>
                {team.players.length === 1 && (
                  <Chip label="Solo" size="small" color="warning" />
                )}
              </Box>
              {team.players.map(p => (
                <Box key={p.player_id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 0.5 }}>
                  <Box>
                    <Typography variant="body2" fontWeight={600}>{p.player_name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Index: {p.index_override != null ? p.index_override.toFixed(1) : '—'}
                      {p.index_override != null && ` · Best ball HCP: ${Math.round(p.index_override * 0.85)}`}
                      {p.tee_name && ` · ${p.tee_name}`}
                    </Typography>
                  </Box>
                  <Tooltip title="Move to different team">
                    <IconButton
                      size="small"
                      onClick={() => { setSwapDialog({ player: p }); setSwapTargetTeam(''); }}
                      disabled={saving}
                    >
                      <SwapIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              ))}
            </Paper>
          ))}
        </Box>
      )}

      {/* Unpaired players */}
      {unpaired.length > 0 && (
        <>
          <Divider sx={{ my: 2 }} />
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Unpaired Players ({unpaired.length})
          </Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell>Index</TableCell>
                  <TableCell>Tee</TableCell>
                  <TableCell align="right">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {unpaired.map(p => (
                  <TableRow key={p.player_id}>
                    <TableCell>{p.player_name}</TableCell>
                    <TableCell>{p.index_override != null ? p.index_override.toFixed(1) : '—'}</TableCell>
                    <TableCell>{p.tee_name ?? '—'}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        startIcon={<SwapIcon />}
                        onClick={() => { setSwapDialog({ player: p }); setSwapTargetTeam(''); }}
                      >
                        Assign
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      {teams.length === 0 && unpaired.length === 0 && (
        <Alert severity="warning">No players found. Add players to the tournament roster first.</Alert>
      )}

      {/* Generate pairings dialog */}
      <Dialog open={generateDialogOpen} onClose={() => setGenerateDialogOpen(false)}>
        <DialogTitle>Auto-Generate Best Ball Pairings</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            This will zipper-sort players by handicap index and pair the lowest with the highest,
            2nd-lowest with 2nd-highest, and so on.
          </DialogContentText>
          {teams.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {teams.length} team{teams.length !== 1 ? 's' : ''} already exist.
              Choose whether to overwrite all pairings or only assign unpaired players.
            </Alert>
          )}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Button
              variant={!overwrite ? 'contained' : 'outlined'}
              onClick={() => setOverwrite(false)}
              size="small"
            >
              Only pair unpaired players
            </Button>
            <Button
              variant={overwrite ? 'contained' : 'outlined'}
              color="warning"
              onClick={() => setOverwrite(true)}
              size="small"
            >
              Overwrite all existing pairings
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGenerateDialogOpen(false)} disabled={saving}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} /> : <ShuffleIcon />}
            onClick={handleGeneratePairings}
            disabled={saving}
          >
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      {/* Move player dialog */}
      <Dialog open={!!swapDialog} onClose={() => { setSwapDialog(null); setSwapTargetTeam(''); }}>
        <DialogTitle>Move {swapDialog?.player.player_name}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Currently on {swapDialog?.player.best_ball_team_id != null
              ? `Team ${swapDialog.player.best_ball_team_id}`
              : 'no team'}. Select a new team:
          </DialogContentText>
          <FormControl fullWidth size="small">
            <InputLabel>Team</InputLabel>
            <Select
              value={swapTargetTeam}
              label="Team"
              onChange={(e) => setSwapTargetTeam(e.target.value as number)}
            >
              <MenuItem value={0}><em>Remove from team (unpair)</em></MenuItem>
              {allTeamNums.map(n => (
                <MenuItem key={n} value={n}>Team {n}</MenuItem>
              ))}
              <MenuItem value={maxTeamNum + 1}>New Team {maxTeamNum + 1}</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setSwapDialog(null); setSwapTargetTeam(''); }} disabled={saving}>Cancel</Button>
          <Button
            variant="contained"
            disabled={saving || swapTargetTeam === ''}
            startIcon={saving ? <CircularProgress size={16} /> : <SwapIcon />}
            onClick={handleSwapTeam}
          >
            Move
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BestBallPairingsTab;
