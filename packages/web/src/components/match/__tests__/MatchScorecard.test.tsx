import React from 'react';
import { render, screen, waitFor, fireEvent, RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import MatchScorecard from '../MatchScorecardasdf';
import '@testing-library/jest-dom/vitest';

// Mock the useAuth hook
vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'test-user-id',
      email: 'test@example.com',
      user_metadata: { name: 'Test User' },
    },
  }),
}));

// Custom render function with MemoryRouter
const renderWithRouter = (ui: React.ReactElement, { route = '/match/test-match-id/scorecard' } = {}): RenderResult => {
  window.history.pushState({}, 'Test page', route);
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/match/:id/scorecard" element={ui} />
      </Routes>
    </MemoryRouter>
  );
};

describe('MatchScorecard', () => {
  // Mock data
  const mockPlayerMatch = {
    player_id: 'test-user-id',
    player_name: 'Test Player',
    player_handicap: 10,
    opponent_id: 'opponent-id',
    opponent_name: 'Test Opponent',
    opponent_handicap: 15,
    course_id: 'course-1',
    match_id: 'test-match-id',
    nine_played: 'front',
    status: 'in_progress',
    course_name: 'Test Course',
    teebox_id: 'teebox-1',
    match_date: '2023-01-01T00:00:00.000Z',
    is_complete: false,
  };

  const mockCourseHoles = [
    { hole_number: 1, par: 4, stroke_index: 5, yards: 350 },
    { hole_number: 2, par: 3, stroke_index: 9, yards: 150 },
    { hole_number: 3, par: 5, stroke_index: 1, yards: 520 },
    { hole_number: 4, par: 4, stroke_index: 3, yards: 380 },
    { hole_number: 5, par: 4, stroke_index: 7, yards: 400 },
    { hole_number: 6, par: 3, stroke_index: 11, yards: 170 },
    { hole_number: 7, par: 4, stroke_index: 13, yards: 360 },
    { hole_number: 8, par: 5, stroke_index: 17, yards: 500 },
    { hole_number: 9, par: 4, stroke_index: 15, yards: 390 },
  ];

  const mockScoreRecord = {
    id: 'test-match-id',
    p_hole1: 4,
    p_hole2: 3,
    p_hole3: 5,
    p_hole4: null,
    p_hole5: null,
    p_hole6: null,
    p_hole7: null,
    p_hole8: null,
    p_hole9: null,
    o_hole1: 5,
    o_hole2: 4,
    o_hole3: 6,
    o_hole4: null,
    o_hole5: null,
    o_hole6: null,
    o_hole7: null,
    o_hole8: null,
    o_hole9: null,
    created_at: '2023-01-01T00:00:00.000Z',
    updated_at: '2023-01-01T00:00:00.000Z',
  };

  // Mock the services
  const mockScoreService = {
    getMatchScores: vi.fn().mockResolvedValue({
      success: true,
      data: {
        id: 'test-match-id',
        p_hole1: 4,
        p_hole2: 3,
        p_hole3: 5,
        p_hole4: null,
        p_hole5: null,
        p_hole6: null,
        p_hole7: null,
        p_hole8: null,
        p_hole9: null,
        o_hole1: 5,
        o_hole2: 4,
        o_hole3: 6,
        o_hole4: null,
        o_hole5: null,
        o_hole6: null,
        o_hole7: null,
        o_hole8: null,
        o_hole9: null,
        created_at: '2023-01-01T00:00:00.000Z',
        updated_at: '2023-01-01T00:00:00.000Z',
      },
    }),
    updateScore: vi.fn().mockResolvedValue({
      success: true,
      data: {
        id: 'test-match-id',
        p_hole1: 5, // Updated score
        p_hole2: 3,
        p_hole3: 5,
        p_hole4: null,
        p_hole5: null,
        p_hole6: null,
        p_hole7: null,
        p_hole8: null,
        p_hole9: null,
        o_hole1: 5,
        o_hole2: 4,
        o_hole3: 6,
        o_hole4: null,
        o_hole5: null,
        o_hole6: null,
        o_hole7: null,
        o_hole8: null,
        o_hole9: null,
        created_at: '2023-01-01T00:00:00.000Z',
        updated_at: '2023-01-01T00:00:01.000Z',
      },
    }),
  };

  const mockMatchesService = {
    getPlayerMatchById: vi.fn().mockResolvedValue(mockPlayerMatch),
    getCourseHoles: vi.fn().mockResolvedValue(mockCourseHoles),
  };

  const mockAdminService = {
    isAdmin: vi.fn().mockResolvedValue(false),
  };

  // Mock the ServiceFactory
  vi.mock('../../../contexts/ServiceContext', () => ({
    useServiceFactory: vi.fn(() => ({
      getScoreService: () => mockScoreService,
      getMatchesService: () => mockMatchesService,
      getAdminService: () => mockAdminService,
    })),
  }));

  // Mock React Router
  const mockNavigate = vi.fn();
  
  // Only mock specific hooks to avoid conflicts
  vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual('react-router-dom') as object;
    return {
      ...actual,
      useParams: () => ({
        id: 'test-match-id',
      }),
      useNavigate: () => mockNavigate,
    };
  });

  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
    
    // Reset mock implementations
    mockScoreService.getMatchScores.mockResolvedValue({
      success: true,
      data: {
        id: 'test-match-id',
        p_hole1: 4,
        p_hole2: 3,
        p_hole3: 5,
        p_hole4: null,
        p_hole5: null,
        p_hole6: null,
        p_hole7: null,
        p_hole8: null,
        p_hole9: null,
        o_hole1: 5,
        o_hole2: 4,
        o_hole3: 6,
        o_hole4: null,
        o_hole5: null,
        o_hole6: null,
        o_hole7: null,
        o_hole8: null,
        o_hole9: null,
        created_at: '2023-01-01T00:00:00.000Z',
        updated_at: '2023-01-01T00:00:00.000Z',
      },
    });
    
    mockScoreService.updateScore.mockResolvedValue({
      success: true,
      data: {
        id: 'test-match-id',
        p_hole1: 5, // Updated score
        p_hole2: 3,
        p_hole3: 5,
        p_hole4: null,
        p_hole5: null,
        p_hole6: null,
        p_hole7: null,
        p_hole8: null,
        p_hole9: null,
        o_hole1: 5,
        o_hole2: 4,
        o_hole3: 6,
        o_hole4: null,
        o_hole5: null,
        o_hole6: null,
        o_hole7: null,
        o_hole8: null,
        o_hole9: null,
        created_at: '2023-01-01T00:00:00.000Z',
        updated_at: '2023-01-01T00:00:01.000Z',
      },
    });
    
    mockMatchesService.getPlayerMatchById.mockResolvedValue(mockPlayerMatch);
    mockMatchesService.getCourseHoles.mockResolvedValue(mockCourseHoles);
    mockAdminService.isAdmin.mockResolvedValue(false);
  });

  test('renders loading state initially', async () => {
    renderWithRouter(<MatchScorecard />);
    
    // Should show loading indicator
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });

  test('displays match information after loading', async () => {
    renderWithRouter(<MatchScorecard />);
    
    await waitFor(() => {
      // Check course name and nine played
      expect(screen.getByText('Test Course - Front 9')).toBeInTheDocument();
      
      // Check player names
      expect(screen.getByText('Test Player')).toBeInTheDocument();
      expect(screen.getByText('Test Opponent')).toBeInTheDocument();
      
      // Check hole numbers
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('9')).toBeInTheDocument();
      
      // Check par row
      expect(screen.getAllByText('4').length).toBeGreaterThan(0);
      
      // Check stroke indexes
      expect(screen.getByText('5')).toBeInTheDocument(); // Hole 1 SI
      expect(screen.getByText('9')).toBeInTheDocument(); // Hole 2 SI
    });
  });

  test('displays scores from the score record', async () => {
    renderWithRouter(<MatchScorecard />);
    
    await waitFor(() => {
      // Check player scores
      expect(screen.getByText('4')).toBeInTheDocument(); // Player hole 1
      expect(screen.getByText('3')).toBeInTheDocument(); // Player hole 2
      
      // Check opponent scores
      expect(screen.getByText('5')).toBeInTheDocument(); // Opponent hole 1
      expect(screen.getByText('4')).toBeInTheDocument(); // Opponent hole 2
    });
  });

  test('allows editing scores when user is a player', async () => {
    renderWithRouter(<MatchScorecard />);
    
    await waitFor(() => {
      // Find and click on a score cell to edit
      const scoreCell = screen.getByText('4').closest('td');
      if (scoreCell) {
        fireEvent.click(scoreCell);
      }
    });
    
    // Should show input field for editing
    const input = await screen.findByRole('spinbutton');
    expect(input).toBeInTheDocument();
    
    // Change the score
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should call updateScore with the new score
    await waitFor(() => {
      expect(mockScoreService.updateScore).toHaveBeenCalledWith({
        matchId: 'test-match-id',
        holeNumber: 1,
        isPlayer: true,
        score: 5
      });
    });
  });

  test('highlights stroke holes', async () => {
    renderWithRouter(<MatchScorecard />);
    
    await waitFor(() => {
      // Check that stroke holes are highlighted
      // Based on the mock data, hole 3 has the lowest stroke index (1)
      // and the player has a lower handicap than the opponent,
      // so the opponent should get strokes on the hardest holes
      const strokeCells = document.querySelectorAll('[style*="background-color: rgba(0, 255, 0, 0.1)"]');
      expect(strokeCells.length).toBeGreaterThan(0);
    });
  });

  test('shows error message when data loading fails', async () => {
    // Make the API call fail
    mockMatchesService.getPlayerMatchById.mockRejectedValueOnce(new Error('Failed to load match data'));
    
    renderWithRouter(<MatchScorecard />);
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText(/failed to load match data/i)).toBeInTheDocument();
    });
  });

  test('shows save success message when score is saved', async () => {
    renderWithRouter(<MatchScorecard />);
    
    await waitFor(() => {
      // Find and click on a score cell to edit
      const scoreCell = screen.getByText('4').closest('td');
      if (scoreCell) {
        fireEvent.click(scoreCell);
      }
    });
    
    // Change the score and save
    const input = await screen.findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should show success message
    await waitFor(() => {
      expect(screen.getByText(/score saved/i)).toBeInTheDocument();
    });
    
    // Should update the score in the UI
    await waitFor(() => {
      expect(screen.getByDisplayValue('5')).toBeInTheDocument();
    });
  });

  test('shows saving state while updating score', async () => {
    // Mock a delayed response to test loading state
    const originalUpdateScore = mockScoreService.updateScore;
    let resolveUpdate: (value: any) => void;
    
    mockScoreService.updateScore.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        resolveUpdate = resolve;
      });
    });
    
    renderWithRouter(<MatchScorecard />);
    
    // Find and click on a score cell to edit
    await waitFor(() => {
      const scoreCell = screen.getByText('4').closest('td');
      if (scoreCell) {
        fireEvent.click(scoreCell);
      }
    });
    
    // Change the score and save
    const input = await screen.findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should show saving indicator
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    
    // Resolve the promise
    resolveUpdate({
      success: true,
      data: {
        ...mockScoreRecord,
        p_hole1: 5,
        updated_at: new Date().toISOString()
      }
    });
    
    // Saving indicator should be gone
    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
    
    // Restore original mock
    mockScoreService.updateScore = originalUpdateScore;
  });

  test('handles score save errors', async () => {
    // Make the updateScore call fail
    mockScoreService.updateScore.mockRejectedValueOnce(new Error('Network error'));
    
    renderWithRouter(<MatchScorecard />);
    
    // Find and click on a score cell to edit
    await waitFor(() => {
      const scoreCell = screen.getByText('4').closest('td');
      if (scoreCell) {
        fireEvent.click(scoreCell);
      }
    });
    
    // Change the score and save
    const input = await screen.findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText(/failed to save score/i)).toBeInTheDocument();
    });
  });

  test('navigates back using the back button', async () => {
    renderWithRouter(<MatchScorecard />);
    
    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByText('Test Course - Front 9')).toBeInTheDocument();
    });
    
    // Click the back button
    const backButton = screen.getByRole('button', { name: /back to matches/i });
    fireEvent.click(backButton);
    
    // Should navigate back
    expect(mockNavigate).toHaveBeenCalledWith('/matches');
  });

  test('displays correct match result when match is complete', async () => {
    // Set up a completed match
    const completedMatch = {
      ...mockPlayerMatch,
      is_complete: true,
      player_scores: [4, 3, 5, 4, 4, 3, 4, 5, 4],
      opponent_scores: [5, 4, 6, 5, 5, 4, 5, 6, 5]
    };
    
    mockMatchesService.getPlayerMatchById.mockResolvedValueOnce(completedMatch);
    
    renderWithRouter(<MatchScorecard />);
    
    // Should show the final result
    await waitFor(() => {
      expect(screen.getByText(/match result/i)).toBeInTheDocument();
      expect(screen.getByText(/Test Player wins by 9 strokes/i)).toBeInTheDocument();
    });
  });

  test('handles missing opponent gracefully', async () => {
    // Set up a match with no opponent
    const matchWithoutOpponent = {
      ...mockPlayerMatch,
      opponent_id: undefined,
      opponent_name: undefined,
      opponent_handicap: undefined
    };
    
    mockMatchesService.getPlayerMatchById.mockResolvedValueOnce(matchWithoutOpponent);
    
    renderWithRouter(<MatchScorecard />);
    
    // Should still render without errors
    await waitFor(() => {
      expect(screen.getByText('Test Course - Front 9')).toBeInTheDocument();
      expect(screen.queryByText('Test Opponent')).not.toBeInTheDocument();
    });
  });
});
