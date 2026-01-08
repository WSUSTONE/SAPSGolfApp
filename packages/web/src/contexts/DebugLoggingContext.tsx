import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { registerSharedLogger } from '@saps-golf/shared';

export type DebugDomain =
  | 'core'
  | 'seasons'
  | 'matches'
  | 'tournaments'
  | 'teams'
  | 'documents'
  | 'schedules'
  | 'ui';

export type DebugLoggingSettings = Record<DebugDomain, boolean>;

export const DEBUG_DOMAIN_METADATA: Record<DebugDomain, { label: string; description: string }> = {
  core: { label: 'Core', description: 'Auth bootstrap, shared services, Supabase client wiring.' },
  seasons: { label: 'Seasons', description: 'Season creation, publishing, recap generation.' },
  matches: { label: 'Matches & Scoring', description: 'Match details, scoring updates, player match RPCs.' },
  tournaments: { label: 'Tournaments', description: 'Tournament pages, schedules, teams, and scoring views.' },
  teams: { label: 'Teams & Draft', description: 'Team assignments, drafts, leaderboard aggregation.' },
  documents: { label: 'Documents', description: 'Uploads/downloads for Rules, Bylaws, Code of Conduct.' },
  schedules: { label: 'Schedules', description: 'Weekly schedule generation and tee-time adjustments.' },
  ui: { label: 'UI & Navigation', description: 'Layout events, routing, feature toggles.' },
};

const createDefaultSettings = (): DebugLoggingSettings => ({
  core: false,
  seasons: false,
  matches: false,
  tournaments: false,
  teams: false,
  documents: false,
  schedules: false,
  ui: false,
});

interface DebugLoggingContextValue {
  settings: DebugLoggingSettings;
  setDomainEnabled: (domain: DebugDomain, enabled: boolean) => void;
  toggleAll: (enabled: boolean) => void;
  isDomainEnabled: (domain: DebugDomain) => boolean;
  log: (domain: DebugDomain, source: string, ...messages: unknown[]) => void;
}

const DebugLoggingContext = createContext<DebugLoggingContextValue | undefined>(undefined);

interface DebugLoggingProviderProps {
  children: ReactNode;
}

const STORAGE_KEY = 'debugLoggingSettings';

export const DebugLoggingProvider: React.FC<DebugLoggingProviderProps> = ({ children }) => {
  const [settings, setSettings] = useState<DebugLoggingSettings>(() => {
    if (typeof window === 'undefined') {
      return createDefaultSettings();
    }
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (!stored) return createDefaultSettings();
      const parsed = JSON.parse(stored) as Partial<DebugLoggingSettings>;
      return { ...createDefaultSettings(), ...parsed };
    } catch (err) {
      console.warn('[DebugLogging] Failed to parse stored settings, resetting.', err);
      return createDefaultSettings();
    }
  });

  const persist = useCallback((next: DebugLoggingSettings) => {
    setSettings(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  }, []);

  const setDomainEnabled = useCallback(
    (domain: DebugDomain, enabled: boolean) => {
      persist({ ...settings, [domain]: enabled });
    },
    [persist, settings]
  );

  const toggleAll = useCallback(
    (enabled: boolean) => {
      persist(
        Object.keys(settings).reduce((acc, key) => {
          acc[key as DebugDomain] = enabled;
          return acc;
        }, {} as DebugLoggingSettings)
      );
    },
    [persist, settings]
  );

  const isDomainEnabled = useCallback((domain: DebugDomain) => settings[domain], [settings]);

  const log = useCallback(
    (domain: DebugDomain, source: string, ...messages: unknown[]) => {
      if (!settings[domain]) return;

      const timestamp = new Date().toISOString();
      const prefix = `[DEBUG:${domain}:${source}] ${timestamp}`;
      if (messages.length === 1 && typeof messages[0] === 'string') {
        console.log(`${prefix} ${messages[0]}`);
      } else {
        console.log(prefix, ...messages);
      }
    },
    [settings]
  );

  const value = useMemo(
    () => ({
      settings,
      setDomainEnabled,
      toggleAll,
      isDomainEnabled,
      log,
    }),
    [settings, setDomainEnabled, toggleAll, isDomainEnabled, log]
  );

  useEffect(() => {
    registerSharedLogger({
      isDomainEnabled,
      log,
    });
  }, [isDomainEnabled, log]);

  return <DebugLoggingContext.Provider value={value}>{children}</DebugLoggingContext.Provider>;
};

export const useDebugLogging = () => {
  const context = useContext(DebugLoggingContext);
  if (!context) {
    throw new Error('useDebugLogging must be used within a DebugLoggingProvider');
  }
  return context;
};

export const useDebugLogger = (domain: DebugDomain, source: string) => {
  const { log } = useDebugLogging();
  return useCallback(
    (...messages: unknown[]) => {
      log(domain, source, ...messages);
    },
    [log, domain, source]
  );
};
