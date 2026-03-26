import type { DebugDomain } from '../types/debug';

export type DebugLogger = (...messages: unknown[]) => void;

interface SharedLoggingConfig {
  isDomainEnabled?: (domain: DebugDomain) => boolean;
  log?: (domain: DebugDomain, source: string, ...messages: unknown[]) => void;
}

let globalLoggingConfig: SharedLoggingConfig = {};

export const registerSharedLogger = (config: SharedLoggingConfig) => {
  globalLoggingConfig = config;
};

export const getSharedLogger = (domain: DebugDomain, source: string): DebugLogger => {
  return (...messages: unknown[]) => {
    const isEnabled =
      !globalLoggingConfig.isDomainEnabled || globalLoggingConfig.isDomainEnabled(domain);

    if (!isEnabled) {
      return;
    }

    if (globalLoggingConfig.log) {
      globalLoggingConfig.log(domain, source, ...messages);
      return;
    }

    console.log(`[DEBUG:${domain}:${source}]`, ...messages);
  };
};
