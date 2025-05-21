import { Routes, Route, Navigate } from 'react-router-dom';

import Layout from './components/Layout';
import { AuthProvider, useAuth } from './contexts/AuthContext';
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
const PlayerProfile = React.lazy(() => import('./pages/PlayerProfile'));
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

// Protected route component
const ProtectedRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div>Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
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
  return (
    <React.Suspense fallback={<div>Loading...</div>}>
      <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            
            {/* Protected routes */}
            <Route path="/" element={
              <ProtectedRoute>
                <Layout>
                  <Dashboard />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/player-setup" element={
              <ProtectedRoute>
                <Layout>
                  <PlayerSetup />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/matches" element={
              <ProtectedRoute>
                <Layout>
                  <Matches />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/matches/:id" element={
              <ProtectedRoute>
                <Layout>
                  <MatchDetails />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/matches/:id/scorecard" element={
              <ProtectedRoute>
                <Layout>
                  <MatchScorecard />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/players/:playerId" element={
              <ProtectedRoute>
                <Layout>
                  <PlayerDetails />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/teams" element={
              <ProtectedRoute>
                <Layout>
                  <Teams />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/teams/:id" element={
              <ProtectedRoute>
                <Layout>
                  <Teams />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/schedule" element={
              <ProtectedRoute>
                <Layout>
                  <Schedule />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/leaderboard" element={
              <ProtectedRoute>
                <Layout>
                  <Leaderboard />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/settings" element={
              <ProtectedRoute>
                <Layout>
                  <Settings />
                </Layout>
              </ProtectedRoute>
            } />
            
            {/* Player Profile routes */}
            <Route path="/player/:id" element={
              <ProtectedRoute>
                <Layout>
                  <PlayerProfile />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/profile" element={
              <ProtectedRoute>
                <Layout>
                  <PlayerProfile />
                </Layout>
              </ProtectedRoute>
            } />
            
            {/* Tournament routes */}
            <Route path="/tournaments" element={
              <ProtectedRoute>
                <Layout>
                  <Tournaments />
                </Layout>
              </ProtectedRoute>
            } />
            <Route path="/tournaments/:id" element={
              <ProtectedRoute>
                <Layout>
                  <TournamentDetails />
                </Layout>
              </ProtectedRoute>
            } />
            
            {/* Admin routes */}
            <Route path="/admin" element={
              <AdminRoute>
                <Layout>
                  <Admin />
                </Layout>
              </AdminRoute>
            } />
            
            {/* Admin Tournament routes */}
            <Route path="/admin/tournaments" element={
              <AdminRoute>
                <Layout>
                  <AdminTournaments />
                </Layout>
              </AdminRoute>
            } />
            <Route path="/admin/tournaments/new" element={
              <AdminRoute>
                <Layout>
                  <TournamentForm />
                </Layout>
              </AdminRoute>
            } />
            <Route path="/admin/tournaments/edit/:id" element={
              <AdminRoute>
                <Layout>
                  <TournamentForm />
                </Layout>
              </AdminRoute>
            } />
            <Route path="/admin/tournaments/:id/teams" element={
              <AdminRoute>
                <Layout>
                  <TournamentTeams />
                </Layout>
              </AdminRoute>
            } />
            <Route path="/admin/tournaments/:id/rounds" element={
              <AdminRoute>
                <Layout>
                  <TournamentRounds />
                </Layout>
              </AdminRoute>
            } />
            <Route path="/admin/tournaments/:tournamentId/rounds/:roundId/scores" element={
              <AdminRoute>
                <Layout>
                  <TournamentScores />
                </Layout>
              </AdminRoute>
            } />
            
            {/* Course Management */}
            <Route path="/admin/course/:id" element={
              <AdminRoute>
                <Layout>
                  <CourseForm />
                </Layout>
              </AdminRoute>
            } />
            
            {/* Test Data Generator */}
            <Route path="/test-data" element={
              <AdminRoute>
                <Layout>
                  <TestDataGenerator />
                </Layout>
              </AdminRoute>
            } />
            
            {/* 404 route */}
            <Route path="*" element={<NotFound />} />
      </Routes>
    </React.Suspense>
  );
}

export default App
