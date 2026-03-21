import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Paper, Button, Chip, Alert, Grid } from '@mui/material';
import { ArrowBack as BackIcon, CalendarToday as CalendarIcon, Schedule as ScheduleIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { DraftService } from '@saps-golf/shared';
import DraftBoard from '../../components/draft/DraftBoard';
import DraftRecap from '../../components/draft/DraftRecap';

export const DraftView: React.FC = () => {
  const { draftId } = useParams<{ draftId: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const [draft, setDraft] = useState<any>(null);
  const [draftStatePreview, setDraftStatePreview] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const playersByPosition = useMemo(() => {
    if (!draftStatePreview) return {} as Record<number, Array<{
      player_id: string;
      player_name: string;
      handicap_index?: number;
      source: 'team' | 'pool';
      team_name?: string;
    }>>;

    const grouped: Record<number, Array<{
      player_id: string;
      player_name: string;
      handicap_index?: number;
      source: 'team' | 'pool';
      team_name?: string;
    }>> = {};

    const seen = new Set<string>();

    (draftStatePreview.teams || []).forEach((team: any) => {
      (team.picks || []).forEach((pick: any) => {
        if (!pick?.player_id || seen.has(pick.player_id)) return;
        seen.add(pick.player_id);
        const position = pick.position_bucket;
        if (!grouped[position]) grouped[position] = [];
        grouped[position].push({
          player_id: pick.player_id,
          player_name: pick.player_name || 'Unknown',
          handicap_index: pick.handicap_index,
          source: 'team',
          team_name: team.name
        });
      });
    });

    (draftStatePreview.available_players || []).forEach((player: any) => {
      if (!player?.player_id || seen.has(player.player_id)) return;
      seen.add(player.player_id);
      const position = player.player_position || player.position_bucket;
      if (!grouped[position]) grouped[position] = [];
      grouped[position].push({
        player_id: player.player_id,
        player_name: player.player_name || 'Unknown',
        handicap_index: player.handicap_index,
        source: 'pool'
      });
    });

    const teams = draftStatePreview.teams || [];
    const teamCount = Number(draftStatePreview.draft?.team_count);
    const draftingTeams = Number.isFinite(teamCount) && teamCount > 0
      ? teams.slice(0, teamCount)
      : teams;
    const draftOrderIndex = new Map<string, number>(
      draftingTeams.map((team: any, index: number) => [team.id, index])
    );

    Object.entries(grouped).forEach(([positionKey, players]) => {
      const position = Number(positionKey);

      if (position === 1) {
        players.sort((a, b) => {
          if (a.source === 'team' && b.source === 'team') {
            const aOrder = draftOrderIndex.get(
              (draftStatePreview.teams || []).find((t: any) => t.name === a.team_name)?.id || ''
            );
            const bOrder = draftOrderIndex.get(
              (draftStatePreview.teams || []).find((t: any) => t.name === b.team_name)?.id || ''
            );

            if (aOrder != null && bOrder != null) return aOrder - bOrder;
            if (aOrder != null) return -1;
            if (bOrder != null) return 1;
            return a.player_name.localeCompare(b.player_name);
          }

          if (a.source === 'team') return -1;
          if (b.source === 'team') return 1;

          return (a.handicap_index ?? 0) - (b.handicap_index ?? 0);
        });
      } else {
        players.sort((a, b) => (a.handicap_index ?? 0) - (b.handicap_index ?? 0));
      }
    });

    return grouped;
  }, [draftStatePreview]);

  useEffect(() => {
    const loadDraft = async () => {
      if (!supabase || !draftId) return;

      try {
        const draftService = new DraftService(supabase);
        const result = await draftService.getDraftById(draftId);
        if (result.success && result.data) {
          setDraft(result.data);

          const previewStateResult = await draftService.getDraftState(draftId, null);
          if (previewStateResult.success && previewStateResult.data) {
            setDraftStatePreview(previewStateResult.data);
          }
        }
      } catch (error) {
        console.error('Error loading draft:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDraft();
  }, [supabase, draftId]);

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading draft...</Typography>
      </Box>
    );
  }

  if (!draft) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Draft not found</Typography>
        <Button onClick={() => navigate('/')} sx={{ mt: 2 }}>
          Back to Dashboard
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Button 
        startIcon={<BackIcon />} 
        onClick={() => navigate('/')}
        sx={{ mb: 2 }}
      >
        Back to Dashboard
      </Button>

      <Paper sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4">Draft Board</Typography>
          <Chip 
            label={draft.status.toUpperCase()} 
            color={draft.status === 'in_progress' ? 'warning' : 'success'}
          />
        </Box>

        {/* Draft Date Alert - Show if draft is scheduled but not started yet */}
        {draft.draft_date && draft.status !== 'completed' && (
          <Alert 
            severity={draft.status === 'in_progress' ? 'success' : 'info'} 
            icon={<CalendarIcon />}
            sx={{ mb: 3 }}
          >
            <Box>
              <Typography variant="subtitle1" fontWeight="bold">
                {draft.status === 'in_progress' ? '🔴 Draft In Progress!' : 'Draft Scheduled'}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                <ScheduleIcon fontSize="small" />
                <Typography variant="body2">
                  {new Date(draft.draft_date).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    timeZoneName: 'short'
                  })}
                </Typography>
              </Box>
              {draft.status === 'setup' && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  The draft will begin at the scheduled time. Check back closer to the date!
                </Typography>
              )}
            </Box>
          </Alert>
        )}

        {/* Interactive Draft Board (in progress) */}
        {draft.status === 'in_progress' && draftId && (
          <Box sx={{ mt: 3 }}>
            <DraftBoard 
              draftId={draftId} 
              onDraftComplete={() => {
                setDraft((prev: any) => prev ? { ...prev, status: 'completed' } : prev);
              }}
            />
          </Box>
        )}

        {/* Draft Recap (completed) */}
        {draft.status === 'completed' && draftId && (
          <Box sx={{ mt: 3 }}>
            <DraftRecap draftId={draftId} />
          </Box>
        )}

        {/* Scheduled Draft Info (scheduled status) */}
        {draft.status === 'scheduled' && (
          <Box sx={{ mt: 4 }}>
            <Alert severity="info">
              <Typography variant="subtitle1" fontWeight="bold">
                Draft Scheduled
              </Typography>
              <Typography variant="body2">
                The draft will begin at the scheduled time. An admin can start the draft early from the Seasons tab if needed.
              </Typography>
            </Alert>
          </Box>
        )}

        {draft.status === 'setup' && (
          <Box sx={{ mt: 4 }}>
            <Alert severity="info">
              <Typography variant="subtitle1" fontWeight="bold">
                Draft Not Started Yet
              </Typography>
              <Typography variant="body2">
                The draft will begin at the scheduled time. An admin can start the draft manually if needed.
              </Typography>
            </Alert>
          </Box>
        )}

        {(draft.status === 'scheduled' || draft.status === 'setup') && draftStatePreview && (
          <Box sx={{ mt: 4 }}>
            <Typography variant="h6" gutterBottom>
              Players by Position
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Pre-start preview of assigned and pooled players by position bucket.
            </Typography>

            <Grid container spacing={2}>
              {[1, 2, 3, 4, 5, 6].map((position) => {
                const players = playersByPosition[position] || [];
                return (
                  <Grid item xs={12} md={6} key={position}>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="subtitle1" fontWeight="bold">
                          Position {position}
                        </Typography>
                        <Chip size="small" label={`${players.length} players`} />
                      </Box>

                      {players.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" fontStyle="italic">
                          No players currently assigned to this position.
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                          {players.map((p, playerIndex) => (
                            <Box key={p.player_id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                              <Typography variant="body2">
                                {position === 1 ? `${playerIndex + 1}. ${p.player_name}` : p.player_name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                                {p.source === 'team' ? p.team_name : 'Draft Pool'} • Index {(p.handicap_index ?? 0).toFixed(1)}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default DraftView;
