import type { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { vi, afterEach } from 'vitest';

// Mock the AuthContext
const mockAuthContext = {
  user: {
    id: 'test-user-id',
    email: 'test@example.com',
    user_metadata: { name: 'Test User' },
  },
  signIn: vi.fn(),
  signOut: vi.fn(),
  isAuthenticated: true,
  isLoading: false,
};

// Mock the ServiceFactory
const mockServiceFactory = {
  getScoreService: vi.fn(),
  getMatchesService: vi.fn(),
  getAdminService: vi.fn(),
};

// Create a custom render function that includes providers
const customRender = (
  ui: ReactElement,
  {
    route = '/',
    initialEntries = ['/'],
    ...options
  }: {
    route?: string;
    initialEntries?: string[];
  } & Omit<RenderOptions, 'wrapper'> = {}
) => {
  // Mock the useAuth hook
  vi.mock('../../contexts/AuthContext', () => ({
    useAuth: () => mockAuthContext,
  }));

  // Mock the useServiceFactory hook
  vi.mock('../../contexts/ServiceContext', () => ({
    useServiceFactory: () => mockServiceFactory,
  }));

  window.history.pushState({}, 'Test page', route);

  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/match/:id/scorecard" element={ui} />
      </Routes>
    </MemoryRouter>,
    options
  );
};

// Re-export everything from @testing-library/react
export * from '@testing-library/react';

export { customRender as render };
export { mockAuthContext, mockServiceFactory };

export const enableTestLogs = (): void => {
  (globalThis as any).__VITEST_TEST_LOGS__ = true;
};

export const disableTestLogs = (): void => {
  (globalThis as any).__VITEST_TEST_LOGS__ = false;
};

afterEach(() => {
  disableTestLogs();
});

// Add custom matchers
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace jest {
    interface Matchers<R> {
      toBeInTheDocument(): R;
    }
  }
}

// Mock the react-router-dom hooks
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({
      id: 'test-match-id',
    }),
    useNavigate: () => vi.fn(),
  };
});
