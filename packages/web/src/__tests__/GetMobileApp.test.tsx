import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import GetMobileApp from '../pages/GetMobileApp';

describe('GetMobileApp page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('shows Android as recommended on android user agent', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');

    render(<GetMobileApp />);

    expect(screen.getByText(/Get the Mobile App/i)).toBeInTheDocument();
    const recommendationAlert = screen.getByRole('alert');
    expect(within(recommendationAlert).getByText(/Recommended for your device/i)).toBeInTheDocument();
    expect(within(recommendationAlert).getByText('Android')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download SAPS Golf on Google Play/i })).toBeInTheDocument();
    expect(screen.getByText(/iOS \(App Store\)/i)).toBeInTheDocument();
  });

  test('shows iOS as recommended on iphone user agent', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');

    render(<GetMobileApp />);

    expect(screen.getByText(/Recommended for your device/i)).toBeInTheDocument();
    expect(screen.getByText(/iPhone \/ iPad \(iOS\)/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download SAPS Golf on the App Store/i })).toBeInTheDocument();
  });
});
