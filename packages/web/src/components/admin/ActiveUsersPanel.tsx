import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  CircularProgress,
  IconButton,
  Tooltip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  Grid,
  alpha,
  Button,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Circle as CircleIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { formatDistanceToNow } from 'date-fns';
import SearchableTable from './common/SearchableTable';
import AdminHero from './common/AdminHero';
import {
  adminTableSurfaceSx,
} from './common/adminModernStyles';
import { getAdminButtonStyles, getAdminFormStyles } from './common/adminThemeColors';

interface ActiveUser {
  user_id: string;
  player_id: string | null;
  player_name: string | null;
  email: string;
  team_name: string | null;
  last_sign_in_at: string;
  session_created_at: string;
  is_online: boolean;
}

interface ActivitySummary {
  total_users: number;
  users_online_now: number;
  users_active_today: number;
  users_active_this_week: number;
}

export const ActiveUsersPanel: React.FC = () => {
  const supabase = useSupabase();
  
  // Get centralized button and form styles
  const buttonStyles = getAdminButtonStyles('green');
  const formStyles = getAdminFormStyles('green');
  
  const [users, setUsers] = useState<ActiveUser[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoursFilter, setHoursFilter] = useState(24);

  const fetchActiveUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch active users (cast to any since RPC not in generated types yet)
      const { data: usersData, error: usersError } = await (supabase as any).rpc(
        'get_active_users',
        { p_hours_ago: hoursFilter }
      );

      if (usersError) {
        console.error('Error fetching active users:', usersError);
      } else {
        setUsers((usersData as ActiveUser[]) || []);
      }

      // Fetch summary
      const { data: summaryData, error: summaryError } = await (supabase as any).rpc(
        'get_user_activity_summary'
      );

      if (summaryError) {
        console.error('Error fetching activity summary:', summaryError);
      } else if (summaryData && Array.isArray(summaryData) && summaryData.length > 0) {
        setSummary(summaryData[0] as ActivitySummary);
      }
    } catch (error) {
      console.error('Error fetching active users:', error);
    } finally {
      setLoading(false);
    }
  }, [supabase, hoursFilter]);

  useEffect(() => {
    fetchActiveUsers();
    // Auto-refresh every 2 minutes
    const interval = setInterval(fetchActiveUsers, 120000);
    return () => clearInterval(interval);
  }, [fetchActiveUsers]);

  const formatTime = (dateString: string) => {
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true });
    } catch {
      return 'Unknown';
    }
  };

  return (
    <>
      <AdminHero
        title="Active Users"
        subtitle="Monitor user activity, online status, and session information across different time ranges"
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <FormControl size="small" sx={formStyles.formControl}>
              <InputLabel>Time Range</InputLabel>
              <Select
                value={hoursFilter}
                label="Time Range"
                onChange={(e) => setHoursFilter(Number(e.target.value))}
              >
                <MenuItem value={1}>Last Hour</MenuItem>
                <MenuItem value={6}>Last 6 Hours</MenuItem>
                <MenuItem value={24}>Last 24 Hours</MenuItem>
                <MenuItem value={48}>Last 48 Hours</MenuItem>
                <MenuItem value={168}>Last Week</MenuItem>
              </Select>
            </FormControl>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RefreshIcon />}
              onClick={fetchActiveUsers}
              disabled={loading}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Refresh
            </Button>
            {loading && <CircularProgress size={20} />}
          </Box>
        }
      />

      {/* Summary Cards */}
      {summary && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} sm={3}>
            <Card>
              <CardContent sx={{ textAlign: 'center', py: 2 }}>
                <Typography variant="h4" color="success.main">
                  {summary.users_online_now}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Online Now
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={3}>
            <Card>
              <CardContent sx={{ textAlign: 'center', py: 2 }}>
                <Typography variant="h4" color="primary.main">
                  {summary.users_active_today}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Active Today
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={3}>
            <Card>
              <CardContent sx={{ textAlign: 'center', py: 2 }}>
                <Typography variant="h4" color="info.main">
                  {summary.users_active_this_week}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  This Week
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={3}>
            <Card>
              <CardContent sx={{ textAlign: 'center', py: 2 }}>
                <Typography variant="h4">
                  {summary.total_users}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Total Sessions
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      <SearchableTable
        data={users}
        keyField="user_id"
        searchFields={['player_name', 'email']}
        searchPlaceholder="Search by player name or email..."
        columns={[
          {
            id: 'status',
            label: 'Status',
            minWidth: 80,
            format: (_value: any, row: any) => (
              <Tooltip title={row.is_online ? 'Online now' : 'Away'}>
                <CircleIcon
                  sx={{
                    fontSize: 12,
                    color: row.is_online ? 'success.main' : 'grey.400',
                  }}
                />
              </Tooltip>
            ),
          },
          {
            id: 'player_name',
            label: 'Player',
            minWidth: 150,
            format: (_value: any, row: any) => (
              <Box display="flex" alignItems="center" gap={1}>
                <PersonIcon fontSize="small" color="action" />
                {row.player_name || (
                  <Typography color="text.secondary" variant="body2">
                    Unlinked User
                  </Typography>
                )}
              </Box>
            ),
          },
          {
            id: 'email',
            label: 'Email',
            minWidth: 200,
            format: (value: any) => (
              <Typography variant="body2">{value}</Typography>
            ),
          },
          {
            id: 'last_sign_in_at',
            label: 'Last Sign In',
            minWidth: 140,
            format: (value: any) => (
              <Typography variant="body2">
                {formatTime(value)}
              </Typography>
            ),
          },
          {
            id: 'session_created_at',
            label: 'Session Started',
            minWidth: 140,
            format: (value: any) => (
              <Typography variant="body2">
                {formatTime(value)}
              </Typography>
            ),
          },
        ]}
        emptyMessage="No active users in the selected time range"
        sx={(theme) => adminTableSurfaceSx(theme)}
      />
    </>
  );
};

export default ActiveUsersPanel;
