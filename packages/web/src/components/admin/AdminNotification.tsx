import React from 'react';
import { Snackbar, Alert, AlertColor } from '@mui/material';
import { useNotification } from '../../hooks/useNotification';

export const AdminNotification: React.FC = () => {
  const { notification, clearNotification } = useNotification();

  return (
    <Snackbar
      open={notification.open}
      autoHideDuration={6000}
      onClose={clearNotification}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      <Alert 
        onClose={clearNotification} 
        severity={notification.type as AlertColor}
        variant="filled"
        sx={{ width: '100%' }}
      >
        {notification.message}
      </Alert>
    </Snackbar>
  );
};

export default AdminNotification;
