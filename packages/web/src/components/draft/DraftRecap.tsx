import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  Chip,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  EmojiEvents as TrophyIcon,
  Schedule as ScheduleIcon,
  Person as PersonIcon,
  Star as StarIcon,
  Groups as GroupsIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { DraftService } from '@saps-golf/shared';

interface DraftRecapProps {
  draftId: string;
}

interface PickTimeline {
  round: number;
  pick_number: number;
  team_name: string;
  player_name: string;
  position_bucket: number;
  handicap_index: number;
  picked_at: string;
}

interface TeamSummary {
  team_name: string;
  picks_by_position: Record<number, { player_name: string; handicap_index: number }>;
  avg_handicap: number;
  total_picks: number;
  total_handicap: number;
}

export const DraftRecap: React.FC<DraftRecapProps> = ({ draftId }) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [draftInfo, setDraftInfo] = useState<any>(null);
  const [timeline, setTimeline] = useState<PickTimeline[]>([]);
  const [teamSummaries, setTeamSummaries] = useState<TeamSummary[]>([]);

  useEffect(() => {
    const loadRecap = async () => {
      if (!supabase) return;
      setLoading(true);

      try {
        const draftService = new DraftService(supabase);
        const result = await draftService.getDraftState(draftId, null);

        if (!result.success || !result.data) {
          throw new Error('Failed to load draft data');
        }

        const { draft, teams } = result.data;
        setDraftInfo(draft);

        // Build pick timeline
        const allPicks: PickTimeline[] = [];
        teams.forEach((team: any) => {
          team.picks.forEach((pick: any) => {
            if (pick.picked_at) {
              allPicks.push({
                round: pick.round_number,
                pick_number: pick.pick_number,
                team_name: team.name,
                player_name: pick.player_name || 'Unknown',
                position_bucket: pick.position_bucket,
                handicap_index: pick.handicap_index || 0,
                picked_at: pick.picked_at,
              });
            }
          });
        });

        // Sort by picked_at
        allPicks.sort((a, b) => new Date(a.picked_at).getTime() - new Date(b.picked_at).getTime());
        setTimeline(allPicks);

        // Build team summaries
        const summaries: TeamSummary[] = teams.map((team: any) => {
          const pickedPlayers = team.picks.filter((p: any) => p.picked_at);
          const picksByPosition: Record<number, { player_name: string; handicap_index: number }> = {};

          pickedPlayers.forEach((pick: any) => {
            picksByPosition[pick.position_bucket] = {
              player_name: pick.player_name || 'Unknown',
              handicap_index: pick.handicap_index || 0,
            };
          });

          const totalHandicap = pickedPlayers.reduce((sum: number, p: any) => sum + (p.handicap_index || 0), 0);
          const avgHandicap = pickedPlayers.length > 0 ? totalHandicap / pickedPlayers.length : 0;

          return {
            team_name: team.name,
            picks_by_position: picksByPosition,
            avg_handicap: avgHandicap,
            total_picks: pickedPlayers.length,
            total_handicap: totalHandicap,
          };
        });

        // Sort by avg handicap (lowest to highest = strongest team first)
        summaries.sort((a, b) => a.avg_handicap - b.avg_handicap);
        setTeamSummaries(summaries);
      } catch (err) {
        console.error('Error loading draft recap:', err);
      } finally {
        setLoading(false);
      }
    };

    loadRecap();
  }, [draftId, supabase]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!draftInfo) {
    return <Alert severity="error">Failed to load draft recap</Alert>;
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const getPositionLabel = (bucket: number) => {
    const labels = ['', 'Captain', '#2', '#3', '#4', '#5', '#6'];
    return labels[bucket] || `#${bucket}`;
  };

  const completedAt = timeline[timeline.length - 1]?.picked_at;

  return (
    <Box>
      {/* Celebration Banner */}
      <Paper
        sx={{
          p: 4,
          mb: 3,
          background: 'linear-gradient(135deg, #1b5e20 0%, #2e7d32 50%, #388e3c 100%)',
          color: 'white',
          textAlign: 'center',
          borderRadius: 3,
        }}
      >
        <TrophyIcon sx={{ fontSize: 64, mb: 1, opacity: 0.9 }} />
        <Typography variant="h4" fontWeight="bold" gutterBottom>
          Draft Complete!
        </Typography>
        <Typography variant="h6" sx={{ opacity: 0.9, mb: 2 }}>
          {draftInfo.team_count} teams • {timeline.length} picks made
        </Typography>
        {completedAt && (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
            <ScheduleIcon fontSize="small" sx={{ opacity: 0.8 }} />
            <Typography variant="body2" sx={{ opacity: 0.8 }}>
              Completed {formatDate(completedAt)}
            </Typography>
          </Box>
        )}
      </Paper>

      {/* Team Rosters */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <GroupsIcon color="primary" />
        <Typography variant="h6">Team Rosters</Typography>
      </Box>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {teamSummaries.map((team) => (
          <Grid item xs={12} md={6} lg={4} key={team.team_name}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" sx={{ mb: 1.5 }}>
                  {team.team_name}
                </Typography>
                <Divider sx={{ mb: 1 }} />
                {[1, 2, 3, 4, 5, 6].map((pos) => {
                  const pick = team.picks_by_position[pos];
                  const isCaptain = pos === 1;
                  return (
                    <Box key={pos} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.4 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {isCaptain && <StarIcon sx={{ fontSize: 14, color: 'warning.main' }} />}
                        <Typography variant="body2" color="text.secondary">
                          {getPositionLabel(pos)}:
                        </Typography>
                      </Box>
                      {pick ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Typography variant="body2" fontWeight={isCaptain ? 600 : 400}>
                            {pick.player_name}
                          </Typography>
                          <Chip label={pick.handicap_index.toFixed(1)} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.disabled">—</Typography>
                      )}
                    </Box>
                  );
                })}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Pick-by-Pick Timeline */}
      <Accordion>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ScheduleIcon fontSize="small" color="action" />
            <Typography variant="h6">Pick-by-Pick Timeline ({timeline.length} picks)</Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ p: 0 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'rgba(0,0,0,0.04)' }}>
                  <TableCell><strong>Round</strong></TableCell>
                  <TableCell><strong>Pick #</strong></TableCell>
                  <TableCell><strong>Team</strong></TableCell>
                  <TableCell><strong>Player</strong></TableCell>
                  <TableCell><strong>Position</strong></TableCell>
                  <TableCell align="right"><strong>Index</strong></TableCell>
                  <TableCell><strong>Time</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {timeline.map((pick, index) => (
                  <TableRow key={index} hover>
                    <TableCell>
                      <Chip label={`R${pick.round}`} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell>{pick.pick_number}</TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={500}>{pick.team_name}</Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <PersonIcon fontSize="small" color="action" />
                        {pick.player_name}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip label={getPositionLabel(pick.position_bucket)} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell align="right">{pick.handicap_index.toFixed(1)}</TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(pick.picked_at)}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};

export default DraftRecap;
