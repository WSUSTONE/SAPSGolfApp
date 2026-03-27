import type { ChatbotPersonaConfig } from '../chatbot/personaConfig';

export interface LeagueConfig {
  id: string;
  name: string;
  shortName?: string;

  branding: {
    appName: string;
    shortName: string;
    primaryColor: string;
    faviconUrl: string;
  };

  chatbot: {
    personas: Record<string, ChatbotPersonaConfig>;
    defaultPersonaId: string;
  };

  discord: {
    enabled: boolean;
    guildId?: string;
  };

  features: {
    teams: boolean;
    teamDraft: boolean;
    teamCup: boolean;
    headToHeadMatchPlay: boolean;
    sideGames: boolean;
  };

  seasonScoring: {
    weeklyFormat: 'match_play' | 'stroke_leaderboard';
    strokeLeaderboard?: {
      scoreBasis: 'net' | 'gross' | 'both';
      topNOnly?: number;
      pointsTable: Array<{ rank: number; points: number }>;
    };
    matchPlay?: {
      pointsPerHoleWin: number;
      halfPointForHalve: boolean;
    };
  };

  pages: {
    seasonSignup: boolean;     // /season + nav item
    rulesAndBylaws: boolean;   // /rulesandbylaws, /code-of-conduct, /rules, /bylaws
    meetingMinutes: boolean;   // /admin/meeting-minutes + admin nav link
  };

  players: {
    requiresDiscordHandle: boolean;
    requiresGhin: boolean;
  };
}
