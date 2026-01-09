import { SupabaseClient } from '@supabase/supabase-js';
import { SchedulerService } from '../services/schedulerService';
import { Database } from '../types/supabase';

describe('SchedulerService', () => {
  let service: SchedulerService;
  let supabaseMock: { rpc: jest.Mock };

  beforeEach(() => {
    supabaseMock = {
      rpc: jest.fn(),
    };

    service = new SchedulerService(supabaseMock as unknown as SupabaseClient<Database>);

    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('populateUpcomingWeekMatches', () => {
    it('calls the populate_player_matches_for_week RPC with the given week number', async () => {
      supabaseMock.rpc.mockResolvedValueOnce({ data: { ok: true }, error: null });

      const result = await service.populateUpcomingWeekMatches(3);

      expect(supabaseMock.rpc).toHaveBeenCalledWith('populate_player_matches_for_week', {
        p_week_number: 3,
      });
      expect(result.success).toBe(true);
    });

    it('returns success:false if RPC returns an error', async () => {
      const rpcError = { message: 'RPC error' };
      supabaseMock.rpc.mockResolvedValueOnce({ data: null, error: rpcError });

      const result = await service.populateUpcomingWeekMatches(1);

      expect(result.success).toBe(false);
    });
  });
});
