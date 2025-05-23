import { resetSeason, cleanupOrphanedPlayers } from '../resetSeason';
import { supabase } from '../supabaseClient';

// Mock the supabase client
jest.mock('../supabaseClient', () => ({
  supabase: {
    from: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    rpc: jest.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

describe('resetSeason', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should reset the season successfully', async () => {
    // Mock the active season
    supabase.from('seasons').select('id').eq('is_active', true).single.mockResolvedValueOnce({
      data: { id: 'season-123' },
      error: null,
    });

    // Mock matches for the season
    supabase.from('matches').select('id').eq('season_id', 'season-123').mockResolvedValueOnce({
      data: [{ id: 'match-1' }, { id: 'match-2' }],
      error: null,
    });

    // Mock player matches
    supabase.from('player_matches').select('player_id').in('match_id', ['match-1', 'match-2']).mockResolvedValueOnce({
      data: [{ player_id: 'player-1' }, { player_id: 'player-2' }],
      error: null,
    });

    // Call the function
    const result = await resetSeason();

    // Assertions
    expect(result.success).toBe(true);
    expect(supabase.from('player_matches').delete).toHaveBeenCalled();
    expect(supabase.from('matches').update).toHaveBeenCalledWith({
      status: 'scheduled',
      home_team_score: null,
      away_team_score: null
    });
  });
});

describe('cleanupOrphanedPlayers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should clean up orphaned players successfully', async () => {
    // Mock players
    supabase.from('players').select('id, name').mockResolvedValueOnce({
      data: [
        { id: 'player-1', name: 'Player 1' },
        { id: 'player-2', name: 'Player 2' },
      ],
      error: null,
    });

    // Mock team players (player-1 is in a team, player-2 is not)
    supabase.rpc.mockImplementation((fnName, { p_player_id }) => {
      return Promise.resolve({
        data: p_player_id === 'player-1' ? [{ team_id: 'team-1' }] : [],
        error: null,
      });
    });

    // Call the function
    const result = await cleanupOrphanedPlayers();

    // Assertions
    expect(result.success).toBe(true);
    expect(supabase.from('players').delete).toHaveBeenCalledWith()
      .in('id', ['player-2']);
  });

  it('should handle no orphaned players', async () => {
    // Mock players
    supabase.from('players').select('id, name').mockResolvedValueOnce({
      data: [
        { id: 'player-1', name: 'Player 1' },
      ],
      error: null,
    });

    // Mock team players (all players are in teams)
    supabase.rpc.mockResolvedValue({
      data: [{ team_id: 'team-1' }],
      error: null,
    });

    // Call the function
    const result = await cleanupOrphanedPlayers();

    // Assertions
    expect(result.success).toBe(true);
    expect(supabase.from('players').delete).not.toHaveBeenCalled();
  });
});
