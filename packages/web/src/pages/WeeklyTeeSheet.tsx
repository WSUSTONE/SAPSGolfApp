import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
  TextField,
  Chip,
  Stack,
  Divider,
} from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';

type WeekOption = {
  week_number: number;
  match_date: string | null;
};

type TeeSheetMatch = {
  id: string;
  match_id: string;
  player_id: string;
  opponent_id: string | null;
  player_name: string;
  opponent_name: string | null;
  home_team_name: string | null;
  away_team_name: string | null;
  course_name: string | null;
  tee_time: string | null;
  nine_played: string | null;
};

const formatTeeTime = (teeTime: string | null | undefined) => {
  if (!teeTime) return 'Unassigned';
  const [h, m] = teeTime.split(':');
  const hour = parseInt(h, 10);
  if (Number.isNaN(hour)) return teeTime;
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

const formatMatchDate = (dateString: string | null) => {
  if (!dateString) return null;
  const parsed = parseDateLocal(dateString);
  if (!parsed) return null;
  return format(parsed, 'MMM d');
};

const getSideLabel = (side: string | null | undefined) => {
  if (!side) return null;
  if (side === 'front') return 'Front 9';
  if (side === 'back') return 'Back 9';
  return side;
};

export default function WeeklyTeeSheet() {
  const { player } = useAuth();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const [searchParams] = useSearchParams();

  const initialWeek = searchParams.get('week') ? Number(searchParams.get('week')) : null;
  const initialSeasonId = searchParams.get('seasonId');

  const [seasonId, setSeasonId] = useState<string | null>(initialSeasonId);
  const [weeks, setWeeks] = useState<WeekOption[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(initialWeek);
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState<TeeSheetMatch[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true);
    setError(null);

    try {
      let resolvedSeasonId = initialSeasonId || null;

      if (!resolvedSeasonId) {
        const { data: activeSeason } = await supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(1)
          .maybeSingle();

        resolvedSeasonId = activeSeason?.id ?? null;
      }

      if (!resolvedSeasonId) {
        setSeasonId(null);
        setWeeks([]);
        setSelectedWeek(null);
        return;
      }

      setSeasonId(resolvedSeasonId);

      const { data: seasonMatches } = await supabase
        .from('matches')
        .select('week_number, date')
        .eq('season_id', resolvedSeasonId)
        .order('week_number', { ascending: true });

      const seenWeeks = new Map<number, string | null>();
      (seasonMatches || []).forEach((m: any) => {
        if (m.week_number != null && !seenWeeks.has(m.week_number)) {
          seenWeeks.set(m.week_number, m.date || null);
        }
      });

      const options = Array.from(seenWeeks.entries()).map(([week_number, match_date]) => ({
        week_number,
        match_date,
      }));

      setWeeks(options);

      const nextWeek =
        (initialWeek != null && options.some((w) => w.week_number === initialWeek) && initialWeek) ||
        options[0]?.week_number ||
        null;

      setSelectedWeek(nextWeek);
    } catch (e) {
      console.error('Failed to load tee sheet metadata:', e);
      setError('Failed to load weeks.');
    } finally {
      setLoadingMeta(false);
    }
  }, [initialSeasonId, initialWeek, supabase]);

  const loadMatches = useCallback(async () => {
    if (!seasonId || selectedWeek == null) return;

    setLoadingMatches(true);
    setError(null);

    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(seasonId, selectedWeek);

      if (!result.success) {
        setError(result.error || 'Failed to load weekly tee sheet.');
        setMatches([]);
        return;
      }

      setMatches((result.data || []) as TeeSheetMatch[]);
    } catch (e) {
      console.error('Failed to load tee sheet matches:', e);
      setError('Failed to load weekly tee sheet.');
      setMatches([]);
    } finally {
      setLoadingMatches(false);
    }
  }, [seasonId, selectedWeek, serviceFactory]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const dedupedMatches = useMemo(() => {
    const seen = new Set<string>();
    return matches.filter((pm) => {
      const ids = [pm.player_id, pm.opponent_id || ''].sort().join('|');
      const key = `${pm.match_id || pm.id}|${ids}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return dedupedMatches;

    return dedupedMatches.filter((pm) => {
      const values = [
        pm.player_name,
        pm.opponent_name,
        pm.home_team_name,
        pm.away_team_name,
        pm.course_name,
        formatTeeTime(pm.tee_time),
      ]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase());

      return values.some((v) => v.includes(term));
    });
  }, [dedupedMatches, searchTerm]);

  const groupedByTeeTime = useMemo(() => {
    const groups: Record<string, TeeSheetMatch[]> = {};

    filteredMatches.forEach((pm) => {
      const key = pm.tee_time || 'unassigned';
      if (!groups[key]) groups[key] = [];
      groups[key].push(pm);
    });

    return Object.entries(groups)
      .sort(([a], [b]) => {
        if (a === 'unassigned') return 1;
        if (b === 'unassigned') return -1;
        return a.localeCompare(b);
      })
      .map(([teeTimeKey, rows]) => ({
        teeTimeKey,
        rows: rows.sort((a, b) => {
          const sideOrder = (side: string | null) => {
            if (side === 'front') return 0;
            if (side === 'back') return 1;
            return 2;
          };

          const sideCompare = sideOrder(a.nine_played) - sideOrder(b.nine_played);
          if (sideCompare !== 0) return sideCompare;

          const courseCompare = (a.course_name || '').localeCompare(b.course_name || '');
          if (courseCompare !== 0) return courseCompare;

          return (a.player_name || '').localeCompare(b.player_name || '');
        }),
      }));
  }, [filteredMatches]);

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 }, maxWidth: 1200, mx: 'auto' }}>
      <MainHero title="Weekly Tee Sheet" subtitle="Grouped by tee time and searchable" />

      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
          {weeks.map((w) => (
            <Chip
              key={w.week_number}
              label={
                formatMatchDate(w.match_date)
                  ? `Week ${w.week_number} • ${formatMatchDate(w.match_date)}`
                  : `Week ${w.week_number}`
              }
              color={selectedWeek === w.week_number ? 'primary' : 'default'}
              onClick={() => setSelectedWeek(w.week_number)}
              variant={selectedWeek === w.week_number ? 'filled' : 'outlined'}
            />
          ))}
        </Stack>

        <TextField
          fullWidth
          label="Search player, team, course, or tee time"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          size="small"
        />
      </Paper>

      {(loadingMeta || loadingMatches) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
          <CircularProgress size={22} />
          <Typography variant="body2" color="text.secondary">Loading tee sheet...</Typography>
        </Box>
      )}

      {!loadingMeta && !loadingMatches && error && (
        <Typography color="error" sx={{ py: 1 }}>{error}</Typography>
      )}

      {!loadingMeta && !loadingMatches && !error && groupedByTeeTime.length === 0 && (
        <Typography color="text.secondary">No tee times found for this week.</Typography>
      )}

      {!loadingMeta && !loadingMatches && groupedByTeeTime.map((group) => (
        <Paper key={group.teeTimeKey} sx={{ p: { xs: 1.5, sm: 2 }, mb: 1.5 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            {group.teeTimeKey === 'unassigned' ? 'Unassigned' : formatTeeTime(group.teeTimeKey)}
          </Typography>
          <Divider sx={{ mb: 1 }} />
          <Stack spacing={1.25} divider={<Divider flexItem />}>
            {group.rows.map((pm) => (
              <Box key={pm.id}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Typography variant="body1" sx={{ fontWeight: 600, flex: 1 }}>
                    {pm.player_name || 'Unknown'} vs {pm.opponent_name || 'TBD'}
                  </Typography>
                  {getSideLabel(pm.nine_played) && (
                    <Chip
                      label={getSideLabel(pm.nine_played)}
                      size="small"
                      color="primary"
                      variant="outlined"
                      sx={{ fontWeight: 700 }}
                    />
                  )}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  {(pm.home_team_name || 'Team A')} vs {(pm.away_team_name || 'Team B')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.15 }}>
                  📍 {pm.course_name || 'Location TBD'}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Paper>
      ))}

      {!player?.id && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Sign in with a linked player profile to view the weekly tee sheet.
        </Typography>
      )}
    </Box>
  );
}
