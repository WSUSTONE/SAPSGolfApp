export type RootStackParamList = {
  Login: undefined;
  MatchList: undefined;
  MatchDetail: { matchId: string };
  Scorecard: { matchId: string; playerId: string };
};
