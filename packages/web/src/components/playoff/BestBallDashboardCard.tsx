import { useState, useEffect } from 'react';
import { Paper, Box, Typography, Button, Chip, Stack, Divider } from '@mui/material';
import { SportsGolf as GolfIcon, Scoreboard as ScoreboardIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../../contexts/SupabaseContext';

type BBMatchup = { match_id: string; player_match_id: string; week: number; status: string; my_team_name: string; opponent_team_name: string };

// Dashboard entry for a player's non-playoff best-ball matchup(s). Appears only
// when the signed-in player is in one, and links straight to the scorecard.
const BestBallDashboardCard = () => {
  const supabase = useSupabase();
  const navigate = useNavigate();
  const [matchups, setMatchups] = useState<BBMatchup[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await (supabase as any).rpc('get_player_best_ball_matchups');
        if (active && data?.exists) setMatchups(Array.isArray(data.matchups) ? data.matchups : []);
      } catch { /* ignore */ }
    })();
    return () => { active = false; };
  }, [supabase]);

  if (matchups.length === 0) return null;

  return (
    <Paper sx={{ p: 3, mb: { xs: 1.5, sm: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <GolfIcon color="primary" />
        <Typography variant="h6">Best Ball</Typography>
        <Chip size="small" label="Playoff weeks" variant="outlined" sx={{ ml: 'auto' }} />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        2-man net best ball — enter your group's gross scores; net counts the pair's best.
      </Typography>
      <Stack divider={<Divider flexItem />} spacing={1}>
        {matchups.map((m) => (
          <Box key={m.match_id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" fontWeight={700} noWrap>
                {m.my_team_name} <Typography component="span" color="text.secondary">vs</Typography> {m.opponent_team_name}
              </Typography>
              <Typography variant="caption" color="text.secondary">Week {m.week}</Typography>
            </Box>
            <Button
              size="small"
              variant="contained"
              startIcon={<ScoreboardIcon fontSize="small" />}
              onClick={() => navigate(`/matchDetails/${m.player_match_id}/scorecard`)}
              sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Scorecard
            </Button>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
};

export default BestBallDashboardCard;
