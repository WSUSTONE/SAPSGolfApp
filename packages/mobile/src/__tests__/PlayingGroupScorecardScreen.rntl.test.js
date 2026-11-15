/**
 * End-to-end UI test for the mobile scoring flow on PlayingGroupScorecardScreen:
 *   1. Player enters a gross score for each hole for every local player.
 *   2. "Submit Scorecard" only becomes enabled once every hole is scored.
 *   3. Confirming submit calls the `submit_playing_group` RPC and shows the
 *      "Submitted!" confirmation.
 *
 * This does not hit a real leaderboard screen (that lives in a separate
 * screen/RPC — see gap notes below), but it verifies the exact score payload
 * sent to the backend RPC that the leaderboard's team-score computation
 * (`get_team_live_scorecard` / best-ball net aggregation) depends on.
 */
import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';

import { createSupabaseMock } from './testUtils/mockSupabase';

const GROUP_ID = 'group-1';
const CALLER_PLAYER = { player_id: 'p1', player_name: 'Alice' };
const TEAMMATE_PLAYER = { player_id: 'p2', player_name: 'Bob' };

const HOLES = [
  { hole_number: 1, par: 4, stroke_index: 1, yardage: 350 },
  { hole_number: 2, par: 3, stroke_index: 9, yardage: 150 },
];

function makePlayers() {
  return [CALLER_PLAYER, TEAMMATE_PLAYER].map((p) => ({
    ...p,
    team_id: null,
    team_name: null,
    tee_id: 'tee-1',
    tee_name: 'White',
    handicap_index: 10,
    tee_slope: 113,
    tee_rating: 70,
    tee_par_total: 72,
    hole_scores: {},
  }));
}

let mockSupabaseClient;

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  watchPositionAsync: jest.fn(async () => ({ remove: jest.fn() })),
  Accuracy: { High: 4 },
}));

jest.mock('../config/supabase', () => ({
  get supabase() {
    return mockSupabaseClient;
  },
}));

jest.mock('../contexts/ThemeContext', () => {
  const { themes } = require('../styles/themes');
  return { useTheme: () => ({ colors: themes.light.colors }) };
});

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ player: { id: 'p1' }, isAdmin: false, adminModeEnabled: false }),
}));

// eslint-disable-next-line import/first
import PlayingGroupScorecardScreen from '../screens/PlayingGroupScorecardScreen';

async function renderScreen() {
  const navigation = { navigate: jest.fn() };
  const route = { params: { groupId: GROUP_ID, tournamentName: 'Club Championship', roundName: 'Round 1' } };
  const result = await render(<PlayingGroupScorecardScreen route={route} navigation={navigation} />);
  return { navigation, ...result };
}

beforeEach(() => {
  mockSupabaseClient = createSupabaseMock({
    tables: {
      tournament_playing_groups: { data: { round_id: 'round-1', tournament_id: 'tourn-1', tee_time: null }, error: null },
      tournaments: { data: { scoring_type: 'best_3_of_4_net', course_id: 'course-1' }, error: null },
      tournament_rounds: { data: { course_id: 'course-1' }, error: null },
      courses: { data: { name: 'Test Course' }, error: null },
    },
    rpc: {
      get_playing_group_scorecard: () => ({
        data: { is_submitted: false, players: makePlayers() },
        error: null,
      }),
      get_course_holes: () => ({ data: HOLES, error: null }),
      upsert_b3o4_hole_score: ({ p_gross }) => ({ data: { success: true, gross: p_gross }, error: null }),
      submit_playing_group: () => ({ data: { success: true }, error: null }),
    },
  });
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    // Auto-press the primary ("Submit") action, mirroring what a real user does.
    const primary = buttons?.find((b) => b.text !== 'Cancel');
    primary?.onPress?.();
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// 4 act() blocks + 3 findByText() calls each carrying a 1s poll budget;
// 15s gives the full multi-hole flow room to breathe across CI environments.
test('user enters a score for every player on every hole, then submits and the scorecard locks', async () => {
  await renderScreen();

  // Wait for the scorecard to finish loading (hole header renders once loaded).
  await screen.findByText('Hole 1');

  // Submit should be disabled until every hole has a score for every player.
  expect(screen.getByText('Enter all scores to submit')).toBeTruthy();

  for (const hole of HOLES) {
    for (const p of [CALLER_PLAYER, TEAMMATE_PLAYER]) {
      const incrementBtn = screen.getByLabelText(`Increase score for ${p.player_name}`);
      // Tapping once from "no score" sets the score to par (see adjustScore()).
      await act(async () => {
        fireEvent.press(incrementBtn);
        await Promise.resolve();
      });

      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('upsert_b3o4_hole_score', {
        p_group_id: GROUP_ID,
        p_player_id: p.player_id,
        p_hole: hole.hole_number,
        p_gross: hole.par,
      });
    }

    if (hole !== HOLES[HOLES.length - 1]) {
      fireEvent.press(screen.getByText('Next →'));
      await screen.findByText(`Hole ${hole.hole_number + 1}`);
    }
  }

  // All holes scored for all players -> submit button becomes enabled.
  const submitBtn = await screen.findByText('Submit Scorecard');
  await act(async () => {
    fireEvent.press(submitBtn);
    await Promise.resolve();
  });

  expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('submit_playing_group', { p_group_id: GROUP_ID });

  // Confirmation alert with the "Submitted!" title is the user-visible signal
  // that scores are locked and available for leaderboard aggregation.
  expect(Alert.alert).toHaveBeenCalledWith('Submitted!', expect.any(String));
}, 15_000);

test('score entered on one hole does not leak onto another hole', async () => {
  await renderScreen();
  await screen.findByText('Hole 1');

  await act(async () => {
    fireEvent.press(screen.getByLabelText(`Increase score for ${CALLER_PLAYER.player_name}`));
    await Promise.resolve();
  });
  expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('upsert_b3o4_hole_score', expect.objectContaining({ p_hole: 1 }));

  fireEvent.press(screen.getByText('Next →'));
  await screen.findByText('Hole 2');

  // Hole 2 should show no score yet for the caller.
  expect(screen.getByLabelText(`No score, tap to enter for ${CALLER_PLAYER.player_name}`)).toBeTruthy();
});
