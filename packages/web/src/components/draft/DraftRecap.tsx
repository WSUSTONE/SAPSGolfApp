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
          };
        });

        // Sort by avg handicap (lowest to highest = strongest to weakest)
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

  return (
    <Box>
      {/* Draft Summary Header */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <TrophyIcon sx={{ fontSize: 40, color: 'success.main' }} />
          <Box>
            <Typography variant="h5" fontWeight="bold">
              Draft Completed
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {draftInfo.team_count} teams • {timeline.length} picks made
            </Typography>
          </Box>
        </Box>
        {draftInfo.draft_date && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
            <ScheduleIcon fontSize="small" color="action" />
            <Typography variant="body2" color="text.secondary">
              Completed on {formatDate(timeline[timeline.length - 1]?.picked_at || draftInfo.draft_date)}
            </Typography>
          </Box>
        )}
      </Paper>

      {/* Team Summaries */}
      <Typography variant="h6" sx={{ mb: 2 }}>
        Team Rosters
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {teamSummaries.map((team, index) => (
          <Grid item xs={12} md={6} lg={4} key={team.team_name}>
            <Card variant="outlined">
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Typography variant="h6" fontWeight="bold">
                    {team.team_name}
                  </Typography>
                  {index === 0 && <Chip label="Strongest Avg" color="success" size="small" />}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Avg Handicap: <strong>{team.avg_handicap.toFixed(1)}</strong>
                </Typography>
                <Divider sx={{ mb: 1 }} />
                {[1, 2, 3, 4, 5, 6].map((pos) => {
                  const pick = team.picks_by_position[pos];
                  return (
                    <Box key={pos} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                      <Typography variant="body2" color="text.secondary">
                        {getPositionLabel(pos)}:
                      </Typography>
                      {pick ? (
                        <Typography variant="body2">
                          {pick.player_name} ({pick.handicap_index.toFixed(1)})
                        </Typography>
                      ) : (
                        <Typography variant="body2" color="text.disabled">
                          —
                        </Typography>
                      )}
                    </Box>
                  );
                })}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Pick Timeline */}
      <Accordion>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h6">Pick-by-Pick Timeline ({timeline.length} picks)</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell><strong>Round</strong></TableCell>
                  <TableCell><strong>Pick #</strong></TableCell>
                  <TableCell><strong>Team</strong></TableCell>
                  <TableCell><strong>Player</strong></TableCell>
                  <TableCell><strong>Position</strong></TableCell>
                  <TableCell align="right"><strong>Handicap</strong></TableCell>
                  <TableCell><strong>Time</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {timeline.map((pick, index) => (
                  <TableRow key={index} hover>
                    <TableCell>{pick.round}</TableCell>
                    <TableCell>{pick.pick_number}</TableCell>
                    <TableCell>{pick.team_name}</TableCell>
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
