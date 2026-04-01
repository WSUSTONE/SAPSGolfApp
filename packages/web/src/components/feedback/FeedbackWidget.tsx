import { useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Fab,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
  Alert,
  Snackbar,
  Stack,
} from '@mui/material';
import FeedbackIcon from '@mui/icons-material/Feedback';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useFeedbackSubmission } from '../../hooks/useFeedbackSubmission';
import { useAuth } from '../../contexts/AuthContext';

const FEEDBACK_CATEGORIES = [
  { label: 'Bug', value: 'bug' },
  { label: 'Idea', value: 'idea' },
  { label: 'Praise', value: 'praise' },
  { label: 'Other', value: 'other' },
];

const FEEDBACK_FORM_ID = 'feedback-widget-form';

export const FeedbackWidget: React.FC = () => {
  const { player } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<string>('idea');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  const {
    submitFeedback,
    isSubmitting,
    error,
    cooldownSeconds,
    limits,
  } = useFeedbackSubmission();

  const resetForm = () => {
    setEmail('');
    setCategory('idea');
    setMessage('');
    setIsAnonymous(false);
  };

  const handleOpen = () => setIsOpen(true);
  const handleClose = () => {
    if (isSubmitting) return;
    setIsOpen(false);
  };

  const handleSnackbarClose = () => setSnackbarOpen(false);

  const handleSubmit: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    try {
      await submitFeedback({ 
        email: player ? undefined : email, 
        player: isAnonymous ? null : player, 
        category, 
        message 
      });
      setSnackbarOpen(true);
      resetForm();
      setIsOpen(false);
    } catch (submissionError) {
      console.warn('[FeedbackWidget] submission failed', submissionError);
    }
  };

  const remainingChars = limits.maxLength - message.length;

  return (
    <>
      <Fab
        color="secondary"
        aria-label="feedback"
        sx={{
          position: 'fixed',
          bottom: 80,
          right: 16,
          zIndex: 1300,
          bgcolor: 'secondary.main',
          '&:hover': { bgcolor: 'secondary.dark' },
        }}
        onClick={handleOpen}
        disabled={isSubmitting}
      >
        <FeedbackIcon />
      </Fab>

      <Dialog open={isOpen} onClose={handleClose} fullWidth maxWidth="sm">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <FeedbackIcon color="secondary" />
          We’d love your feedback
        </DialogTitle>

        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Tell us what’s working, what’s not, or what you’d like to see next. Your note goes
            straight to the team.
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Stack
            component="form"
            spacing={2}
            onSubmit={handleSubmit}
            id={FEEDBACK_FORM_ID}
          >
            {!player && (
              <TextField
                label="Email (optional)"
                type="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={isSubmitting}
              />
            )}
            {player && (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  From: {isAnonymous ? 'Anonymous' : player.name || 'Anonymous'}
                </Typography>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      disabled={isSubmitting}
                    />
                  }
                  label="Keep my identity hidden from admins"
                />
              </>
            )}

            <FormControl fullWidth>
              <InputLabel id="feedback-category-label">Category</InputLabel>
              <Select
                labelId="feedback-category-label"
                label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={isSubmitting}
              >
                {FEEDBACK_CATEGORIES.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Message"
              name="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              multiline
              minRows={4}
              maxRows={10}
              required
              helperText={`${remainingChars} characters left`}
              inputProps={{
                minLength: limits.minLength,
                maxLength: limits.maxLength,
              }}
              disabled={isSubmitting}
            />
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
          <Box>
            {cooldownSeconds > 0 && (
              <Typography variant="caption" color="text.secondary">
                Please wait {cooldownSeconds}s before sending more feedback.
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              onClick={handleClose}
              color="inherit"
              startIcon={<CloseIcon />}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={FEEDBACK_FORM_ID}
              variant="contained"
              startIcon={<FeedbackIcon />}
              disabled={
                isSubmitting ||
                cooldownSeconds > 0 ||
                message.trim().length < limits.minLength
              }
            >
              {isSubmitting ? 'Sending...' : 'Send Feedback'}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={4000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={handleSnackbarClose}
          severity="success"
          icon={<CheckCircleIcon fontSize="inherit" />}
          sx={{ width: '100%' }}
        >
          Thanks! We received your feedback.
        </Alert>
      </Snackbar>
    </>
  );
};
