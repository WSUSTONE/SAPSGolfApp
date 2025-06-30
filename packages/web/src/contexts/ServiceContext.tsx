import React, { createContext, useContext, ReactNode } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from '@saps-golf/shared';
import { SupabaseProvider } from './SupabaseContext';
import { Database } from '@saps-golf/shared/types/supabase';

export const ServiceContext = createContext<ServiceFactory | undefined>(undefined);

interface ServiceProviderProps {
  children: ReactNode;
  supabase: SupabaseClient<Database>;
}

export const ServiceProvider: React.FC<ServiceProviderProps> = ({ children, supabase }) => {
  const serviceFactory = new ServiceFactory(supabase);

  return (
    <ServiceContext.Provider value={serviceFactory}>
      <SupabaseProvider supabase={supabase}>
        {children}
      </SupabaseProvider>
    </ServiceContext.Provider>
  );
};

export const useServiceFactory = () => {
  const context = useContext(ServiceContext);
  if (!context) {
    throw new Error('useServiceFactory must be used within a ServiceProvider');
  }
  return context;
};
