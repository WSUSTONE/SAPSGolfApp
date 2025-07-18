import { SupabaseClient } from '@supabase/supabase-js';
import { PlayerService } from '../services/admin/player.js';
import { Player } from '../types';
import { AdminOperationResult } from '../types/admin';
import { Database } from '../types/supabase';

// Mock Supabase client
const mockSupabaseClient = {
  from: jest.fn(),
  // Add other Supabase client methods if needed by PlayerService, e.g., rpc
} as unknown as SupabaseClient<Database>; // Cast to unknown first, then to SupabaseClient

describe('PlayerService', () => {
  let playerService: PlayerService;
  let mockPlayerInput: Omit<Player, 'id' | 'created_at' | 'updated_at'>;
  let mockPlayerOutput: Player;

  beforeEach(() => {
    playerService = new PlayerService(mockSupabaseClient);

    // Clear all mocks before each test
    jest.clearAllMocks();

    mockPlayerInput = {
      name: 'Test User', // Combined name
      email: 'test.user@example.com',
      phone: '123-456-7890', // Changed from phone_number
      index: 10.5, // Changed from ghin_index
      is_active: true,
      is_admin: false, // Assuming this is handled by the service/DB despite not being in Player type
      date_of_birth: null, // Added to match Player type, assuming nullable
      years_active: null,  // Added to match Player type, assuming nullable
    };

    mockPlayerOutput = {
      id: 'player-123',
      name: 'Test User',
      email: 'test.user@example.com',
      phone: '123-456-7890',
      index: 10.5,
      is_active: true,
      // is_admin: false, // Kept in input, but Player type doesn't have it. Service might add it.
      // For output, we should strictly follow Player type unless service explicitly returns it.
      // If is_admin is indeed part of the player record in DB and returned, Player type needs update.
      // For now, let's assume it's not part of the direct Player output from select based on current type.
      date_of_birth: null,
      years_active: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as Player; // Cast to Player to ensure alignment

    // If the service is expected to return is_admin, we'd add it here and update Player type
    // For example:
    // if (mockPlayerInput.is_admin !== undefined) {
    //   (mockPlayerOutput as any).is_admin = mockPlayerInput.is_admin;
    // }

  });

  describe('createPlayer', () => {
    let insertMock_CP: jest.Mock;
    let selectMock_CP: jest.Mock;
    let singleMock_CP: jest.Mock; // CP for CreatePlayer

    beforeEach(() => {
      singleMock_CP = jest.fn(); // This mock is for .single() and resolves the promise
      selectMock_CP = jest.fn().mockReturnValue({ single: singleMock_CP });
      insertMock_CP = jest.fn().mockReturnValue({ select: selectMock_CP });
      // Ensure 'from' is reset for this suite if it was mocked differently elsewhere
      (mockSupabaseClient.from as jest.Mock).mockReturnValue({ insert: insertMock_CP });
    });

    it('should create a player successfully', async () => {
      singleMock_CP.mockResolvedValueOnce({ data: mockPlayerOutput, error: null }); // .single() returns a single object, not an array

      const result = await playerService.createPlayer(mockPlayerInput);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('players');
      expect(insertMock_CP).toHaveBeenCalledWith([mockPlayerInput]); // insert expects an array
      expect(selectMock_CP).toHaveBeenCalled();
      expect(singleMock_CP).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockPlayerOutput);
      expect(result.error).toBeNull();
    });

    it('should return an error if Supabase fails to create a player', async () => {
      const dbError = { message: 'Supabase error creating player', details: 'details', hint: 'hint', code: 'P0001' };
      singleMock_CP.mockResolvedValueOnce({ data: null, error: dbError }); // Error comes from .single()
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await playerService.createPlayer(mockPlayerInput);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error creating player:', dbError);
      consoleErrorSpy.mockRestore();
    });
  });

  // More test suites for other PlayerService methods will go here
});
