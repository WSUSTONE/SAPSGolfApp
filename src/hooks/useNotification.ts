import { useState, useCallback } from 'react';

type NotificationType = {
  open: boolean;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
};

export const useNotification = () => {
  const [notification, setNotification] = useState<NotificationType>({
    open: false,
    message: '',
    type: 'info',
  });

  const showNotification = useCallback((message: string, type: NotificationType['type'] = 'info') => {
    setNotification({ open: true, message, type });
  }, []);

  const clearNotification = useCallback(() => {
    setNotification(prev => ({ ...prev, open: false }));
  }, []);

  return {
    notification,
    showNotification,
    clearNotification,
  };
};

export default useNotification;
