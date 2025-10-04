import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Paper, Button, Grid, Chip, Alert } from '@mui/material';
import { ArrowBack as BackIcon, CalendarToday as CalendarIcon, Schedule as ScheduleIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { DraftService } from '@saps-golf/shared';
import DraftBoard from '../../components/draft/DraftBoard';

export const DraftView: React.FC = () => {
  const { draftId } = useParams<{ draftId: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const [draft, setDraft] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDraft = async () => {
      if (!supabase || !draftId) return;

      try {
        const draftService = new DraftService(supabase);
        const result = await draftService.getDraftById(draftId);
        if (result.success && result.data) {
          setDraft(result.data);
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
        <Button onClick={() => navigate('/dashboard')} sx={{ mt: 2 }}>
          Back to Dashboard
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Button 
        startIcon={<BackIcon />} 
        onClick={() => navigate('/dashboard')}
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

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Paper sx={{ p: 2, bgcolor: 'primary.light' }}>
              <Typography variant="body2" color="white">Teams</Typography>
              <Typography variant="h5" color="white">{draft.team_count}</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper sx={{ p: 2, bgcolor: 'secondary.light' }}>
              <Typography variant="body2" color="white">Current Round</Typography>
              <Typography variant="h5" color="white">{draft.current_round} of 6</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper sx={{ p: 2, bgcolor: 'info.light' }}>
              <Typography variant="body2" color="white">Direction</Typography>
              <Typography variant="h5" color="white">{draft.snake_direction}</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper sx={{ p: 2, bgcolor: 'success.light' }}>
              <Typography variant="h5" color="white">{draft.current_pick_index + 1}</Typography>
            </Paper>
          </Grid>
        </Grid>

        {/* Interactive Draft Board */}
        {draft.status !== 'setup' && draftId && (
          <Box sx={{ mt: 3 }}>
            <DraftBoard 
              draftId={draftId} 
              onDraftComplete={() => {
                // Reload draft data when complete
                const loadDraft = async () => {
                  if (!supabase || !draftId) return;
                  const draftService = new DraftService(supabase);
                  const result = await draftService.getDraftById(draftId);
                  if (result.success && result.data) {
                    setDraft(result.data);
                  }
                };
                loadDraft();
              }}
            />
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
      </Paper>
    </Box>
  );
};

export default DraftView;
