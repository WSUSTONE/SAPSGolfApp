export type RootStackParamList = {
  // Auth screens
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
  VerifyEmail: { email: string };
  
  // Main navigation
  Main: undefined;
  
  // Stack screens
  MatchDetail: { matchId: string };
  Scorecard: { matchId: string; playerId: string };
  TeamView: { teamId: string };
  PlayerProfile: { playerId: string };
};

export type MainTabParamList = {
  Dashboard: undefined;
  Matches: undefined;
  Leaderboard: undefined;
  Profile: undefined;
};
