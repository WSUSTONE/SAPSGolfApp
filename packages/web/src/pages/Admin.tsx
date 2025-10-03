// Admin page with new context and layout
import {
  CalendarMonth as CalendarMonthIcon,
  GolfCourse as GolfCourseIcon,
  Event as EventIcon,
  People as PeopleIcon,
  Groups as GroupsIcon,
  Settings as SettingsIcon,
  Link as LinkIcon,
  Sports as SportsIcon,
} from '@mui/icons-material';

// Import new components
import { AdminProvider } from '../contexts/AdminContext';
import AdminLayout from '../components/admin/layout/AdminLayout';
import SeasonManagement from '../components/admin/modules/seasons/SeasonManagement';
import CourseManagement from '../components/admin/modules/courses/CourseManagement';
import ScheduleManagement from '../components/admin/modules/schedule/ScheduleManagement';
import PlayerManagement from '../components/admin/modules/players/PlayerManagement';
import PlayerAuthMapping from '../components/admin/modules/players/PlayerAuthMapping';
import TeamManagement from '../components/admin/modules/teams/TeamManagement';
import MatchManagement from '../components/admin/modules/matches/MatchManagement';
import TestDataTools from '../components/admin/TestDataTools';

const Admin = () => {
  // Define tabs configuration
  const tabConfigs = [
    { 
      label: 'Seasons', 
      icon: <CalendarMonthIcon />, 
      component: <SeasonManagement />
    },
    { 
      label: 'Courses', 
      icon: <GolfCourseIcon />, 
      component: <CourseManagement />
    },
    { 
      label: 'Schedule', 
      icon: <EventIcon />, 
      component: <ScheduleManagement />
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
      label: 'Match Management',
      icon: <SportsIcon />,
      component: <MatchManagement />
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
