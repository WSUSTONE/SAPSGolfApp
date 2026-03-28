import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Outlet, useLocation, useParams } from 'react-router-dom';
import App from '../App.jsx';

const mockUseAuth = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('../contexts/AdminContext', () => ({
  AdminProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../contexts/LeagueContext', () => ({
  useLeague: () => ({
    pages: { rulesAndBylaws: true, seasonSignup: true },
    features: { headToHeadMatchPlay: true, teams: true, teamDraft: true },
  }),
}));

vi.mock('../components/Layout', () => ({
  default: () => (
    <div>
      Layout
      <Outlet />
    </div>
  ),
}));

vi.mock('../components/UnprotectedLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../pages/Login', () => ({
  default: () => <div>Login Page</div>,
}));

vi.mock('../pages/Dashboard', () => ({
  default: () => <div>Dashboard Page</div>,
}));

vi.mock('../pages/Settings', () => ({
  default: () => {
    const location = useLocation();
    return <div>Settings Page {location.search}</div>;
  },
}));

vi.mock('../pages/Admin', () => ({
  default: () => {
    const params = useParams();
    return <div>Admin Page - {params.section}</div>;
  },
}));

// Avoid having to mock every page: anything not explicitly asserted can be a simple placeholder.
vi.mock('../pages/Matches', () => ({
  default: () => <div>Matches Page</div>,
}));
vi.mock('../pages/Register', () => ({
  default: () => <div>Register Page</div>,
}));
vi.mock('../pages/ResetPassword', () => ({
  default: () => <div>Reset Password Page</div>,
}));
vi.mock('../pages/UpdatePassword', () => ({
  default: () => <div>Update Password Page</div>,
}));
 
 vi.mock('../pages/PlayerSetup', () => ({
   default: () => {
     const location = useLocation();
     return <div>Player Setup Page {location.pathname}</div>;
   },
 }));
vi.mock('../pages/NotFound', () => ({
  default: () => <div>Not Found</div>,
}));

const renderAppAt = (route: string) => {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>
  );
};

describe('App routing/auth gates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('redirects unauthenticated users from protected routes to /login', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      player: null,
      isLoading: false,
    });

    renderAppAt('/');

    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  test('redirects authenticated users without a player profile to /player-setup', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', app_metadata: {} },
      player: null,
      isLoading: false,
    });

    renderAppAt('/matches');

    expect(await screen.findByText(/Player Setup Page/)).toBeInTheDocument();
    expect(screen.getByText(/\/player-setup/)).toBeInTheDocument();
  });

  test('redirects non-admin users away from /admin to / (dashboard)', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', app_metadata: { role: 'user' } },
      player: { id: 'p1' },
      isLoading: false,
    });

    renderAppAt('/admin');

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
  });

  test('allows admin users to access /admin and redirects to /admin/courses', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', app_metadata: { role: 'admin' } },
      player: { id: 'p1' },
      isLoading: false,
      isAdmin: true,
    });

    renderAppAt('/admin');

    expect(await screen.findByText('Admin Page - courses')).toBeInTheDocument();
  });
});
