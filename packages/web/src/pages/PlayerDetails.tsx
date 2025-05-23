import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import {
  Box,
  Typography,
  CircularProgress,
  Card,
  CardContent,
  Paper,
  Avatar,
  Grid,
  Select,
  MenuItem,
  SelectChangeEvent,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';

interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

interface PlayerStats {
  player_id: string;
  player_name: string;
  matches_played: number;
  matches_won?: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score?: number;
  low_net_score?: number;
  rank: number;
  season_id?: string;
}

interface StatCardProps {
  title: string;
  value: string | number;
}

const StatCard = ({ title, value }: StatCardProps) => (
  <Box sx={{ width: { xs: '50%', sm: '25%' }, p: 1 }}>
    <Card sx={{ width: '100%' }}>
      <CardContent>
        <Typography variant="subtitle2" color="text.secondary">
          {title}
        </Typography>
        <Typography variant="h6">
          {value}
        </Typography>
      </CardContent>
    </Card>
  </Box>
);

const PlayerDetails = () => {
  const { playerId } = useParams<{ playerId: string }>();
  const [loading, setLoading] = useState(true);
  const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string | null>(null);
  const [seasonStats, setSeasonStats] = useState<PlayerStats | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!playerId) {
          throw new Error('Player ID is required');
        }

        // Fetch current season stats
        const { data: currentStats, error: statsError } = await supabase
          .from('player_statistics')
          .select('*')
          .eq('player_id', playerId)
          .single();

        if (statsError) throw statsError;
        setPlayerStats(currentStats);

        // Fetch all seasons
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('*')
          .order('start_date', { ascending: false });

        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData);

        // Set current season as default
        const currentSeason = seasonsData.find(s => s.is_active);
        if (currentSeason) {
          setSelectedSeason(currentSeason.id);
        }
      } catch (err) {
        console.error('Error fetching data:', err);
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [playerId]);

  useEffect(() => {
    const fetchSeasonStats = async () => {
      if (!playerId || !selectedSeason) return;

      try {
        const { data, error } = await supabase
          .from('player_season_statistics')
          .select('*')
          .eq('player_id', playerId)
          .eq('season_id', selectedSeason)
          .single();

        if (error) throw error;
        setSeasonStats(data);
      } catch (err) {
        console.error('Error fetching season stats:', err);
        setSeasonStats(null);
      }
    };

    fetchSeasonStats();
  }, [playerId, selectedSeason]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !playerStats) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography color="error">
          {error || 'Player not found'}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {/* Season Selector */}
        <Box sx={{ width: '100%' }}>
          <Paper sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Typography variant="subtitle1">Season:</Typography>
              <Select
                value={selectedSeason || ''}
                onChange={(e: SelectChangeEvent) => setSelectedSeason(e.target.value)}
                size="small"
                sx={{ minWidth: 200 }}
              >
                {seasons.map((season) => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active && '(Current)'}
                  </MenuItem>
                ))}
              </Select>
            </Box>

            {/* Current Season Stats */}
            {!selectedSeason && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Current Season Statistics
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', m: -1 }}>
                  <StatCard title="Matches Played" value={playerStats.matches_played} />
                  <StatCard title="Total Points" value={playerStats.total_points} />
                  <StatCard title="Avg Points" value={playerStats.average_points.toFixed(2)} />
                  <StatCard title="Avg Net Score" value={playerStats.average_net_score.toFixed(1)} />
                </Box>
              </Box>
            )}

            {/* Season Stats */}
            {selectedSeason && seasonStats && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Season Statistics
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', m: -1 }}>
                  <StatCard title="Matches Played" value={seasonStats.matches_played} />
                  <StatCard title="Matches Won" value={seasonStats.matches_won || 0} />
                  <StatCard title="Total Points" value={seasonStats.total_points} />
                  <StatCard title="Avg Points" value={seasonStats.average_points.toFixed(2)} />
                  <StatCard title="Avg Gross Score" value={seasonStats.average_gross_score.toFixed(1)} />
                  <StatCard title="Avg Net Score" value={seasonStats.average_net_score.toFixed(1)} />
                  <StatCard title="Low Gross Score" value={seasonStats.low_gross_score?.toFixed(1) || 'N/A'} />
                  <StatCard title="Low Net Score" value={seasonStats.low_net_score?.toFixed(1) || 'N/A'} />
                  <StatCard title="Final Rank" value={`#${seasonStats.rank}`} />
                </Box>
              </Box>
            )}
          </Paper>
        </Box>

        {/* Player Info */}
        <Box sx={{ width: '100%' }}>
          <Paper sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 3 }}>
              <Avatar sx={{ width: 80, height: 80 }}>
                <PersonIcon sx={{ width: 48, height: 48 }} />
              </Avatar>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h5" gutterBottom>
                  {playerStats.player_name}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3 }}>
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                      Current Statistics
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <Typography variant="body2">
                        Current Rank: <strong>#{playerStats.rank}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Matches Played: <strong>{playerStats.matches_played}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Average Points: <strong>{playerStats.average_points.toFixed(2)}</strong>
                      </Typography>
                    </Box>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                      Scoring
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <Typography variant="body2">
                        Average Gross: <strong>{playerStats.average_gross_score.toFixed(1)}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Average Net: <strong>{playerStats.average_net_score.toFixed(1)}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Total Points: <strong>{playerStats.total_points}</strong>
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Box>
          </Paper>
        </Box>


      </Box>
    </Box>
  );
};

export default PlayerDetails;
