import { createContext, useContext, ReactNode } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '@saps-golf/shared/types/supabase';

interface SupabaseContextType {
  supabase: SupabaseClient<Database>;
}

export const SupabaseContext = createContext<SupabaseContextType | undefined>(undefined);

interface SupabaseProviderProps {
  children: ReactNode;
  supabase: SupabaseClient<Database>;
}

export const SupabaseProvider: React.FC<SupabaseProviderProps> = ({ children, supabase }) => {
  return (
    <SupabaseContext.Provider value={{ supabase }}>
      {children}
    </SupabaseContext.Provider>
  );
};

export const useSupabase = () => {
  const context = useContext(SupabaseContext);
  if (context === undefined) {
    throw new Error('useSupabase must be used within a SupabaseProvider');
  }
  return context.supabase;
};
