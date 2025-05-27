import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardService } from '@saps-golf/shared/services/dashboardService';
import { useSupabase } from '../contexts/SupabaseContext';
import { Typography } from '@mui/material';
import type { PlayerInfo, UpcomingMatch, CurrentStandings } from '@saps-golf/shared/services/dashboardService';

export default function Dashboard() {
  const { user } = useAuth();
  const supabase = useSupabase();
  const [dashboardService] = useState(() => new DashboardService(supabase));
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [standings, setStandings] = useState<CurrentStandings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        if (!user?.id || !user?.email) {
          setError('Please sign in with a valid email to view your dashboard');
          return;
        }

        const playerData = await dashboardService.getPlayerInfo({
          id: user.id,
          email: user.email
        });
        
        if (playerData === null) {
          setError('Player profile not found - please contact support');
          return;
        }

        setPlayerInfo(playerData);

        // Load other data independently
        try {
          const matches = await dashboardService.getUpcomingMatches(user.id);
          setUpcomingMatches(matches || []);
        } catch (matchErr) {
          console.error('Failed to load matches:', matchErr);
        }

        try {
          const stats = await dashboardService.getRecentRounds(user.id);
          setStandings(stats?.[0] || []);
        } catch (standingsErr) {
          console.error('Failed to load standings:', standingsErr);
        }
      } catch (err) {
        setError('We\'re having temporary technical issues - please try again later');
        console.error('Dashboard load error:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user, dashboardService]);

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

      {/* Conditional Sections */}
      {standings && (
        <section>
          <h2>Your Standings</h2>
          <p>Current Rank: {standings.overall_place}</p>
        </section>
      )}

      {upcomingMatches.length > 0 ? (
        <section>
          <h2>Upcoming Matches</h2>
          {upcomingMatches.map(match => (
            <div key={match.id}>
              <p>{match.player_team.name} vs {match.opponent_team.name}</p>
              <p>{match.course_name} on {new Date(match.date).toLocaleDateString()}</p>
            </div>
          ))}
        </section>
      ) : (
        <p>No upcoming matches scheduled</p>
      )}
    </div>
  );
}
