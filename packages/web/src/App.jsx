import { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import './App.css';
import { ServiceProvider } from './contexts/ServiceContext';
import { useAuth } from './contexts/AuthContext';
import { AdminProvider } from './contexts/AdminContext';
import { useLeague } from './contexts/LeagueContext';

// Lazy load pages for better performance
import React from 'react';
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const Login = React.lazy(() => import('./pages/Login'));
const Register = React.lazy(() => import('./pages/Register'));
const ClaimPlayer = React.lazy(() => import('./pages/ClaimPlayer'));
const ResetPassword = React.lazy(() => import('./pages/ResetPassword'));
const UpdatePassword = React.lazy(() => import('./pages/UpdatePassword'));
const Matches = React.lazy(() => import('./pages/Matches'));
const MatchDetails = React.lazy(() => import('./pages/MatchDetails'));
const MatchScorecard = React.lazy(() => import('./components/match/MatchScorecard'));
const Teams = React.lazy(() => import('./pages/Teams'));
const Schedule = React.lazy(() => import('./pages/Schedule'));
const Leaderboard = React.lazy(() => import('./pages/Leaderboard'));
const IndexHistory = React.lazy(() => import('./pages/IndexHistory'));
const HistoricalStats = React.lazy(() => import('./pages/HistoricalStats'));
const PlayerSetup = React.lazy(() => import('./pages/PlayerSetup'));
const Admin = React.lazy(() => import('./pages/Admin'));
const PlayerDetails = React.lazy(() => import('./pages/PlayerDetails'));
const PlayerDirectory = React.lazy(() => import('./pages/PlayerDirectory'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const RulesandBylawsPage = React.lazy(() => import('./pages/RulesandBylaws'));
const CodeOfConductPage = React.lazy(() => import('./pages/CodeOfConduct'));
const RulesPage = React.lazy(() => import('./pages/Rules'));
const BylawsPage = React.lazy(() => import('./pages/Bylaws'));
const MeetingMinutesPage = React.lazy(() => import('./pages/MeetingMinutes'));
// Tournament-related pages
const Tournaments = React.lazy(() => import('./pages/Tournaments'));
const TournamentDetails = React.lazy(() => import('./pages/TournamentDetails'));
const TournamentSessionMatch = React.lazy(() => import('./pages/TournamentSessionMatch'));
const TournamentForm = React.lazy(() => import('./pages/admin/TournamentForm'));
const AdminTournamentHub = React.lazy(() => import('./pages/admin/AdminTournamentHub'));
const TournamentTeams = React.lazy(() => import('./pages/admin/TournamentTeams'));
const TournamentRounds = React.lazy(() => import('./pages/admin/TournamentRounds'));
const TournamentScores = React.lazy(() => import('./pages/admin/TournamentScores'));
const HorseRaceManagement = React.lazy(() => import('./pages/admin/HorseRaceManagement'));
const TournamentScorecardViewer = React.lazy(() => import('./pages/TournamentScorecardViewer'));
const TeamScorecard = React.lazy(() => import('./pages/TeamScorecard'));
const TeamScorecardB3O4 = React.lazy(() => import('./pages/TeamScorecardB3O4'));
const WeeklyTeeSheet = React.lazy(() => import('./pages/WeeklyTeeSheet'));
const SessionMatchScorecard = React.lazy(() => import('./pages/admin/SessionMatchScorecard'));
const TeeSheetBuilder = React.lazy(() => import('./pages/admin/TeeSheetBuilder'));
const PlayingGroupScorecard = React.lazy(() => import('./pages/PlayingGroupScorecard'));
const DraftView = React.lazy(() => import('./pages/admin/DraftView'));
const TournamentDraftView = React.lazy(() => import('./pages/TournamentDraftView'));
const Playoffs = React.lazy(() => import('./pages/Playoffs'));
const PlayerMerge = React.lazy(() => import('./pages/admin/PlayerMerge'));
const Season = React.lazy(() => import('./pages/Season'));
const TournamentSignup = React.lazy(() => import('./pages/TournamentSignup'));
const BestBallLeaderboard = React.lazy(() => import('./pages/BestBallLeaderboard'));
const DraftGuide = React.lazy(() => import('./pages/DraftGuide'));
const GetMobileApp = React.lazy(() => import('./pages/GetMobileApp'));

// How-To pages
const HowTos = React.lazy(() => import('./pages/HowTos'));
const PlayerQuickStart = React.lazy(() => import('./pages/PlayerQuickStart'));
const Support = React.lazy(() => import('./pages/Support'));
const Features = React.lazy(() => import('./pages/Features'));

// Course management
const CourseForm = React.lazy(() => import('./pages/admin/CourseForm'));

// Flyers/Documents
const Flyers = React.lazy(() => import('./pages/Flyers'));
const FlyersManagement = React.lazy(() => import('./components/admin/modules/flyers/FlyersManagement'));

const Layout = React.lazy(() => import('./components/Layout'));
const UnprotectedLayout = React.lazy(() => import('./components/UnprotectedLayout'));
const Privacy = React.lazy(() => import('./pages/Privacy'));

// Protected route component
const ProtectedRoute = ({ children }) => {
  const { user, player, isLoading } = useAuth();
  const location = useLocation();
  
  // Wait for auth to initialize
  if (isLoading) {
    return <div>Loading auth...</div>;
  }
  
  // If no user after loading, redirect to login
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  
  // If user exists but no player profile, redirect to player setup
  if (user && !player && !location.pathname.startsWith('/player-setup')) {
    return <Navigate to="/player-setup" replace state={{ from: location }} />;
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
  const { user, isAdmin, isLoading } = useAuth();
  
  if (isLoading) {
    return <div>Loading...</div>;
  }
  
  if (!user || !isAdmin) {
    return <Navigate to="/" replace />;
  }
  
  return children;
};

function App() {
  const { pages, features } = useLeague();
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/claim-player" element={<ClaimPlayer />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="/privacy" element={
          <UnprotectedLayout maxWidth={false}>
            <Privacy />
          </UnprotectedLayout>
        } />
        <Route path="/policy" element={
          <UnprotectedLayout maxWidth={false}>
            <Privacy />
          </UnprotectedLayout>
        } />
        <Route path="/support" element={
          <UnprotectedLayout maxWidth={false}>
            <Support />
          </UnprotectedLayout>
        } />
        
        {/* Player setup route - accessible after registration */}
        <Route path="/player-setup" element={
          <UnprotectedLayout>
            <PlayerSetup />
          </UnprotectedLayout>
        } />
        
        {/* Protected routes */}
        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/get-mobile-app" element={<GetMobileApp />} />
          {features.headToHeadMatchPlay && <Route path="/matches" element={<Matches />} />}
          {features.headToHeadMatchPlay && <Route path="/matchDetails/:id" element={<MatchDetails />} />}
          {features.headToHeadMatchPlay && <Route path="/matchDetails/:id/scorecard" element={<MatchScorecard />} />}
          <Route path="/players" element={<PlayerDirectory />} />
          <Route path="/players/:playerId" element={<PlayerDetails />} />
          {features.teams && <Route path="/teams" element={<Teams />} />}
          {features.teams && <Route path="/teams/:id" element={<Teams />} />}
          {features.headToHeadMatchPlay && <Route path="/schedule" element={<Schedule />} />}
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/index-history" element={<IndexHistory />} />
          <Route path="/historical-stats" element={<HistoricalStats />} />
          <Route path="/historical-stats/:seasonId" element={<HistoricalStats />} />
          {pages.rulesAndBylaws && <Route path="/rulesandbylaws" element={<RulesandBylawsPage />} />}
          {pages.rulesAndBylaws && <Route path="/code-of-conduct" element={<CodeOfConductPage />} />}
          {pages.rulesAndBylaws && <Route path="/rules" element={<RulesPage />} />}
          {pages.rulesAndBylaws && <Route path="/bylaws" element={<BylawsPage />} />}
          <Route path="/tournaments" element={<Tournaments />} />
          <Route path="/tournaments/:id" element={<TournamentDetails />} />
          <Route path="/weekly-tee-sheet" element={<WeeklyTeeSheet />} />
          <Route path="/tournaments/:tournamentId/rounds/:roundId/scores" element={<TournamentScorecardViewer />} />
          <Route path="/tournaments/:tournamentId/rounds/:roundId/enter" element={<TeamScorecard />} />
          <Route path="/tournaments/:tournamentId/rounds/:roundId/team/:teamId/enter" element={<TeamScorecard />} />
          <Route path="/tournaments/:tournamentId/rounds/:roundId/team/:teamId/scorecard-b3o4" element={<TeamScorecardB3O4 />} />
          <Route path="/tournaments/:tournamentId/rounds/:roundId/group/:groupId" element={<PlayingGroupScorecard />} />
          {features.headToHeadMatchPlay && <Route path="/tournaments/:tournamentId/session-match/:sessionMatchId" element={<TournamentSessionMatch />} />}
          <Route path="/how-tos" element={<HowTos />} />
          <Route path="/features" element={<Features />} />
          <Route path="/how-tos/player-quick-start" element={<PlayerQuickStart />} />
          <Route path="/flyers" element={<Flyers />} />
          {features.teamDraft && <Route path="/draft/:draftId" element={<DraftView />} />}
          {features.teamDraft && <Route path="/admin/draft/:draftId" element={<DraftView />} />}
          {pages.seasonSignup && <Route path="/season" element={<Season />} />}
          <Route path="/tournament-signup" element={<TournamentSignup />} />
          <Route path="/tournament-draft/:tournamentId" element={<TournamentDraftView />} />
          <Route path="/tournaments/:id/best-ball-leaderboard" element={<BestBallLeaderboard />} />
          <Route path="/playoffs" element={<Playoffs />} />
          <Route path="/draft-guide" element={<DraftGuide />} />
        </Route>
        
        {/* Admin panel routes - Admin component has its own AdminLayout, no need for Layout wrapper */}
        <Route path="/admin" element={<AdminRoute><Navigate to="/admin/courses" replace /></AdminRoute>} />
        <Route path="/admin/:section" element={<AdminRoute><Admin /></AdminRoute>} />
        
        {/* Admin sub-pages that need the regular Layout */}
        <Route element={(
          <AdminRoute>
            <AdminProvider>
              <Layout />
            </AdminProvider>
          </AdminRoute>
        )}>
          {pages.meetingMinutes && <Route path="/admin/meeting-minutes" element={<MeetingMinutesPage />} />}
          <Route path="/admin/flyers" element={<FlyersManagement />} />
          <Route path="/admin/tournaments/new" element={<TournamentForm />} />
          <Route path="/admin/tournaments/edit/:id" element={<TournamentForm />} />
          <Route path="/admin/tournaments/:id" element={<AdminTournamentHub />} />
          <Route path="/admin/tournaments/:id/teams" element={<TournamentTeams />} />
          <Route path="/admin/tournaments/:id/rounds" element={<TournamentRounds />} />
          <Route path="/admin/tournaments/:id/horse-race" element={<HorseRaceManagement />} />
          <Route path="/admin/tournaments/:tournamentId/rounds/:roundId/scores" element={<TournamentScores />} />
          <Route path="/admin/tournaments/:id/rounds/:roundId/tee-sheet" element={<TeeSheetBuilder />} />
          {features.headToHeadMatchPlay && <Route path="/admin/tournaments/:tournamentId/session-match/:sessionMatchId/scorecard" element={<SessionMatchScorecard />} />}
          <Route path="/admin/course/:id" element={<CourseForm />} />
          <Route path="/admin/players/merge" element={<PlayerMerge />} />
        </Route>
        
        {/* 404 route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default App;
