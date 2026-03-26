import type { LeagueConfig } from '@saps-golf/core';

export const sapsConfig: LeagueConfig = {
  id: 'saps',
  name: 'SAPS Golf Association',
  shortName: 'SAPS',

  discord: {
    enabled: true,
  },

  features: {
    teamDraft: true,
    teamCup: true,
    headToHeadMatchPlay: true,
    sideGames: true,
  },

  seasonScoring: {
    weeklyFormat: 'match_play',
    matchPlay: {
      pointsPerHoleWin: 1,
      halfPointForHalve: true,
    },
  },

  players: {
    requiresDiscordHandle: true,
    requiresGhin: true,
  },
};
