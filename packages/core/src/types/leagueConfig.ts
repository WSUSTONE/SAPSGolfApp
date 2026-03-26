export interface LeagueConfig {
  id: string;
  name: string;
  shortName?: string;

  discord: {
    enabled: boolean;
    guildId?: string;
  };

  features: {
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

  players: {
    requiresDiscordHandle: boolean;
    requiresGhin: boolean;
  };
}
