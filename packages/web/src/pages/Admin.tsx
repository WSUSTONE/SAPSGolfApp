// Admin page with new context and layout
import {
  CalendarMonth as CalendarMonthIcon,
  GolfCourse as GolfCourseIcon,
  People as PeopleIcon,
  Groups as GroupsIcon,
  Settings as SettingsIcon,
  Link as LinkIcon,
  Sports as SportsIcon,
  ScoreboardOutlined as ScoreIcon,
} from '@mui/icons-material';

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
import AdminScoreEntry from '../components/admin/modules/matches/AdminScoreEntry';
import TestDataTools from '../components/admin/TestDataTools';

const Admin = () => {
  // Define tabs configuration
  const tabConfigs = [
    { 
      label: 'Courses', 
      icon: <GolfCourseIcon />, 
      component: <CourseManagement />
    },
    { 
      label: 'Seasons', 
      icon: <CalendarMonthIcon />, 
      component: <SeasonManagement />
    },
    { 
      label: 'Players',
      icon: <PeopleIcon />,
      component: <PlayerManagement />
    },
    { 
      label: 'Player-Auth Mapping',
      icon: <LinkIcon />,
      component: <PlayerAuthMapping />
    },
    { 
      label: 'Teams',
      icon: <GroupsIcon />,
      component: <TeamManagement />
    },
    { 
      label: 'Match & Schedule',
      icon: <SportsIcon />,
      component: <MatchScheduleManagement />
    },
    { 
      label: 'Player Matches',
      icon: <PeopleIcon />,
      component: <PlayerMatchManagement />
    },
    { 
      label: 'Score Entry',
      icon: <ScoreIcon />,
      component: <AdminScoreEntry />
    },
    { 
      label: 'Test Data', 
      icon: <SettingsIcon />, 
      component: <TestDataTools />
    }
  ];

  return (
    <AdminProvider>
      <AdminLayout tabs={tabConfigs} />
    </AdminProvider>
  );
};

export default Admin;
