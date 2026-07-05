import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';

import GetMobileApp from '../pages/GetMobileApp';

// GetMobileApp renders MainHero, which consumes AuthContext, ThemeContext and
// LayoutContext. This page test doesn't exercise those, so stub the three
// hooks MainHero reads rather than wrapping every provider.
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, player: null, isAdmin: false }),
}));
vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ themeMode: 'light', toggleTheme: vi.fn() }),
}));
vi.mock('../contexts/LayoutContext', () => ({
  useLayout: () => ({ onMenuClick: vi.fn() }),
}));

describe('GetMobileApp page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('shows Android as recommended on android user agent', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');

    render(<MemoryRouter><GetMobileApp /></MemoryRouter>);

    expect(screen.getByText(/Get the Mobile App/i)).toBeInTheDocument();
    const recommendationAlert = screen.getByRole('alert');
    expect(within(recommendationAlert).getByText(/Recommended for your device/i)).toBeInTheDocument();
    expect(within(recommendationAlert).getByText('Android')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download SAPS Golf on Google Play/i })).toBeInTheDocument();
    expect(screen.getByText(/iOS \(App Store\)/i)).toBeInTheDocument();
  });

  test('shows iOS as recommended on iphone user agent', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');

    render(<MemoryRouter><GetMobileApp /></MemoryRouter>);

    expect(screen.getByText(/Recommended for your device/i)).toBeInTheDocument();
    expect(screen.getByText(/iPhone \/ iPad \(iOS\)/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download SAPS Golf on the App Store/i })).toBeInTheDocument();
  });
});
