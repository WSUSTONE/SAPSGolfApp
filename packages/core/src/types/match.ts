// This is the main entry point for match-related types
// Re-export everything from matchInterfaces and enums

export * from './matchInterfaces';

// These are deprecated type aliases for backward compatibility
// New code should use the specific types from matchInterfaces.ts

export type {
  TeamMatch,
  PlayerMatch,
  MatchWithDetails,
  TeamMatchDetails,
  Match,
  UpcomingMatch,
  CompletedMatch,
  BaseMatch,
  DisplayMatch
} from './matchInterfaces';
