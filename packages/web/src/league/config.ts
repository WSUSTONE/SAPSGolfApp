import type { LeagueConfig } from '@saps-golf/core';
import { sapsPersonas, sapsDefaultPersonaId } from './personas';

export const sapsConfig: LeagueConfig = {
  id: 'saps',
  name: 'SAPS Golf Association',
  shortName: 'SAPS',

  branding: {
    appName: 'SAPS Golf',
    shortName: 'SAPS',
    primaryColor: '#34C759',
    faviconUrl: '/saps_512.png',
  },

  chatbot: {
    personas: sapsPersonas,
    defaultPersonaId: sapsDefaultPersonaId,
  },

  discord: {
    enabled: true,
  },

  features: {
    teams: true,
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

  pages: {
    seasonSignup: true,
    rulesAndBylaws: true,
    meetingMinutes: true,
  },

  players: {
    requiresDiscordHandle: true,
    requiresGhin: true,
  },
};
