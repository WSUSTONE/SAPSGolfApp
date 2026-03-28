import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { AuthProvider, useAuth } from '../contexts/AuthContext';

const mockGetSession = vi.hoisted(() => vi.fn());
const mockOnAuthStateChange = vi.hoisted(() => vi.fn());
const mockSignIn = vi.hoisted(() => vi.fn());
const mockSignOut = vi.hoisted(() => vi.fn());
const mockResetPassword = vi.hoisted(() => vi.fn());
const mockUpdatePassword = vi.hoisted(() => vi.fn());
const mockSignUp = vi.hoisted(() => vi.fn());

const mockGetPlayerById = vi.hoisted(() => vi.fn());
const mockGetPlayerFromAuth = vi.hoisted(() => vi.fn());
const mockIsAdmin = vi.hoisted(() => vi.fn());

const mockSupabase = {} as any;

vi.mock('../contexts/SupabaseContext', () => ({
  useSupabase: () => mockSupabase,
}));

// Use a stable factory reference so useMemo deps don't change on every render,
// preventing useEffect from re-running initialize() after signIn sets state.
const mockServiceFactoryInstance = vi.hoisted(() => ({
  getAuthService: () => ({
    getSession: mockGetSession,
    onAuthStateChange: mockOnAuthStateChange,
    signIn: mockSignIn,
    signUp: mockSignUp,
    signOut: mockSignOut,
    resetPassword: mockResetPassword,
    updatePassword: mockUpdatePassword,
  }),
  getPlayerRepository: () => ({
    getPlayerById: mockGetPlayerById,
  }),
}));

vi.mock('../contexts/ServiceContext', () => ({
  useServiceFactory: () => mockServiceFactoryInstance,
}));

vi.mock('@saps-golf/core', async () => {
  const actual = await vi.importActual<typeof import('@saps-golf/core')>('@saps-golf/core');
  return {
    ...actual,
    ServiceFactory: {
      create: () => ({
        getAdminService: async () => ({
          isAdmin: mockIsAdmin,
        }),
      }),
    },
  };
});

vi.mock('../../../core/utils/player-auth-mapping', () => ({
  getPlayerFromAuth: mockGetPlayerFromAuth,
}));

const AuthStateProbe: React.FC = () => {
  const auth = useAuth();

  return (
    <div>
      <div data-testid="isLoading">{String(auth.isLoading)}</div>
      <div data-testid="userId">{auth.user?.id ?? ''}</div>
      <div data-testid="playerId">{auth.player?.id ?? ''}</div>
      <div data-testid="playerName">{auth.player?.name ?? ''}</div>
      <div data-testid="isLinked">{String(auth.isLinked)}</div>
      <div data-testid="isAdmin">{String(auth.isAdmin)}</div>
      <div data-testid="adminModeEnabled">{String(auth.adminModeEnabled)}</div>

      <button onClick={() => auth.toggleAdminMode()}>toggle-admin-mode</button>
      <button onClick={() => auth.signIn('test@example.com', 'password')}>sign-in</button>
      <button onClick={() => auth.signOut()}>sign-out</button>
    </div>
  );
};

describe('AuthContext', () => {
  const unsubscribe = vi.fn();

  const mockUser = { id: 'user-1', app_metadata: { role: 'user' } } as any;
  const mockSession = { user: mockUser } as any;
  const mockPlayer = { id: 'player-1', name: 'Test Player' } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    mockOnAuthStateChange.mockReturnValue({
      data: {
        subscription: {
          unsubscribe,
        },
      },
    });

    mockGetPlayerFromAuth.mockResolvedValue(mockPlayer);
    mockIsAdmin.mockResolvedValue(false);
    mockGetPlayerById.mockResolvedValue(mockPlayer);

    mockSignIn.mockResolvedValue({
      data: { session: mockSession },
      error: null,
    });

    mockSignOut.mockResolvedValue({ error: null });
  });

  test('initializes from getSession (session present) and sets user/player/admin flags', async () => {
    mockGetSession.mockResolvedValue({ session: mockSession });
    mockIsAdmin.mockResolvedValue(true);

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('isLoading')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('userId')).toHaveTextContent('user-1');
    expect(screen.getByTestId('playerId')).toHaveTextContent('player-1');
    expect(screen.getByTestId('isLinked')).toHaveTextContent('true');
    expect(screen.getByTestId('isAdmin')).toHaveTextContent('true');
  });

  test('initializes from getSession (no session) and clears auth state', async () => {
    mockGetSession.mockResolvedValue({ session: null });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('isLoading')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('userId')).toHaveTextContent('');
    expect(screen.getByTestId('playerId')).toHaveTextContent('');
    expect(screen.getByTestId('isLinked')).toHaveTextContent('false');
    expect(screen.getByTestId('isAdmin')).toHaveTextContent('false');
  });

  test('signIn updates auth state when authService returns a session', async () => {
    mockGetSession.mockResolvedValue({ session: null });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('isLoading')).toHaveTextContent('false');
    });

    fireEvent.click(screen.getByRole('button', { name: 'sign-in' }));

    await waitFor(() => {
      expect(screen.getByTestId('userId')).toHaveTextContent('user-1');
      expect(screen.getByTestId('playerId')).toHaveTextContent('player-1');
    });
  });

  test('signOut clears auth state when authService.signOut succeeds', async () => {
    mockGetSession.mockResolvedValue({ session: mockSession });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('userId')).toHaveTextContent('user-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'sign-out' }));

    await waitFor(() => {
      expect(screen.getByTestId('userId')).toHaveTextContent('');
      expect(screen.getByTestId('playerId')).toHaveTextContent('');
      expect(screen.getByTestId('isLinked')).toHaveTextContent('false');
    });
  });

  test('toggleAdminMode persists adminModeEnabled in localStorage', async () => {
    mockGetSession.mockResolvedValue({ session: null });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('isLoading')).toHaveTextContent('false');
    });

    expect(localStorage.getItem('adminModeEnabled')).toBe(null);

    fireEvent.click(screen.getByRole('button', { name: 'toggle-admin-mode' }));

    await waitFor(() => {
      expect(screen.getByTestId('adminModeEnabled')).toHaveTextContent('true');
    });

    expect(localStorage.getItem('adminModeEnabled')).toBe('true');
  });
});
