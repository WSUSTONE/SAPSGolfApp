import React, { useState } from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  Stack,
  Chip,
  Divider,
  Tab,
  Tabs,
} from '@mui/material';
import {
  SportsGolf as SportsGolfIcon,
  EmojiEvents as EmojiEventsIcon,
  People as PeopleIcon,
  CalendarMonth as CalendarIcon,
  Leaderboard as LeaderboardIcon,
  CameraAlt as CameraAltIcon,
  PhoneIphone as PhoneIcon,
  Notifications as NotificationsIcon,
  History as HistoryIcon,
  GolfCourse as GolfCourseIcon,
  AdminPanelSettings as AdminIcon,
  ManageAccounts as ManageAccountsIcon,
  Schedule as ScheduleIcon,
  BarChart as BarChartIcon,
  Settings as SettingsIcon,
  Groups as GroupsIcon,
  Gavel as GavelIcon,
  Campaign as CampaignIcon,
  EmojiEvents as TrophyIcon,
  Chat as ChatIcon,
  Handshake as HandshakeIcon,
} from '@mui/icons-material';

interface FeatureCard {
  icon: React.ReactNode;
  title: string;
  description: string;
  chips?: string[];
}

const playerFeatures: FeatureCard[] = [
  {
    icon: <SportsGolfIcon fontSize="large" color="primary" />,
    title: 'Live Scorecard Entry',
    description:
      'Enter hole-by-hole scores directly from your phone or browser during your round. Scores update in real time with automatic net score and points calculation based on your handicap.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <EmojiEventsIcon fontSize="large" color="primary" />,
    title: 'Points & Match Results',
    description:
      'Custom match scoring and point calculation is handled automatically per hole. See your running match result, final points tally, and who won — no manual math required.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <CameraAltIcon fontSize="large" color="primary" />,
    title: 'Scorecard Photo Upload',
    description:
      'Snap a photo of your paper scorecard and attach it directly to your match. Both players can view the uploaded photo as a reference when confirming scores.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <HandshakeIcon fontSize="large" color="primary" />,
    title: 'Score Confirmation',
    description:
      'Both players confirm the scorecard independently before a match is marked complete. This two-step confirmation prevents disputes and ensures accuracy.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <CalendarIcon fontSize="large" color="primary" />,
    title: 'Match Schedule',
    description:
      'View your full season schedule at a glance — upcoming matches, tee times, course assignments, and which nine you\'re playing. Never miss a tee time.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <LeaderboardIcon fontSize="large" color="primary" />,
    title: 'Live Leaderboard',
    description:
      'Track standings across the entire league in real time. See team rankings, individual point totals, and how you stack up against the rest of the field.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <HistoryIcon fontSize="large" color="primary" />,
    title: 'Historical Stats & Seasons',
    description:
      'Browse past season results, match history, and player performance trends. Season recaps are preserved so you can always look back at how previous years played out.',
    chips: ['Web'],
  },
  {
    icon: <GolfCourseIcon fontSize="large" color="primary" />,
    title: 'Handicap Tracking',
    description:
      'Your handicap index is calculated automatically from your last 20 nine-hole rounds using a USGA-compliant differential formula. No spreadsheets required.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <PeopleIcon fontSize="large" color="primary" />,
    title: 'Player Profiles',
    description:
      'Each player has a profile showing their handicap index, years active, contact info, and match history. Tap any player in the app to view their card.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <TrophyIcon fontSize="large" color="primary" />,
    title: 'Tournaments',
    description:
      'Participate in special tournament events including Team Cup sessions with scramble, best ball, and singles formats. Scores and standings are tracked separately from regular season play.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <NotificationsIcon fontSize="large" color="primary" />,
    title: 'Push Notifications',
    description:
      'Get notified about upcoming matches, tee time changes, score postings, and admin announcements — right on your phone. Control exactly which alerts you receive in Settings.',
    chips: ['Mobile'],
  },
  {
    icon: <PhoneIcon fontSize="large" color="primary" />,
    title: 'Mobile App',
    description:
      'A dedicated iOS and Android app gives you full access to scoring, schedules, and your profile on the go. Optimized for use on the course — even in landscape mode.',
    chips: ['Mobile'],
  },
  {
    icon: <EmojiEventsIcon fontSize="large" color="primary" />,
    title: 'Annual Draft',
    description:
      'Participate in the annual player draft live from the app. Watch picks happen in real time, see which team you\'re drafted to, and follow the full draft board as it unfolds.',
    chips: ['Web', 'Mobile'],
  },
  {
    icon: <ChatIcon fontSize="large" color="primary" />,
    title: 'AI Assistant',
    description:
      'An in-app chat assistant can answer questions about your schedule, scores, rules, and how to use the app — available any time from the web interface.',
    chips: ['Web'],
  },
  {
    icon: <GavelIcon fontSize="large" color="primary" />,
    title: 'Rules, Bylaws & Documents',
    description:
      'Access the official SAPS Code of Conduct, Rules, and Bylaws directly in the app. Admins can upload updated PDFs and they\'re immediately available to all members.',
    chips: ['Web'],
  },
];

const adminFeatures: FeatureCard[] = [
  {
    icon: <ScheduleIcon fontSize="large" color="secondary" />,
    title: 'Match Scheduling & Generation',
    description:
      'Generate a full week\'s player matchups from team rosters with a single action. Set tee times, gaps between groups, and which nine each pairing plays. Tee times are assigned automatically.',
    chips: ['Match Management'],
  },
  {
    icon: <ManageAccountsIcon fontSize="large" color="secondary" />,
    title: 'Player Management',
    description:
      'Create, edit, and deactivate player accounts. Approve new signups, update handicap indexes, manage contact info, and merge duplicate player records when needed.',
    chips: ['Players'],
  },
  {
    icon: <GroupsIcon fontSize="large" color="secondary" />,
    title: 'Team Roster Management',
    description:
      'Build and edit team rosters with drag-and-drop position assignment. Positions are auto-sorted by handicap index. Roster changes propagate automatically to upcoming scheduled matches.',
    chips: ['Teams'],
  },
  {
    icon: <BarChartIcon fontSize="large" color="secondary" />,
    title: 'Score & Handicap Administration',
    description:
      'Override scores, confirm both sides of a scorecard, reopen completed matches, and batch-update player handicaps. Full admin control over match data without RLS restrictions.',
    chips: ['Scoring', 'Handicaps'],
  },
  {
    icon: <GolfCourseIcon fontSize="large" color="secondary" />,
    title: 'Course & Tee Management',
    description:
      'Add and edit golf courses with full hole-by-hole data — par, yardage, stroke index, and tee ratings/slopes for Blue, White, and Yellow tees. Supports age-adjusted tee preferences.',
    chips: ['Courses'],
  },
  {
    icon: <TrophyIcon fontSize="large" color="secondary" />,
    title: 'Tournament Administration',
    description:
      'Create and manage tournaments with multiple formats (scramble, best ball, singles, foursomes). Assign teams, set up rounds, enter scores, and publish standings — all from the admin panel.',
    chips: ['Tournaments'],
  },
  {
    icon: <EmojiEventsIcon fontSize="large" color="secondary" />,
    title: 'Draft Management',
    description:
      'Run the annual player draft live from the app. The draft board tracks picks in real time, enforces turn order, and notifies players when it\'s their team\'s pick.',
    chips: ['Draft'],
  },
  {
    icon: <CampaignIcon fontSize="large" color="secondary" />,
    title: 'Banner Announcements',
    description:
      'Post league-wide announcements that appear as banners across web and mobile. Schedule start/end dates, set severity levels, and configure auto-dismiss timing.',
    chips: ['Communications'],
  },
  {
    icon: <SettingsIcon fontSize="large" color="secondary" />,
    title: 'Season Management',
    description:
      'Create and configure seasons, manage signups and payment tracking, finalize season recaps, and reset data for the next year. Season-end snapshots preserve all historical results.',
    chips: ['Season'],
  },
  {
    icon: <AdminIcon fontSize="large" color="secondary" />,
    title: 'Admin Mode & Impersonation',
    description:
      'Toggle admin mode to access elevated controls without leaving the regular app view. Impersonate any player to troubleshoot issues from their perspective — with a clear banner always visible.',
    chips: ['Admin Tools'],
  },
  {
    icon: <GavelIcon fontSize="large" color="secondary" />,
    title: 'Document Publishing',
    description:
      'Upload official PDFs (Code of Conduct, Rules, Bylaws) directly from the admin panel. New versions are immediately available to all members in the web and mobile apps.',
    chips: ['Documents'],
  },
  {
    icon: <NotificationsIcon fontSize="large" color="secondary" />,
    title: 'Push Notification Management',
    description:
      'Send targeted or broadcast push notifications to players for match reminders, tee time changes, score postings, and custom admin messages.',
    chips: ['Notifications'],
  },
];

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => (
  <div role="tabpanel" hidden={value !== index}>
    {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
  </div>
);

const FeatureGrid: React.FC<{ features: FeatureCard[]; chipColor?: 'primary' | 'secondary' }> = ({
  features,
  chipColor = 'primary',
}) => (
  <Grid container spacing={3}>
    {features.map((feature) => (
      <Grid item xs={12} sm={6} md={4} key={feature.title}>
        <Paper
          elevation={2}
          sx={{
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            borderRadius: 2,
            transition: 'box-shadow 0.2s',
            '&:hover': { boxShadow: 6 },
          }}
        >
          <Box>{feature.icon}</Box>
          <Typography variant="h6" fontWeight={700} lineHeight={1.3}>
            {feature.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            {feature.description}
          </Typography>
          {feature.chips && feature.chips.length > 0 && (
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {feature.chips.map((chip) => (
                <Chip
                  key={chip}
                  label={chip}
                  size="small"
                  color={chipColor}
                  variant="outlined"
                />
              ))}
            </Stack>
          )}
        </Paper>
      </Grid>
    ))}
  </Grid>
);

const Features: React.FC = () => {
  const [tab, setTab] = useState(0);

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1200, mx: 'auto' }}>
      {/* Header */}
      <Stack spacing={1} sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" fontWeight={800}>
          SAPS Golf App — Features
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 680 }}>
          Everything the SAPS Golf League needs to run a season — from live scoring on the course
          to full league administration — in one place on web and mobile.
        </Typography>
      </Stack>

      <Divider sx={{ mb: 3 }} />

      {/* Tabs */}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ mb: 1 }}
        textColor="primary"
        indicatorColor="primary"
      >
        <Tab
          label={
            <Stack direction="row" spacing={1} alignItems="center">
              <SportsGolfIcon fontSize="small" />
              <span>Player Features</span>
            </Stack>
          }
        />
        <Tab
          label={
            <Stack direction="row" spacing={1} alignItems="center">
              <AdminIcon fontSize="small" />
              <span>Admin Capabilities</span>
            </Stack>
          }
        />
      </Tabs>

      <TabPanel value={tab} index={0}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {playerFeatures.length} features available to all league members.
        </Typography>
        <FeatureGrid features={playerFeatures} chipColor="primary" />
      </TabPanel>

      <TabPanel value={tab} index={1}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {adminFeatures.length} tools available to league administrators.
        </Typography>
        <FeatureGrid features={adminFeatures} chipColor="secondary" />
      </TabPanel>
    </Box>
  );
};

export default Features;
