import React from 'react';
import { render, screen, waitFor, fireEvent, RenderResult, within } from '@testing-library/react';
import { vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import MatchScorecard from '../MatchScorecard';
import '@testing-library/jest-dom/vitest';

const mockUsePlayerMatchData = vi.hoisted(() => vi.fn());
const mockUseScoreManagement = vi.hoisted(() => vi.fn());

vi.mock('../hooks/usePlayerMatchData', () => ({
  usePlayerMatchData: mockUsePlayerMatchData,
}));

vi.mock('../hooks/useScoreManagement', () => ({
  useScoreManagement: mockUseScoreManagement,
}));

// Mock debug logging hooks (MatchScorecard hooks require provider in app)
vi.mock('../../../contexts/DebugLoggingContext', () => ({
  useDebugLogger: () => vi.fn(),
  useDebugLogging: () => ({
    log: vi.fn(),
    isDomainEnabled: vi.fn(() => false),
    setDomainEnabled: vi.fn(),
    toggleAll: vi.fn(),
    settings: {},
  }),
}));

vi.mock('../../../contexts/SupabaseContext', () => ({
  useSupabase: () => ({}),
}));

// Mock the useAuth hook
vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'test-user-id',
      email: 'test@example.com',
      user_metadata: { name: 'Test User' },
    },
    player: { id: 'test-user-id' },
    isLinked: true,
    isAdmin: false,
    adminModeEnabled: false,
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

const clickScoreCell = async (playerName: string, holeCellIndex: number): Promise<void> => {
  // holeCellIndex: 1..9 (1 is hole 1). Index 0 is the player name cell.
  const rows = screen.getAllByRole('row');
  const playerRow = rows.find((row) => within(row).queryByText(playerName));
  if (!playerRow) {
    throw new Error(`Could not find score row for player: ${playerName}`);
  }

  const cells = within(playerRow).getAllByRole('cell');
  const targetCell = cells[holeCellIndex];
  if (!targetCell) {
    throw new Error(`Could not find hole cell index ${holeCellIndex} for player: ${playerName}`);
  }

  fireEvent.click(targetCell);
};

const getScoreCell = (playerName: string, holeCellIndex: number): HTMLElement => {
  const rows = screen.getAllByRole('row');
  const playerRow = rows.find((row) => within(row).queryByText(playerName));
  if (!playerRow) {
    throw new Error(`Could not find score row for player: ${playerName}`);
  }

  const cells = within(playerRow).getAllByRole('cell');
  const targetCell = cells[holeCellIndex];
  if (!targetCell) {
    throw new Error(`Could not find hole cell index ${holeCellIndex} for player: ${playerName}`);
  }

  return targetCell;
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
    tee_id: 'teebox-1',
    match_id: 'test-match-id',
    nine_played: 'front',
    status: 'in_progress',
    course_name: 'Test Course',
    tee_time: '8:00 AM',
    date: '2023-01-01T00:00:00.000Z',
    team_name: 'Team A',
    opponent_team_name: 'Team B',
    is_complete: false,
  };

  const mockCourseHoles = [
    { hole_number: 1, par: 4, stroke_index: 5, yardage: 350 },
    { hole_number: 2, par: 3, stroke_index: 9, yardage: 150 },
    { hole_number: 3, par: 5, stroke_index: 1, yardage: 520 },
    { hole_number: 4, par: 4, stroke_index: 3, yardage: 380 },
    { hole_number: 5, par: 4, stroke_index: 7, yardage: 400 },
    { hole_number: 6, par: 3, stroke_index: 11, yardage: 170 },
    { hole_number: 7, par: 4, stroke_index: 13, yardage: 360 },
    { hole_number: 8, par: 5, stroke_index: 17, yardage: 500 },
    { hole_number: 9, par: 4, stroke_index: 15, yardage: 390 },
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
        player: {
          1: 4,
          2: 3,
          3: 5,
          4: null,
          5: null,
          6: null,
          7: null,
          8: null,
          9: null,
        },
        opponent: {
          1: 5,
          2: 4,
          3: 6,
          4: null,
          5: null,
          6: null,
          7: null,
          8: null,
          9: null,
        },
      },
    }),
    updateScore: vi.fn().mockResolvedValue({
      success: true,
      data: {
        player: {
          1: 5,
          2: 3,
          3: 5,
          4: null,
          5: null,
          6: null,
          7: null,
          8: null,
          9: null,
        },
        opponent: {
          1: 5,
          2: 4,
          3: 6,
          4: null,
          5: null,
          6: null,
          7: null,
          8: null,
          9: null,
        },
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
  const mockNavigate = vi.hoisted(() => vi.fn());
  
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

    mockUsePlayerMatchData.mockReturnValue({
      playerMatch: mockPlayerMatch as any,
      playerScores: {
        1: 4,
        2: 3,
        3: 5,
        4: null,
        5: null,
        6: null,
        7: null,
        8: null,
        9: null,
      },
      opponentScores: {
        1: 5,
        2: 4,
        3: 6,
        4: null,
        5: null,
        6: null,
        7: null,
        8: null,
        9: null,
      },
      holes: mockCourseHoles.map((h: any) => ({
        number: h.hole_number,
        par: h.par,
        strokeIndex: h.stroke_index,
        yards: h.yardage,
      })),
      loading: false,
      error: null,
      refetch: vi.fn(),
    });

    mockUseScoreManagement.mockImplementation(({ playerMatchId, playerMatch }: any) => {
      const [saving, setSaving] = React.useState(false);
      const [editingScore, setEditingScore] = React.useState<any>(null);
      const [showSaveSuccess, setShowSaveSuccess] = React.useState(false);
      const [showSaveError, setShowSaveError] = React.useState(false);
      const [saveError, setSaveError] = React.useState<string | null>(null);

      return {
        saving,
        confirming: false,
        canEditScores: true,
        editingScore,
        playerConfirmed: false,
        opponentConfirmed: false,
        showSaveSuccess,
        showSaveError,
        saveError,
        handleScoreSave: async (holeNumber: number, score: any, playerId: string) => {
          const scoreValue = typeof score === 'string' ? parseInt(score, 10) : score;
          setSaving(true);
          setShowSaveSuccess(false);
          setShowSaveError(false);
          setSaveError(null);
          try {
            await mockScoreService.updateScore({
              matchId: playerMatchId,
              holeNumber,
              isPlayer: playerId === playerMatch?.player_id,
              score: scoreValue,
              userId: 'test-user-id',
            });
            setShowSaveSuccess(true);
          } catch (e) {
            setShowSaveError(true);
            setSaveError('Failed to save score');
          } finally {
            setSaving(false);
            setEditingScore(null);
          }
        },
        handleConfirmScorecard: vi.fn(),
        handleAdminConfirmBoth: vi.fn(),
        handleReopenMatch: vi.fn(),
        setEditingScore,
        clearSaveError: () => {
          setShowSaveError(false);
          setSaveError(null);
        },
      };
    });
  });

  test('renders loading state initially', async () => {
    mockUsePlayerMatchData.mockReturnValueOnce({
      playerMatch: null,
      playerScores: {},
      opponentScores: {},
      holes: [],
      loading: true,
      error: null,
      refetch: vi.fn(),
    });

    const rr = renderWithRouter(<MatchScorecard />);
    
    // Should show loading indicator
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    // Then render loaded state
    rr.rerender(
      <MemoryRouter initialEntries={['/match/test-match-id/scorecard']}>
        <Routes>
          <Route path="/match/:id/scorecard" element={<MatchScorecard />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });

  test('displays match information after loading', async () => {
    renderWithRouter(<MatchScorecard />);

    // Course name is rendered (format: "Test Course · Front 9")
    expect(await screen.findByText(/Test Course/)).toBeInTheDocument();

    // Player and opponent names are rendered in separate h6 headings
    expect(screen.getByRole('heading', { level: 6, name: 'Test Player' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 6, name: 'Test Opponent' })).toBeInTheDocument();

    // Table column headers include hole numbers
    const columnHeaders = screen.getAllByRole('columnheader');
    expect(columnHeaders.some((h) => h.textContent?.trim() === '1')).toBe(true);
    expect(columnHeaders.some((h) => h.textContent?.trim() === '9')).toBe(true);
  });

  test('displays scores from the score record', async () => {
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);

    // Rows are editable in this fixture (canEditScores: true), so each hole cell
    // renders a number input — assert the input's value rather than text content.
    expect(within(getScoreCell('Test Player', 1)).getByRole('spinbutton')).toHaveValue(4);
    expect(within(getScoreCell('Test Player', 2)).getByRole('spinbutton')).toHaveValue(3);
    expect(within(getScoreCell('Test Opponent', 1)).getByRole('spinbutton')).toHaveValue(5);
    expect(within(getScoreCell('Test Opponent', 2)).getByRole('spinbutton')).toHaveValue(4);
  });

  test('allows editing scores when user is a player', async () => {
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);
    
    await clickScoreCell('Test Player', 1);
    
    // Should show input field for editing
    // The row is editable, so every hole cell renders its own number input;
    // scope to the clicked hole-1 cell rather than the ambiguous global query.
    const input = await within(getScoreCell('Test Player', 1)).findByRole('spinbutton');
    expect(input).toBeInTheDocument();
    
    // Change the score
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input); // component saves on blur (Enter also blurs in-app)
    
    // Should call updateScore with the new score
    await waitFor(() => {
      expect(mockScoreService.updateScore).toHaveBeenCalledWith({
        matchId: 'test-match-id',
        holeNumber: 1,
        isPlayer: true,
        score: 5,
        userId: 'test-user-id'
      });
    });
  });

  test('highlights stroke holes', async () => {
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);

    // In ScoreRow, stroke holes render one or more '*' indicators.
    // This is much more reliable than checking for MUI-generated CSS classes/styles in jsdom.
    const opponentRow = screen.getAllByRole('row').find((row) => within(row).queryByText('Test Opponent'));
    expect(opponentRow).toBeTruthy();
    const strokeIndicators = within(opponentRow as HTMLElement).queryAllByText(/●+/);
    expect(strokeIndicators.length).toBeGreaterThan(0);
  });

  test('shows error message when data loading fails', async () => {
    mockUsePlayerMatchData.mockReturnValueOnce({
      playerMatch: null,
      playerScores: {},
      opponentScores: {},
      holes: [],
      loading: false,
      error: 'Failed to load match data',
      refetch: vi.fn(),
    });
    
    renderWithRouter(<MatchScorecard />);
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText(/failed to load match data/i)).toBeInTheDocument();
    });
  });

  test('shows save success message when score is saved', async () => {
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);
    
    await clickScoreCell('Test Player', 1);
    
    // Change the score and save
    // The row is editable, so every hole cell renders its own number input;
    // scope to the clicked hole-1 cell rather than the ambiguous global query.
    const input = await within(getScoreCell('Test Player', 1)).findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input); // component saves on blur (Enter also blurs in-app)
    
    // Should show success message
    await waitFor(() => {
      expect(screen.getByText(/score saved successfully/i)).toBeInTheDocument();
    });
  });

  test('shows saving state while updating score', async () => {
    // Mock a delayed response to test loading state
    let resolveUpdate!: (value: any) => void;
    
    mockScoreService.updateScore.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        resolveUpdate = resolve;
      });
    });
    
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);
    
    // Find and click on a score cell to edit
    await clickScoreCell('Test Player', 1);
    
    // Change the score and save
    // The row is editable, so every hole cell renders its own number input;
    // scope to the clicked hole-1 cell rather than the ambiguous global query.
    const input = await within(getScoreCell('Test Player', 1)).findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input); // component saves on blur (Enter also blurs in-app)

    await waitFor(() => {
      expect(mockScoreService.updateScore).toHaveBeenCalledWith({
        matchId: 'test-match-id',
        holeNumber: 1,
        isPlayer: true,
        score: 5,
        userId: 'test-user-id'
      });
    });
    
    // Resolve the promise
    resolveUpdate({
      success: true,
      data: {
        ...mockScoreRecord,
        p_hole1: 5,
        updated_at: new Date().toISOString()
      }
    });

    await waitFor(() => {
      expect(screen.getByText(/score saved successfully/i)).toBeInTheDocument();
    });
  });

  test('handles score save errors', async () => {
    // Make the updateScore call fail
    mockScoreService.updateScore.mockRejectedValueOnce(new Error('Network error'));
    
    renderWithRouter(<MatchScorecard />);

    await screen.findByText(/Test Course/);
    
    // Find and click on a score cell to edit
    await clickScoreCell('Test Player', 1);
    
    // Change the score and save
    // The row is editable, so every hole cell renders its own number input;
    // scope to the clicked hole-1 cell rather than the ambiguous global query.
    const input = await within(getScoreCell('Test Player', 1)).findByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input); // component saves on blur (Enter also blurs in-app)
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText(/failed to save score/i)).toBeInTheDocument();
    });
  });

  test('navigates back using the back button', async () => {
    renderWithRouter(<MatchScorecard />);

    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /back to matches/i })).toBeInTheDocument();
    });
    
    // Click the back button
    const backButton = screen.getByRole('button', { name: /back to matches/i });
    fireEvent.click(backButton);
    
    // Should navigate back
    expect(mockNavigate).toHaveBeenCalledWith('/matchDetails/test-match-id');
  });

  test('displays correct match result when match is complete', async () => {
    // Set up a completed match
    const completedMatch = {
      ...mockPlayerMatch,
      is_complete: true,
      player_scores: [4, 3, 5, 4, 4, 3, 4, 5, 4],
      opponent_scores: [5, 4, 6, 5, 5, 4, 5, 6, 5]
    };
    
    mockUsePlayerMatchData.mockReturnValueOnce({
      playerMatch: completedMatch as any,
      playerScores: {
        1: 4,
        2: 3,
        3: 5,
        4: 4,
        5: 4,
        6: 3,
        7: 4,
        8: 5,
        9: 4,
      },
      opponentScores: {
        1: 5,
        2: 4,
        3: 6,
        4: 5,
        5: 5,
        6: 4,
        7: 5,
        8: 6,
        9: 5,
      },
      holes: mockCourseHoles.map((h: any) => ({
        number: h.hole_number,
        par: h.par,
        strokeIndex: h.stroke_index,
        yards: h.yardage,
      })),
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
    
    renderWithRouter(<MatchScorecard />);

    // Scores for all 9 holes should be visible
    await waitFor(() => {
      expect(screen.getByText(/Test Course/)).toBeInTheDocument();
    });
    // All holes filled: player total = 36, opponent total = 45
    expect(screen.getAllByText('4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);
  });

  test('handles missing opponent gracefully', async () => {
    // Set up a match with no opponent
    const matchWithoutOpponent = {
      ...mockPlayerMatch,
      opponent_id: undefined,
      opponent_name: undefined,
      opponent_handicap: undefined
    };
    
    mockUsePlayerMatchData.mockReturnValueOnce({
      playerMatch: matchWithoutOpponent as any,
      playerScores: {
        1: 4,
        2: 3,
        3: 5,
        4: null,
        5: null,
        6: null,
        7: null,
        8: null,
        9: null,
      },
      opponentScores: {},
      holes: mockCourseHoles.map((h: any) => ({
        number: h.hole_number,
        par: h.par,
        strokeIndex: h.stroke_index,
        yards: h.yardage,
      })),
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
    
    renderWithRouter(<MatchScorecard />);
    
    // Should still render without errors
    await waitFor(() => {
      expect(screen.getByText(/Test Course/)).toBeInTheDocument();
      expect(screen.queryByText('Test Opponent')).not.toBeInTheDocument();
    });
  });
});
