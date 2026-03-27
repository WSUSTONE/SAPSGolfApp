import { createContext, useContext } from 'react';
import type { LeagueConfig } from '@saps-golf/core';

const LeagueContext = createContext<LeagueConfig | null>(null);

export function LeagueProvider({
  config,
  children,
}: {
  config: LeagueConfig;
  children: React.ReactNode;
}) {
  return (
    <LeagueContext.Provider value={config}>
      {children}
    </LeagueContext.Provider>
  );
}

export function useLeague(): LeagueConfig {
  const ctx = useContext(LeagueContext);
  if (!ctx) {
    throw new Error('useLeague must be used within a LeagueProvider');
  }
  return ctx;
}
