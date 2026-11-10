import { createNavigationContainerRef, CommonActions } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

export function navigate(name, params) {
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  }
}


// Screens that live inside a specific tab's stack. A bare navigate() only
// resolves screens reachable from the *current* tab, so navigating to one of
// these from elsewhere (e.g. the global menu, which may be open on any tab)
// throws "not handled by any navigator". Route through the owning tab instead.
// Screens present in every stack (e.g. PlayerDetails) are omitted — a bare
// navigate resolves them within whatever tab is active. Screens only in some
// stacks (e.g. TournamentDetails) must be listed so cross-tab links hop to
// the right tab first.
const SCREEN_TO_TAB = {
  // HomeTab
  Dashboard: 'HomeTab',
  // StandingsTab
  Leaderboard: 'StandingsTab',
  IndexPerformance: 'StandingsTab',
  // TeeSheetTab
  WeeklyTeeSheet: 'TeeSheetTab',
  // TeamTab
  Team: 'TeamTab',
  TeamsBrowser: 'TeamTab',
  TeamResults: 'TeamTab',
  // MoreTab
  More: 'MoreTab',
  PlayerDirectory: 'MoreTab',
  Tournaments: 'MoreTab',
  TournamentDetails: 'MoreTab',
  Notifications: 'MoreTab',
  RulesAndBylaws: 'MoreTab',
  DocumentDetail: 'MoreTab',
  Feedback: 'MoreTab',
  DeleteAccount: 'MoreTab',
  NotificationTest: 'MoreTab',
  SeasonSignup: 'MoreTab',
};

// Navigate to a screen from anywhere, hopping to its owning tab first when the
// screen isn't reachable from the current tab. Use this for global navigation
// (menu, cross-tab buttons); in-tab navigation can keep using the screen's own
// navigation prop.
export function navigateToScreen(name, params) {
  if (!navigationRef.isReady()) return;
  const tab = SCREEN_TO_TAB[name];
  if (tab) {
    // initial: false prevents the tab from resetting its stack to the root
    // screen when it hasn't been visited yet this session. Without it,
    // navigating to Notifications (or any MoreTab screen) replaces whatever
    // was on the More stack, making Player Directory unreachable until restart.
    navigationRef.navigate(tab, { screen: name, params, initial: false });
  } else {
    navigationRef.navigate(name, params);
  }
}

export function goBack() {
  if (navigationRef.isReady() && navigationRef.canGoBack()) {
    navigationRef.goBack();
  }
}

export function resetTo(name, params) {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name, params }],
      })
    );
  }
}
