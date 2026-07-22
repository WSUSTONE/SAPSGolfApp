import React, { useState, useEffect } from 'react';
import { Paper, Typography, Box, Button, Chip, IconButton } from '@mui/material';
import { Gavel as DraftIcon, CalendarToday as CalendarIcon, EmojiEvents as TrophyIcon, Timer as TimerIcon, Close as CloseIcon } from '@mui/icons-material';

// Normalized status shared by league and tournament drafts. Tournament drafts
// (status 'active'/'complete') are mapped to this vocabulary by the caller so a
// single card renders both identically.
export type DraftCardStatus = 'setup' | 'scheduled' | 'in_progress' | 'completed';

export interface DraftCardData {
  id: string;
  kind: 'league' | 'tournament';
  /** e.g. "2026 Spring Season" or "Club Championship" — the card appends " Draft". */
  name: string;
  draftDate?: string;
  status: DraftCardStatus;
  /** Right-hand detail line, e.g. "10 Teams • Round 3 of 6" or "10 teams • buckets A/B/C". */
  detailLine: string;
  playerInDraft: boolean;
  isPlayersTurn?: boolean;
  /** Shown when the player is in an active/upcoming draft. */
  participationText?: string;
  /** Shown when the player is in a completed draft. */
  completedParticipationText?: string;
  /** Caller owns navigation so the same card works for both draft kinds. */
  onOpen: () => void;
  onDismiss?: () => void;
  /** Optional override for the action button label. */
  openLabel?: string;
}

interface DraftCardProps {
  data: DraftCardData;
}

const STATUS_LABEL: Record<DraftCardStatus, string> = {
  setup: 'Scheduled',
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const STATUS_COLOR: Record<DraftCardStatus, 'info' | 'warning' | 'success' | 'default'> = {
  setup: 'info',
  scheduled: 'info',
  in_progress: 'warning',
  completed: 'success',
};

export const DraftCard: React.FC<DraftCardProps> = ({ data }) => {
  const {
    kind,
    name,
    draftDate,
    status,
    detailLine,
    playerInDraft,
    isPlayersTurn,
    participationText,
    completedParticipationText,
    onOpen,
    onDismiss,
    openLabel,
  } = data;

  const [countdown, setCountdown] = useState<string>('');

  // Countdown to the scheduled draft time (if any).
  useEffect(() => {
    if (!draftDate || status === 'completed') return;

    const updateCountdown = () => {
      const now = new Date().getTime();
      const draftTime = new Date(draftDate).getTime();
      const distance = draftTime - now;

      if (distance < 0) {
        setCountdown('Draft has started!');
        return;
      }

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      if (days > 0) setCountdown(`${days}d ${hours}h ${minutes}m`);
      else if (hours > 0) setCountdown(`${hours}h ${minutes}m ${seconds}s`);
      else if (minutes > 0) setCountdown(`${minutes}m ${seconds}s`);
      else setCountdown(`${seconds}s`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [draftDate, status]);

  const formatDraftDate = (dateString?: string) => {
    if (!dateString) return 'Date TBD';
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const resolvedOpenLabel = openLabel
    ?? (status === 'in_progress'
      ? 'View Live Draft'
      : status === 'scheduled' || status === 'setup'
        ? 'View Draft Details'
        : 'View Draft');

  // Compact row for completed drafts
  if (status === 'completed') {
    return (
      <Paper sx={{ p: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <TrophyIcon sx={{ fontSize: 18, color: 'success.main' }} />
            <Box>
              <Typography variant="body2" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
                {name} Draft Complete
              </Typography>
              {playerInDraft && completedParticipationText && (
                <Typography variant="caption" color="text.secondary">
                  {completedParticipationText}
                </Typography>
              )}
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Button
              variant="outlined"
              size="small"
              onClick={onOpen}
              sx={{ minWidth: 'auto', px: 1.5, whiteSpace: 'nowrap' }}
            >
              View Results
            </Button>
            {onDismiss && (
              <IconButton size="small" onClick={onDismiss} title="Dismiss">
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        </Box>
      </Paper>
    );
  }

  // Full layout for active/upcoming drafts
  return (
    <Paper
      sx={{
        p: 3,
        background: status === 'in_progress'
          ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
          : undefined,
        color: status === 'in_progress' ? 'white' : undefined,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <DraftIcon sx={{ fontSize: 32 }} />
          <Typography variant="h6">
            {name} Draft
          </Typography>
          {kind === 'tournament' && (
            <Chip label="Tournament" size="small" variant="outlined" sx={{ color: 'inherit', borderColor: 'currentColor' }} />
          )}
        </Box>
        <Chip
          label={STATUS_LABEL[status]}
          color={STATUS_COLOR[status]}
          size="small"
        />
      </Box>

      {/* Draft Date + countdown */}
      {draftDate && (
        <Box sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <CalendarIcon fontSize="small" />
            <Typography variant="body2">
              {formatDraftDate(draftDate)}
            </Typography>
          </Box>

          {countdown && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                p: 1.5,
                bgcolor: status === 'in_progress'
                  ? 'rgba(255, 255, 255, 0.2)'
                  : 'rgba(33, 150, 243, 0.1)',
                borderRadius: 1,
                border: '1px solid',
                borderColor: status === 'in_progress'
                  ? 'rgba(255, 255, 255, 0.3)'
                  : 'primary.main',
              }}
            >
              <TimerIcon fontSize="small" />
              <Box>
                <Typography variant="caption" display="block" sx={{ lineHeight: 1.2, fontWeight: 'bold' }}>
                  {status === 'in_progress' ? 'Draft Started' : 'Starts In'}
                </Typography>
                <Typography variant="h6" sx={{ lineHeight: 1.2, fontWeight: 'bold' }}>
                  {countdown}
                </Typography>
              </Box>
            </Box>
          )}
        </Box>
      )}

      {/* Details */}
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" sx={{ mb: 0.5 }}>
          {detailLine}
        </Typography>

        {playerInDraft && participationText && (
          <Box sx={{ mt: 1, p: 1.5, bgcolor: 'rgba(255, 255, 255, 0.1)', borderRadius: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <TrophyIcon fontSize="small" />
              <Typography variant="body2" fontWeight="bold">
                {participationText}
              </Typography>
            </Box>
            {isPlayersTurn && status === 'in_progress' && (
              <Chip
                label="🔥 Your Team's Turn to Pick!"
                color="error"
                size="small"
                sx={{ mt: 0.5 }}
              />
            )}
          </Box>
        )}

        {!playerInDraft && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontStyle: 'italic' }}>
            You're not participating in this draft
          </Typography>
        )}
      </Box>

      {/* Action */}
      <Button
        variant={status === 'in_progress' ? 'contained' : 'outlined'}
        color={status === 'in_progress' ? 'secondary' : 'primary'}
        fullWidth
        onClick={onOpen}
        sx={{
          color: status === 'in_progress' ? 'white' : undefined,
          borderColor: status === 'in_progress' ? 'white' : undefined,
        }}
      >
        {resolvedOpenLabel}
      </Button>
    </Paper>
  );
};

export default DraftCard;
