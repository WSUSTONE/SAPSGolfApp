import React, { useState, useEffect } from 'react';
import { Alert, IconButton, Collapse, Box } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

interface MessageBannerProps {
  message: string;
  severity?: 'error' | 'warning' | 'info' | 'success';
  storageKey?: string; // Key to persist dismissal in localStorage
  autoHideDuration?: number; // Auto-hide after X milliseconds (optional)
}

const MessageBanner: React.FC<MessageBannerProps> = ({
  message,
  severity = 'info',
  storageKey,
  autoHideDuration,
}) => {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    // Check if banner was previously dismissed
    if (storageKey) {
      const dismissed = localStorage.getItem(`banner-dismissed-${storageKey}`);
      if (dismissed === 'true') {
        setOpen(false);
      }
    }

    // Auto-hide after duration if specified
    if (autoHideDuration && open) {
      const timer = setTimeout(() => {
        handleClose();
      }, autoHideDuration);
      return () => clearTimeout(timer);
    }
  }, [storageKey, autoHideDuration, open]);

  const handleClose = () => {
    setOpen(false);
    // Persist dismissal if storageKey is provided
    if (storageKey) {
      localStorage.setItem(`banner-dismissed-${storageKey}`, 'true');
    }
  };

  if (!open) {
    return null;
  }

  return (
    <Box sx={{ width: '100%' }}>
      <Collapse in={open}>
        <Alert
          severity={severity}
          action={
            <IconButton
              aria-label="close"
              color="inherit"
              size="small"
              onClick={handleClose}
            >
              <CloseIcon fontSize="inherit" />
            </IconButton>
          }
          sx={{ mb: 0, borderRadius: 0 }}
        >
          {message}
        </Alert>
      </Collapse>
    </Box>
  );
};

export default MessageBanner;
