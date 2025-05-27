import { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useSupabase } from './contexts/SupabaseContext';
import './App.css';

// Lazy load pages for better performance
import React from 'react';
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const Login = React.lazy(() => import('./pages/Login'));
const Register = React.lazy(() => import('./pages/Register'));
const ResetPassword = React.lazy(() => import('./pages/ResetPassword'));
const Matches = React.lazy(() => import('./pages/Matches'));
const MatchDetails = React.lazy(() => import('./pages/MatchDetails'));
const MatchScorecard = React.lazy(() => import('./pages/MatchScorecard'));
const Teams = React.lazy(() => import('./pages/Teams'));
const Schedule = React.lazy(() => import('./pages/Schedule'));
const Leaderboard = React.lazy(() => import('./pages/Leaderboard'));
const Settings = React.lazy(() => import('./pages/Settings'));
const PlayerSetup = React.lazy(() => import('./pages/PlayerSetup'));
const Admin = React.lazy(() => import('./pages/Admin'));

const PlayerDetails = React.lazy(() => import('./pages/PlayerDetails'));
const TestDataGenerator = React.lazy(() => import('./pages/TestDataGenerator'));
const NotFound = React.lazy(() => import('./pages/NotFound'));

// Tournament-related pages
const Tournaments = React.lazy(() => import('./pages/Tournaments'));
const TournamentDetails = React.lazy(() => import('./pages/TournamentDetails'));
const AdminTournaments = React.lazy(() => import('./pages/admin/Tournaments'));
const TournamentForm = React.lazy(() => import('./pages/admin/TournamentForm'));
const TournamentTeams = React.lazy(() => import('./pages/admin/TournamentTeams'));
const TournamentRounds = React.lazy(() => import('./pages/admin/TournamentRounds'));
const TournamentScores = React.lazy(() => import('./pages/admin/TournamentScores'));

// Course management
const CourseForm = React.lazy(() => import('./pages/admin/CourseForm'));

const Layout = React.lazy(() => import('./components/Layout'));

// Protected route component
const ProtectedRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  
  // Wait for auth to initialize
  if (isLoading) {
    return <div>Loading auth...</div>;
  }
  
  // If no user after loading, redirect
  if (!user) {
    console.log('[PROTECTED ROUTE] No user - redirecting');
    return <Navigate to="/login" replace />;
  }
  
  // Render children with simple error boundary
  return (
    <div>
      {children}
    </div>
  );
};

// Admin route component
const AdminRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div>Loading...</div>;
  }
  
  if (!user || user.app_metadata?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  
  return children;
};

function App() {
  console.log('[APP] Rendering App');

  return (
    <Suspense fallback={<div>Loading...</div>}>
      <Routes>
        {/* Test route - bypasses all auth */}
        <Route path="/test-layout" element={
          <div>
            <h1>Layout Test</h1>
            <Layout />
          </div>
        } />
        
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        
        {/* Protected routes */}
        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          {console.log('[APP] Rendering protected routes')}
          <Route path="/" element={<Dashboard />} />
          <Route path="/player-setup" element={<PlayerSetup />} />
          <Route path="/matches" element={<Matches />} />
          <Route path="/matches/:id" element={<MatchDetails />} />
          <Route path="/matches/:id/scorecard" element={<MatchScorecard />} />
          <Route path="/players/:playerId" element={<PlayerDetails />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/teams/:id" element={<Teams />} />
          <Route path="/schedule" element={<Schedule />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/tournaments" element={<Tournaments />} />
          <Route path="/tournaments/:id" element={<TournamentDetails />} />
        </Route>
        
        {/* Admin routes */}
        <Route element={<AdminRoute><Layout /></AdminRoute>}>
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/tournaments" element={<AdminTournaments />} />
          <Route path="/admin/tournaments/new" element={<TournamentForm />} />
          <Route path="/admin/tournaments/edit/:id" element={<TournamentForm />} />
          <Route path="/admin/tournaments/:id/teams" element={<TournamentTeams />} />
          <Route path="/admin/tournaments/:id/rounds" element={<TournamentRounds />} />
          <Route path="/admin/tournaments/:tournamentId/rounds/:roundId/scores" element={<TournamentScores />} />
          <Route path="/admin/course/:id" element={<CourseForm />} />
          <Route path="/test-data" element={<TestDataGenerator />} />
        </Route>
        
        {/* 404 route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default App;
