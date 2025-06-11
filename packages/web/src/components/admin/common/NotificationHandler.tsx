import React from 'react';
import { Snackbar, Alert, AlertColor } from '@mui/material';
import { useAdmin } from '../../../contexts/AdminContext';

interface NotificationHandlerProps {
  // No props needed as we're using context
}

const NotificationHandler: React.FC<NotificationHandlerProps> = () => {
  const { notification, hideNotification } = useAdmin();
  
  return (
    <Snackbar
      open={notification.show}
      autoHideDuration={6000}
      onClose={hideNotification}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert 
        onClose={hideNotification} 
        severity={notification.severity} 
        sx={{ width: '100%' }}
        variant="filled"
      >
        {notification.message}
      </Alert>
    </Snackbar>
  );
};

export default NotificationHandler;
