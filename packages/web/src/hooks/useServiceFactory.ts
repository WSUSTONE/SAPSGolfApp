import { useContext } from 'react';
import { ServiceFactory } from '@saps-golf/shared';
import { ServiceContext } from '../contexts/ServiceContext';

export const useServiceFactory = (): ServiceFactory => {
  const context = useContext(ServiceContext);
  if (!context) {
    throw new Error('useServiceFactory must be used within a ServiceProvider');
  }
  return context;
};
