import React, { useEffect, useState } from 'react';
import { 
  Card, 
  CardContent, 
  Typography, 
  Box, 
  Chip, 
  CircularProgress, 
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
} from '@mui/material';
import { 
  EmojiEvents as TrophyIcon, 
  CalendarToday, 
  SportsGolf,
  Group,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { format } from 'date-fns';
import { parseDateLocal, getMatchFormatLabel } from '@saps-golf/shared';
import { useNavigate } from 'react-router-dom';

interface TournamentMatch {
  id: string;
  tournament_id: string;
  tournament_name: string;
  tournament_day_id: string;
  day_date: string;
  session_name: string;
  match_format: string;
  home_team_name: string;
  away_team_name: string;
  is_home_team: boolean;
  teammates: string[];
  opponents: string[];
  course_name?: string;
  tee_time?: string;
}

export const PlayerTournamentMatches: React.FC = () => {
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { player, isLinked, isAdmin, adminModeEnabled } = useAuth();
  const supabase = useSupabase();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTournamentMatches = async () => {
      if (!isLinked || !player?.id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        
        // Query tournament_session_matches - fetch all and filter client-side for player
        const { data: sessionMatches, error: matchError } = await supabase
          .from('tournament_session_matches')
          .select(`
            id,
            tournament_id,
            tournament_day_id,
            tournament_session_id,
            match_format,
            metadata,
            course_id,
            tee_time,
            tournaments (
              id,
              name,
              status,
              is_test
            ),
            tournament_days (
              id,
              date,
              course_id,
              courses (
                name
              )
            ),
            tournament_sessions (
              id,
              name
            )
          `);

        if (matchError) {
          throw matchError;
        }
        
        // Filter for matches containing this player
        const playerMatches = (sessionMatches || []).filter((match: any) => {
          const metadata = match.metadata || {};
          const homePlayers = metadata.home_players || [];
          const awayPlayers = metadata.away_players || [];
          return (
            homePlayers.some((p: any) => p.player_id === player.id) ||
            awayPlayers.some((p: any) => p.player_id === player.id)
          );
        });

        // Filter for active/upcoming tournaments only
        const upcomingMatches = playerMatches.filter((match: any) => {
          const tournament = match.tournaments;
          if (!tournament) return false;
          if (tournament.is_test) return false;

          return tournament.status === 'upcoming' || tournament.status === 'in_progress';
        });

        const transformed: TournamentMatch[] = upcomingMatches.map((match: any) => {
          const metadata = match.metadata || {};
          const homePlayers = metadata.home_players || [];
          const awayPlayers = metadata.away_players || [];
          const isHome = homePlayers.some((p: any) => p.player_id === player.id);
          
          const teammates = isHome 
            ? homePlayers.filter((p: any) => p.player_id !== player.id).map((p: any) => p.name)
            : awayPlayers.filter((p: any) => p.player_id !== player.id).map((p: any) => p.name);
          
          const opponents = isHome
            ? awayPlayers.map((p: any) => p.name)
            : homePlayers.map((p: any) => p.name);

          return {
            id: match.id,
            tournament_id: match.tournament_id,
            tournament_name: match.tournaments?.name || 'Tournament',
            tournament_day_id: match.tournament_day_id,
            day_date: match.tournament_days?.date || '',
            session_name: match.tournament_sessions?.name || '',
            match_format: match.match_format || '',
            home_team_name: metadata.home_team_name || 'Home',
            away_team_name: metadata.away_team_name || 'Away',
            is_home_team: isHome,
            teammates,
            opponents,
            course_name: match.tournament_days?.courses?.name,
            tee_time: match.tee_time,
          };
        });

        transformed.sort((a, b) => (parseDateLocal(a.day_date)?.getTime() || 0) - (parseDateLocal(b.day_date)?.getTime() || 0));
        setMatches(transformed);
      } catch (err: any) {
        console.error('Error fetching tournament matches:', err);
        setError('Failed to load tournament matches');
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentMatches();
  }, [player?.id, isLinked, supabase]);

  const formatDate = (dateString: string) => {
    try {
      if (!dateString) return 'TBD';
      const date = parseDateLocal(dateString);
      if (!date) return 'TBD';
      return format(date, 'EEE, MMM d');
    } catch {
      return dateString;
    }
  };


  const formatTeeTime = (time: string | undefined) => {
    if (!time) return null;
    try {
      const [hours, minutes] = time.split(':').map(Number);
      const period = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
    } catch {
      return time;
    }
  };

  const handleMatchClick = (match: TournamentMatch) => {
    if (isAdmin && adminModeEnabled) {
      navigate(`/admin/tournaments/${match.tournament_id}/session-match/${match.id}/scorecard`);
    } else {
      navigate(`/tournaments/${match.tournament_id}/session-match/${match.id}`);
    }
  };

  if (loading) {
    return (
      <Card sx={{ height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 100 }}>
        <CircularProgress size={24} />
      </Card>
    );
  }

  if (error) {
    return (
      <Card sx={{ height: '100%' }}>
        <CardContent sx={{ py: 1.5 }}>
          <Typography variant="body2" color="error">{error}</Typography>
        </CardContent>
      </Card>
    );
  }

  if (matches.length === 0) {
    return null; // Don't show anything if no tournament matches
  }

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ py: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <TrophyIcon color="primary" />
          <Typography variant="h6">Tournament Matches</Typography>
        </Box>
        
        <List dense disablePadding>
          {matches.map((match, index) => (
            <React.Fragment key={match.id}>
              {index > 0 && <Divider />}
              <ListItem 
                sx={{ 
                  px: 0, 
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' },
                  borderRadius: 1,
                }}
                onClick={() => handleMatchClick(match)}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <SportsGolf fontSize="small" color="action" />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography variant="body2" fontWeight="bold">
                        {match.tournament_name}
                      </Typography>
                      <Chip 
                        label={getMatchFormatLabel(match.match_format)} 
                        size="small" 
                        variant="outlined"
                        sx={{ height: 20, fontSize: '0.7rem' }}
                      />
                    </Box>
                  }
                  secondary={
                    <Box component="span" sx={{ display: 'block' }}>
                      <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <CalendarToday sx={{ fontSize: 12 }} />
                        {formatDate(match.day_date)}
                        {formatTeeTime(match.tee_time) && ` @ ${formatTeeTime(match.tee_time)}`}
                        {match.session_name && ` • ${match.session_name}`}
                        {match.course_name && ` • ${match.course_name}`}
                      </Typography>
                      <Typography variant="caption" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                        <Group sx={{ fontSize: 12 }} />
                        vs {match.opponents.join(' & ') || 'TBD'}
                        {match.teammates.length > 0 && (
                          <span style={{ color: '#666' }}> (with {match.teammates.join(' & ')})</span>
                        )}
                      </Typography>
                    </Box>
                  }
                />
              </ListItem>
            </React.Fragment>
          ))}
        </List>
      </CardContent>
    </Card>
  );
};

export default PlayerTournamentMatches;
