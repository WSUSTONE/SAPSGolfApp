// Admin page with new context and layout
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { CircularProgress } from '@mui/material';
import {
  CalendarMonth as CalendarMonthIcon,
  GolfCourse as GolfCourseIcon,
  People as PeopleIcon,
  Groups as GroupsIcon,
  Link as LinkIcon,
  Sports as SportsIcon,
  ScoreboardOutlined as ScoreIcon,
  Tune as TuneIcon,
  SystemUpdate as SystemUpdateIcon,
  EmojiEvents as EmojiEventsIcon,
  Visibility as VisibilityIcon,
  SupportAgent as SupportAgentIcon,
  Description as DescriptionIcon,
  Build as BuildIcon,
  Campaign as CampaignIcon,
  Gavel as GavelIcon,
  Accessibility as AccessibilityIcon,
  Notifications as NotificationsIcon,
  AccountBalance as AccountBalanceIcon,
  SwapHoriz as SwapHorizIcon,
  Casino as CasinoIcon,
  EventBusy as EventBusyIcon,
  CloudUpload as CloudUploadIcon,
  Leaderboard as LeaderboardIcon,
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useLeague } from '../contexts/LeagueContext';

// Import new components
import { AdminProvider } from '../contexts/AdminContext';
import AdminLayout from '../components/admin/layout/AdminLayout';
import SeasonManagement from '../components/admin/modules/seasons/SeasonManagement';
import CourseManagement from '../components/admin/modules/courses/CourseManagement';
import PlayerManagement from '../components/admin/modules/players/PlayerManagement';
import PlayerAuthMapping from '../components/admin/modules/players/PlayerAuthMapping';
import TeamManagement from '../components/admin/modules/teams/TeamManagement';
import MatchScheduleManagement from '../components/admin/modules/matches/MatchScheduleManagement';
import PlayerMatchManagement from '../components/admin/modules/matches/PlayerMatchManagement';
import NineSideManagement from '../components/admin/modules/matches/NineSideManagement';
import AdminScoreEntry from '../components/admin/modules/matches/AdminScoreEntry';
import TestDataTools from '../components/admin/TestDataTools';
import DocumentsManagement from '../components/admin/modules/documents/DocumentsManagement';
import FlyersManagement from '../components/admin/modules/flyers/FlyersManagement';
import SystemSettings from '../components/admin/modules/system/SystemSettings';
import AppReleasesManagement from '../components/admin/modules/system/AppReleasesManagement';
import AdminTournaments from './admin/Tournaments';
import ActiveUsersPanel from '../components/admin/ActiveUsersPanel';
import FeedbackManagement from '../components/admin/modules/feedback/FeedbackManagement';
import BannerManagement from './admin/BannerManagement';
import DraftManagement from '../components/admin/modules/drafts/DraftManagement';
import HandicapManagement from '../components/admin/modules/players/HandicapManagement';
import AbsenceReport from '../components/admin/modules/players/AbsenceReport';
import WeeklyResults from '../components/admin/modules/matches/WeeklyResults';
import PotGamesManagement from '../components/admin/modules/players/PotGamesManagement';
import NotificationManagement from '../components/admin/modules/notifications/NotificationManagement';
import BoardMemberManagement from '../components/admin/modules/board/BoardMemberManagement';
const HistoricalTournament9hImport = lazy(() => import('../components/admin/modules/tournaments/HistoricalTournament9hImport'));

const Admin = () => {
  const { features, pages } = useLeague();

  // Define tabs configuration
  const tabConfigs = useMemo(() => ([
    {
      label: 'Courses',
      icon: <GolfCourseIcon />,
      component: <CourseManagement />,
      slug: 'courses',
    },
    {
      label: 'Seasons',
      icon: <CalendarMonthIcon />,
      component: <SeasonManagement />,
      slug: 'seasons',
    },
    {
      label: 'Tournaments',
      icon: <EmojiEventsIcon />,
      component: <AdminTournaments />,
      slug: 'tournaments',
    },
    {
      label: 'Players',
      icon: <PeopleIcon />,
      component: <PlayerManagement />,
      slug: 'players',
      showAppBarTitle: false,
    },
    {
      label: 'Pot Games',
      icon: <CasinoIcon />,
      component: <PotGamesManagement />,
      slug: 'pot-games',
    },
    {
      label: 'Player-Auth Mapping',
      icon: <LinkIcon />,
      component: <PlayerAuthMapping />,
      slug: 'player-auth',
    },
    ...(features.teams ? [{
      label: 'Teams',
      icon: <GroupsIcon />,
      component: <TeamManagement />,
      slug: 'teams',
    }] : []),
    ...(features.headToHeadMatchPlay ? [{
      label: 'Match & Schedule',
      icon: <SportsIcon />,
      component: <MatchScheduleManagement />,
      slug: 'match-schedule',
    }] : []),
    ...(features.headToHeadMatchPlay ? [{
      label: 'Player Matches',
      icon: <PeopleIcon />,
      component: <PlayerMatchManagement />,
      slug: 'player-matches',
    }] : []),
    ...(features.headToHeadMatchPlay ? [{
      label: 'Nine-Side Management',
      icon: <SwapHorizIcon />,
      component: <NineSideManagement />,
      slug: 'nine-side',
    }] : []),
    ...(pages.rulesAndBylaws ? [{
      label: 'Documents',
      icon: <DescriptionIcon />,
      component: <DocumentsManagement />,
      slug: 'documents',
    }] : []),
    {
      label: 'Flyers',
      icon: <CloudUploadIcon />,
      component: <FlyersManagement />,
      slug: 'flyers',
    },
    ...(features.headToHeadMatchPlay ? [{
      label: 'Score Entry',
      icon: <ScoreIcon />,
      component: <AdminScoreEntry />,
      slug: 'score-entry',
      showAppBarTitle: false,
    }] : []),
    {
      label: 'Test Data',
      icon: <BuildIcon />,
      component: <TestDataTools />,
      slug: 'test-data',
    },
    {
      label: 'System Settings',
      icon: <TuneIcon />,
      component: <SystemSettings />,
      slug: 'system-settings',
    },
    {
      label: 'App Releases',
      icon: <SystemUpdateIcon />,
      component: <AppReleasesManagement />,
      slug: 'app-releases',
    },
    {
      label: 'Active Users',
      icon: <VisibilityIcon />,
      component: <ActiveUsersPanel />,
      slug: 'active-users',
    },
    {
      label: 'Feedback',
      icon: <SupportAgentIcon />,
      component: <FeedbackManagement />,
      slug: 'feedback',
    },
    {
      label: 'Banners',
      icon: <CampaignIcon />,
      component: <BannerManagement />,
      slug: 'banners',
    },
    ...(features.teamDraft ? [{
      label: 'Drafts',
      icon: <GavelIcon />,
      component: <DraftManagement />,
      slug: 'drafts',
    }] : []),
    {
      label: 'Handicaps',
      icon: <AccessibilityIcon />,
      component: <HandicapManagement />,
      slug: 'handicaps',
    },
    {
      label: 'Weekly Results',
      icon: <LeaderboardIcon />,
      component: <WeeklyResults />,
      slug: 'weekly-results',
    },
    {
      label: 'Absences',
      icon: <EventBusyIcon />,
      component: <AbsenceReport />,
      slug: 'absences',
    },
    {
      label: 'Notifications',
      icon: <NotificationsIcon />,
      component: <NotificationManagement />,
      slug: 'notifications',
    },
    ...(pages.rulesAndBylaws ? [{
      label: 'Board Members',
      icon: <AccountBalanceIcon />,
      component: <BoardMemberManagement />,
      slug: 'board-members',
    }] : []),
    {
      label: 'Historical Scores',
      icon: <EmojiEventsIcon />,
      component: <Suspense fallback={<CircularProgress />}><HistoricalTournament9hImport /></Suspense>,
      slug: 'historical-scores',
    },
  ]), [features, pages]);

  const defaultSlug = tabConfigs[0]?.slug ?? 'courses';
  const navigate = useNavigate();
  const { section } = useParams<{ section?: string }>();

  const isValidSlug = section ? tabConfigs.some((tab) => tab.slug === section) : false;
  const activeSlug = isValidSlug ? (section as string) : defaultSlug;

  useEffect(() => {
    if (!section || !isValidSlug) {
      navigate(`/admin/${defaultSlug}`, { replace: true });
    }
  }, [section, isValidSlug, navigate, defaultSlug]);

  const handleTabChange = (slug: string) => {
    if (slug !== section) {
      navigate(`/admin/${slug}`);
    }
  };

  return (
    <AdminProvider>
      <AdminLayout tabs={tabConfigs} activeSlug={activeSlug} onTabChange={handleTabChange} />
    </AdminProvider>
  );
};

export default Admin;
