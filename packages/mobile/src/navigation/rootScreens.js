// Screen names that are the root of a bottom-tab stack. On these the header
// shows the hamburger menu button; every other (pushed) screen shows a back
// button in its header instead. Drives CustomHeader's `showBack` in App.js so
// exactly one top-left control is ever shown — never both.
export const ROOT_TAB_SCREENS = new Set(['Dashboard', 'WeeklyTeeSheet', 'Leaderboard', 'Team', 'More']);
