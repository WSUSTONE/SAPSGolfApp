import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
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
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Circle as CircleIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { formatDistanceToNow } from 'date-fns';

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
    <Box>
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

      {/* Controls */}
      <Box display="flex" alignItems="center" gap={2} mb={2}>
        <Typography variant="h6">Active Users</Typography>
        <FormControl size="small" sx={{ minWidth: 150 }}>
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
        <Tooltip title="Refresh">
          <IconButton onClick={fetchActiveUsers} disabled={loading}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
        {loading && <CircularProgress size={20} />}
      </Box>

      {/* Users Table */}
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Status</TableCell>
              <TableCell>Player</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Team</TableCell>
              <TableCell>Last Sign In</TableCell>
              <TableCell>Session Started</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.length === 0 && !loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  <Typography color="text.secondary" sx={{ py: 2 }}>
                    No active users in the selected time range
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.user_id}>
                  <TableCell>
                    <Tooltip title={user.is_online ? 'Online now' : 'Away'}>
                      <CircleIcon
                        sx={{
                          fontSize: 12,
                          color: user.is_online ? 'success.main' : 'grey.400',
                        }}
                      />
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Box display="flex" alignItems="center" gap={1}>
                      <PersonIcon fontSize="small" color="action" />
                      {user.player_name || (
                        <Typography color="text.secondary" variant="body2">
                          Unlinked User
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{user.email}</Typography>
                  </TableCell>
                  <TableCell>
                    {user.team_name ? (
                      <Chip label={user.team_name} size="small" variant="outlined" />
                    ) : (
                      <Typography color="text.secondary" variant="body2">
                        —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {formatTime(user.last_sign_in_at)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {formatTime(user.session_created_at)}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default ActiveUsersPanel;
