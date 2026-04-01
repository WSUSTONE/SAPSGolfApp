import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { createClient } from '@supabase/supabase-js';
import { AuthProvider } from './contexts/AuthContext';
import { ServiceProvider } from './contexts/ServiceContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { DebugLoggingProvider } from './contexts/DebugLoggingContext';
import { LeagueProvider } from './contexts/LeagueContext';
import { sapsConfig } from './league/config';
import App from './App.jsx';
import './index.css';

// EARLY INTERCEPTOR: Check for password recovery links before React renders.
// This prevents the race condition where the session is established and
// the user is redirected into the app before we can send them to /update-password.
const updatePasswordPath = '/update-password';
const hash = window.location.hash || '';
const search = window.location.search || '';
const pathname = window.location.pathname;

const isRecoveryLink =
  hash.includes('type=recovery') ||
  hash.includes('access_token') ||
  search.includes('type=recovery') ||
  search.includes('token_hash=') ||
  search.includes('access_token=');

if (isRecoveryLink && pathname !== updatePasswordPath) {
  // Preserve the full URL (search + hash) which contains the tokens
  window.location.replace(`${updatePasswordPath}${search}${hash}`);
  // Stop execution here - the browser will navigate to the new URL
  throw new Error('Redirecting to password reset page...');
}

function ErrorFallback({ error, resetErrorBoundary }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', padding: '2rem', fontFamily: 'system-ui, sans-serif', textAlign: 'center',
      background: '#f5f5f5',
    }}>
      <div style={{
        background: '#fff', borderRadius: '12px', padding: '2.5rem', maxWidth: '480px',
        boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
      }}>
        <h1 style={{ fontSize: '1.5rem', color: '#1B5E20', marginBottom: '0.5rem' }}>Something went wrong</h1>
        <p style={{ color: '#666', marginBottom: '1rem' }}>An unexpected error occurred. Please try reloading the page.</p>
        <pre style={{
          background: '#f8f8f8', padding: '1rem', borderRadius: '8px', fontSize: '0.8rem',
          color: '#c62828', textAlign: 'left', overflow: 'auto', maxHeight: '120px', marginBottom: '1.5rem',
        }}>{error.message}</pre>
        <button
          onClick={resetErrorBoundary}
          style={{
            background: '#1B5E20', color: '#fff', border: 'none', borderRadius: '8px',
            padding: '0.75rem 2rem', fontSize: '1rem', cursor: 'pointer',
          }}
        >
          Reload Page
        </button>
      </div>
    </div>
  );
}

// Initialize Supabase client
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Apply league branding before first render
document.title = sapsConfig.branding.appName;

const container = document.getElementById('root');
const root = createRoot(container);

root.render(
  <StrictMode>
    <BrowserRouter>
      <DebugLoggingProvider>
        <LeagueProvider config={sapsConfig}>
          <ServiceProvider supabase={supabase}>
            <AuthProvider>
              <ThemeProvider>
                <ErrorBoundary
                  FallbackComponent={ErrorFallback}
                  onReset={() => window.location.reload()}
                >
                  <App />
                </ErrorBoundary>
              </ThemeProvider>
            </AuthProvider>
          </ServiceProvider>
        </LeagueProvider>
      </DebugLoggingProvider>
    </BrowserRouter>
  </StrictMode>
);
