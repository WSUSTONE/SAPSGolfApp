import React, { useState, useEffect } from 'react';
import { Paper, Typography, Box, Button, Chip } from '@mui/material';
import { Gavel as DraftIcon, CalendarToday as CalendarIcon, EmojiEvents as TrophyIcon, Timer as TimerIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

interface DraftCardProps {
  draft: {
    id: string;
    season_id: string;
    season_name: string;
    draft_date?: string;
    status: string;
    current_round: number;
    team_count: number;
  };
  playerInDraft: boolean;
  isPlayersTurn?: boolean;
  playerTeamName?: string;
}

export const DraftCard: React.FC<DraftCardProps> = ({ 
  draft, 
  playerInDraft, 
  isPlayersTurn,
  playerTeamName 
}) => {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState<string>('');

  // Calculate countdown
  useEffect(() => {
    if (!draft.draft_date || draft.status === 'completed') return;

    const updateCountdown = () => {
      const now = new Date().getTime();
      const draftTime = new Date(draft.draft_date!).getTime();
      const distance = draftTime - now;

      if (distance < 0) {
        setCountdown('Draft has started!');
        return;
      }

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      let countdownText = '';
      if (days > 0) {
        countdownText = `${days}d ${hours}h ${minutes}m`;
      } else if (hours > 0) {
        countdownText = `${hours}h ${minutes}m ${seconds}s`;
      } else if (minutes > 0) {
        countdownText = `${minutes}m ${seconds}s`;
      } else {
        countdownText = `${seconds}s`;
      }

      setCountdown(countdownText);
    };

    // Update immediately and then every second
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [draft.draft_date, draft.status]);

  const formatDraftDate = (dateString?: string) => {
    if (!dateString) return 'Date TBD';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'setup': return 'info';
      case 'in_progress': return 'warning';
      case 'completed': return 'success';
      default: return 'default';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'setup': return 'Scheduled';
      case 'in_progress': return 'In Progress';
      case 'completed': return 'Completed';
      default: return status;
    }
  };

  // Summary layout for completed drafts
  if (draft.status === 'completed') {
    return (
      <Paper
        sx={{
          p: 3,
          background: 'linear-gradient(135deg, #1b5e20 0%, #2e7d32 50%, #388e3c 100%)',
          color: 'white',
          borderRadius: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <TrophyIcon sx={{ fontSize: 28 }} />
            <Box>
              <Typography variant="h6" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
                {draft.season_name} Draft Complete
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.85 }}>
                {draft.team_count} teams • {draft.current_round > 1 ? `${draft.current_round} rounds` : '6 rounds'}
              </Typography>
            </Box>
          </Box>
          <Chip label="Complete" color="success" size="small" sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', borderColor: 'rgba(255,255,255,0.4)', border: '1px solid' }} />
        </Box>

        {playerInDraft && playerTeamName && (
          <Box
            sx={{
              p: 1.5,
              mb: 1.5,
              bgcolor: 'rgba(255,255,255,0.15)',
              borderRadius: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
            }}
          >
            <TrophyIcon sx={{ fontSize: 18, opacity: 0.9 }} />
            <Typography variant="body2" fontWeight="bold">
              You were drafted to {playerTeamName}
            </Typography>
          </Box>
        )}

        {!playerInDraft && (
          <Typography variant="body2" sx={{ opacity: 0.8, mb: 1.5 }}>
            You were not in this draft.
          </Typography>
        )}

        <Button
          variant="outlined"
          size="small"
          fullWidth
          onClick={() => navigate(`/admin/draft/${draft.id}`)}
          sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.6)', '&:hover': { borderColor: 'white', bgcolor: 'rgba(255,255,255,0.1)' } }}
        >
          View Draft Results
        </Button>
      </Paper>
    );
  }

  // Full layout for active/upcoming drafts
  return (
    <Paper 
      sx={{ 
        p: 3, 
        background: draft.status === 'in_progress' 
          ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' 
          : undefined,
        color: draft.status === 'in_progress' ? 'white' : undefined
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <DraftIcon sx={{ fontSize: 32 }} />
          <Typography variant="h6">
            {draft.season_name} Draft
          </Typography>
        </Box>
        <Chip 
          label={getStatusLabel(draft.status)} 
          color={getStatusColor(draft.status)}
          size="small"
        />
      </Box>

      {/* Draft Date */}
      {draft.draft_date && (
        <Box sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <CalendarIcon fontSize="small" />
            <Typography variant="body2">
              {formatDraftDate(draft.draft_date)}
            </Typography>
          </Box>
          
          {/* Countdown Timer */}
          {draft.status !== 'completed' && countdown && (
            <Box 
              sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 1,
                p: 1.5,
                bgcolor: draft.status === 'in_progress' 
                  ? 'rgba(255, 255, 255, 0.2)' 
                  : 'rgba(33, 150, 243, 0.1)',
                borderRadius: 1,
                border: '1px solid',
                borderColor: draft.status === 'in_progress'
                  ? 'rgba(255, 255, 255, 0.3)'
                  : 'primary.main'
              }}
            >
              <TimerIcon fontSize="small" />
              <Box>
                <Typography variant="caption" display="block" sx={{ lineHeight: 1.2, fontWeight: 'bold' }}>
                  {draft.status === 'in_progress' ? 'Draft Started' : 'Starts In'}
                </Typography>
                <Typography variant="h6" sx={{ lineHeight: 1.2, fontWeight: 'bold' }}>
                  {countdown}
                </Typography>
              </Box>
            </Box>
          )}
        </Box>
      )}

      {/* Draft Details */}
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" sx={{ mb: 0.5 }}>
          {draft.team_count} Teams • Round {draft.current_round} of 6
        </Typography>
        
        {playerInDraft && playerTeamName && (
          <Box sx={{ mt: 1, p: 1.5, bgcolor: 'rgba(255, 255, 255, 0.1)', borderRadius: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <TrophyIcon fontSize="small" />
              <Typography variant="body2" fontWeight="bold">
                You're on {playerTeamName}!
              </Typography>
            </Box>
            {isPlayersTurn && draft.status === 'in_progress' && (
              <Chip 
                label="🔥 Your Team's Turn to Pick!" 
                color="error" 
                size="small"
                sx={{ mt: 0.5 }}
              />
            )}
          </Box>
        )}

        {!playerInDraft && draft.status !== 'completed' && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontStyle: 'italic' }}>
            You're not participating in this draft
          </Typography>
        )}
      </Box>

      {/* Action Button */}
      {draft.status !== 'setup' && (
        <Button
          variant={draft.status === 'in_progress' ? 'contained' : 'outlined'}
          color={draft.status === 'in_progress' ? 'secondary' : 'primary'}
          fullWidth
          onClick={() => navigate(`/admin/draft/${draft.id}`)}
          sx={{
            color: draft.status === 'in_progress' ? 'white' : undefined,
            borderColor: draft.status === 'in_progress' ? 'white' : undefined
          }}
        >
          {draft.status === 'in_progress' ? 'View Live Draft' : 'View Draft Results'}
        </Button>
      )}
    </Paper>
  );
};
