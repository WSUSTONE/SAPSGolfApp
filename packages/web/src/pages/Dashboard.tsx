import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardService } from '@saps-golf/shared/services/dashboardService';
import { useSupabase } from '../contexts/SupabaseContext';
import { Typography } from '@mui/material';
import { Paper, ListItem, ListItemText } from '@mui/material';
import type { PlayerInfo, UpcomingMatch, RecentRound } from '@saps-golf/shared/services/dashboardService';

interface TeamInfo {
  team_id: string;
  team_name: string;
  player_rank: number;
  season_id?: string;
  season_name?: string;
}

const Dashboard = () => {
  const { user } = useAuth();
  const supabase = useSupabase();
  const [dashboardService] = useState(() => new DashboardService(supabase));
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [recentRounds, setRecentRounds] = useState<RecentRound[]>([]);
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<Record<string, string>>({});
  const [opponents, setOpponents] = useState<Record<string, string>>({});
  const [nextMatch, setNextMatch] = useState<{
    date: string;
    course: string;
    teeTime: string;
    opponentId: string;
  } | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        if (!user?.id || !user?.email) {
          setError('Please sign in to view your dashboard');
          return;
        }

        const player = await dashboardService.getPlayerInfo({
          id: user.id,
          email: user.email
        });
        setPlayerInfo(player);

        if (!player) {
          setError('Player profile not found - please contact support');
          return;
        }

        const teamInfo = await dashboardService.getPlayerTeamInfo(player.id);
        setPlayerTeamInfo(teamInfo);

        const nextMatch = await dashboardService.getNextUpcomingMatch(player.id);
        setUpcomingMatches(nextMatch ? [nextMatch] : []);

        const rounds = await dashboardService.getRecentRounds(player.id);
        setRecentRounds(rounds);

      } catch (error) {
        console.error('Failed to load dashboard data:', error);
        setError('We\'re having temporary technical issues - please try again later');
      } finally {
        setLoading(false);
      }
    };

    const fetchNextMatch = async (playerId: string) => {
      if (!playerId) return;
      try {
        const nextMatch = await dashboardService.getNextUpcomingMatch(playerId);
        if (nextMatch) {
          const matchDate = new Date(nextMatch.date).toLocaleDateString();
          setNextMatch({
            date: matchDate,
            course: nextMatch.course || '',
            teeTime: nextMatch.tee_time || '',
            opponentId: nextMatch.opponent_id || ''
          });
        } else {
          setNextMatch(null);
        }
      } catch (error) {
        console.error('Failed to load next match:', error);
        setNextMatch(null);
      }
    };

    loadData();
    if (user?.id) {
      fetchNextMatch(user.id);
    }
  }, [user, dashboardService]);

  useEffect(() => {
    const fetchCourseAndOpponentData = async () => {
      if (upcomingMatches.length > 0) {
        // Get unique course IDs
        const courseIds = [...new Set(upcomingMatches.map(m => m.course_id))];
        
        // Get unique opponent IDs
        const opponentIds = upcomingMatches
          .map(m => m.opponent_id)
          .filter(id => id !== undefined);
        
        // Fetch course names
        const { data: courseData } = await supabase
          .from('courses')
          .select('id, name')
          .in('id', courseIds);
        
        if (courseData) {
          setCourses(Object.fromEntries(
            courseData.map(c => [c.id, c.name])
          ));
        }
        
        // Fetch opponent names
        const { data: opponentData } = await supabase
          .from('players')
          .select('id, name')
          .in('id', opponentIds);
        
        if (opponentData) {
          setOpponents(Object.fromEntries(
            opponentData.map(p => [p.id, p.name])
          ));
        }
      }
    };
    
    fetchCourseAndOpponentData();
  }, [upcomingMatches]);

  if (loading) return <div>Loading dashboard...</div>;
  if (error) return <div>Error: {error}</div>;
  if (!playerInfo) return <div>No player data found</div>;

  return (
    <div>
      {/* Player Profile Section */}
      <section>
        {playerInfo && (
          <div>
            <h1>Welcome back, {playerInfo.name.split(' ')[0]}!</h1>
            <Typography variant="h6">{playerInfo.name}</Typography>
            <Typography>Handicap Index: {playerInfo.index ?? 0}</Typography>
            <Typography>Years Active: {playerInfo.years_active ?? 0}</Typography>
            {playerInfo.email && (
              <Typography>Email: {playerInfo.email}</Typography>
            )}
            <p>SAPS Member since {new Date().getFullYear() - (playerInfo.years_active ?? 0)}</p>
          </div>
        )}
      </section>

      {/* Team Info Section */}
      {playerTeamInfo ? (
        <Paper elevation={3} sx={{ p: 2, mb: 2 }}>
          <Typography variant="h6" gutterBottom>
            Team Information
          </Typography>
          <Typography>Team: {playerTeamInfo.team_name}</Typography>
          {playerTeamInfo.season_name && (
            <Typography>Season: {playerTeamInfo.season_name}</Typography>
          )}
          {playerTeamInfo.player_rank && (
            <Typography>Player Rank: {playerTeamInfo.player_rank}</Typography>
          )}
        </Paper>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Not currently assigned to a team
        </Typography>
      )}

      {/* Conditional Sections */}
      {recentRounds && recentRounds.length > 0 && (
        <Paper elevation={3} sx={{ p: 2, mb: 2 }}>
          <Typography variant="h6" gutterBottom>
            Recent Rounds
          </Typography>
          {recentRounds.map((round) => (
            <ListItem key={round.id}>
              <ListItemText
                primary={`${round.date} - ${round.course}`}
                secondary={`Score: ${round.gross_score} (Net: ${round.net_score}) | Points: ${round.points}`}
              />
            </ListItem>
          ))}
        </Paper>
      )}

      {nextMatch && (
        <Paper elevation={3} sx={{ p: 2, mb: 2 }}>
          <Typography variant="h6" gutterBottom>
            Next Match
          </Typography>
          <Typography variant="body1">
            {nextMatch.date} at {nextMatch.course}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Tee Time: {nextMatch.teeTime}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            vs {opponents[nextMatch.opponentId] || 'Unknown Player'}
          </Typography>
        </Paper>
      )}

      {upcomingMatches.length > 0 && (
        <Paper elevation={3} sx={{ p: 2, mb: 2 }}>
          <Typography variant="h6" gutterBottom>
            Upcoming Matches
          </Typography>
          {upcomingMatches.map((match) => (
            <ListItem key={match.id}>
              <ListItemText
                primary={`${match.date} - ${match.course}`}
                secondary={`Tee Time: ${match.tee_time} | vs ${match.opponent_id ? 'Player ' + match.opponent_id : 'Unknown Player'}`}
              />
            </ListItem>
          ))}
        </Paper>
      )}
    </div>
  );
}

export default Dashboard;
