import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress
} from '@mui/material';

import { format } from 'date-fns';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

const Schedule = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, player, isLinked } = useAuth();
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [, setTeamMatches] = useState<any[]>([]);
  const [weeklySchedule, setWeeklySchedule] = useState<any[]>([]);
  const [playerTeam, setPlayerTeam] = useState<any>(null);
  const [teams, setTeams] = useState<{[key: string]: any}>({});
  const [courses, setCourses] = useState<{[key: string]: any}>({});
  const logger = useDebugLogger('schedules', 'SchedulePage');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch seasons
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('*')
          .eq('is_active', true)
          .order('start_date', { ascending: false });
        
        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData || []);
        
        // Fetch all teams
        const { data: teamsData, error: teamsError } = await supabase
          .from('teams')
          .select('*');
        
        if (teamsError) throw teamsError;
        
        // Create a map of team ID to team object
        const teamsMap: {[key: string]: any} = {};
        teamsData?.forEach(team => {
          teamsMap[team.id] = team;
        });
        setTeams(teamsMap);
        
        // Fetch all courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('*');
        
        if (coursesError) throw coursesError;
        
        // Create a map of course ID to course object
        const coursesMap: {[key: string]: any} = {};
        coursesData?.forEach(course => {
          coursesMap[course.id] = course;
        });
        setCourses(coursesMap);
        
        // Check if season is specified in URL params
        const seasonFromUrl = searchParams.get('season');
        
        // Use URL season only if it's active (present in the filtered list), otherwise use the newest active season
        const seasonsList = seasonsData || [];
        const isUrlSeasonActive = !!seasonFromUrl && seasonsList.some(s => s.id === seasonFromUrl);
        const seasonToSelect: string | null = isUrlSeasonActive ? seasonFromUrl : (seasonsList[0]?.id || null);
        
        if (seasonToSelect) {
          setSelectedSeason(seasonToSelect);
          
          // If user is logged in and linked to a player, get their team
          if (user && isLinked && player?.id) {
            const { data: playerData, error: playerError } = await supabase
              .from('players')
              .select('*')
              .eq('id', player.id)
              .single();
            
            if (playerError && playerError.code !== 'PGRST116') throw playerError;
            
            if (playerData) {
              // Get player's team for the active season
              // First, get all teams for the active season
              const { data: seasonTeams, error: seasonTeamsError } = await supabase
                .from('teams')
                .select('id')
                .eq('season_id', seasonToSelect);
                
              if (seasonTeamsError) {
                logger('Error fetching season teams', seasonTeamsError);
                throw seasonTeamsError;
              }
              
              // Then get the player's team that matches one of these season teams
              const { data: teamPlayerData, error: teamPlayerError } = await supabase
                .from('team_players')
                .select('*')
                .eq('player_id', playerData.id)
                .in('team_id', seasonTeams.map(team => team.id))
                .single();
              
              if (teamPlayerError && teamPlayerError.code !== 'PGRST116') {
                logger('Error fetching team player data', teamPlayerError);
              } else if (teamPlayerData) {
                logger('Team player query result', teamPlayerData);
                
                // Get the team details
                const { data: teamData, error: teamError } = await supabase
                  .from('teams')
                  .select('*')
                  .eq('id', teamPlayerData.team_id)
                  .single();
                
                if (teamError) {
                  logger('Error fetching team data', teamError);
                } else if (teamData) {
                  logger('Found player team for current season', teamData);
                  setPlayerTeam(teamData);
                }
              }
            }
          }
          
          // Fetch team matches for selected season
          await fetchTeamMatches(seasonToSelect);
        }
      } catch (error) {
        logger('Error fetching data', error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [user, searchParams]);

  const fetchTeamMatches = async (seasonId: string) => {
    try {
      // Make sure we have teams and courses data first
      if (Object.keys(teams).length === 0) {
        // Fetch all teams if not already loaded
        const { data: teamsData, error: teamsError } = await supabase
          .from('teams')
          .select('*');
        
        if (teamsError) throw teamsError;
        
        // Create a map of team ID to team object
        const teamsMap: {[key: string]: any} = {};
        teamsData?.forEach(team => {
          teamsMap[team.id] = team;
        });
        setTeams(teamsMap);
      }
      
      if (Object.keys(courses).length === 0) {
        // Fetch all courses if not already loaded
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('*');
        
        if (coursesError) throw coursesError;
        
        // Create a map of course ID to course object
        const coursesMap: {[key: string]: any} = {};
        coursesData?.forEach(course => {
          coursesMap[course.id] = course;
        });
        setCourses(coursesMap);
      }
      
      // Get all matches for the season with team names
      const { data: matchesData, error: matchesError } = await supabase
        .from('matches')
        .select(`
          *,
          home_team:home_team_id(id, name),
          away_team:away_team_id(id, name)
        `)
        .eq('season_id', seasonId)
        .order('week_number', { ascending: true })
        .order('date', { ascending: true });

      if (matchesError) throw matchesError;
      logger('Matches data', matchesData);
      
      // Process the matches to ensure team names are accessible
      const processedMatches = matchesData?.map(match => {
        logger('Match', match);
        logger('Home team', match.home_team);
        logger('Away team', match.away_team);
        return match;
      }) || [];
      
      // Transform the data to match the expected format
      const transformedData = processedMatches?.map(match => {
        // Use the team data from the nested query results
        const team1 = match.home_team || { id: match.home_team_id, name: `Team ${match.home_team_id?.substring(0, 8)}` };
        const team2 = match.away_team || { id: match.away_team_id, name: `Team ${match.away_team_id?.substring(0, 8)}` };
        
        // Get course object from the courses map if course_id exists
        let courseObj;
        if (match.course_id && courses[match.course_id]) {
          courseObj = courses[match.course_id];
        } else {
          // If no course_id or not found in map, use the course name from match data
          courseObj = { name: match.course || 'TBD' };
        }
        
        return {
          id: match.id,
          date: match.date,
          week_number: match.week_number,
          home_team_id: match.home_team_id,
          away_team_id: match.away_team_id,
          home_team: match.home_team,
          away_team: match.away_team,
          course: courseObj,
          status: match.status || 'scheduled',
          // Keep these for backward compatibility
          team1_id: match.home_team_id,
          team2_id: match.away_team_id,
          team1: team1,
          team2: team2
        };
      }) || [];

      setTeamMatches(transformedData);
      organizeByWeek(transformedData);
    } catch (error) {
      logger('Error fetching team matches', error);
    }
  };

  const organizeByWeek = (matches: any[]) => {
    if (!matches || matches.length === 0) {
      setWeeklySchedule([]);
      return;
    }

    // Sort matches by week_number
    const sortedMatches = [...matches].sort((a, b) => (a.week_number || 0) - (b.week_number || 0));
    
    // Group by week_number
    const weekMap = new Map<number, any[]>();
    sortedMatches.forEach(match => {
      const week = match.week_number || 1;
      if (!weekMap.has(week)) {
        weekMap.set(week, []);
      }
      weekMap.get(week)?.push(match);
    });
    
    // Get total number of weeks
    const totalWeeks = Math.max(...Array.from(weekMap.keys()), 0);
    
    const weeklyData = Array.from(weekMap.entries())
      .sort(([weekA], [weekB]) => weekA - weekB)
      .map(([week, matches]) => ({
        week,
        weekDisplay: `Week ${week}${totalWeeks > 0 ? `-${totalWeeks}` : ''}`,
        matches: matches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      }));
    
    setWeeklySchedule(weeklyData);
  };

  const handleSeasonChange = (event: React.ChangeEvent<{ value: unknown }>) => {
    const seasonId = event.target.value as string;
    setSelectedSeason(seasonId);
    fetchTeamMatches(seasonId);
  };

  const getStatusChip = (status: string) => {
    switch (status) {
      case 'completed':
        return <Chip label="Completed" color="success" size="small" />;
      case 'in_progress':
        return <Chip label="In Progress" color="primary" size="small" />;
      case 'scheduled':
      default:
        return <Chip label="Scheduled" color="warning" size="small" />;
    }
  };

  // Highlight matches involving the player's team
  const isPlayerTeamMatch = (match: any) => {
    if (!playerTeam) return false;
    return match.home_team_id === playerTeam.id || match.away_team_id === playerTeam.id;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography variant="h4" gutterBottom sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
        Season Schedule
      </Typography>
      
      <Box sx={{ mb: { xs: 2, sm: 3 } }}>
        <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 200 } }}>
          <InputLabel>Season</InputLabel>
          <Select
            value={selectedSeason}
            onChange={handleSeasonChange as any}
            label="Season"
          >
            {seasons.map(season => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} 
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      
      {weeklySchedule.length > 0 ? (
        weeklySchedule.map(week => (
          <Paper key={week.week} sx={{ mb: { xs: 2, sm: 3 }, overflow: 'hidden' }}>
            <Box sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: 'primary.main', color: 'white' }}>
              <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                {week.weekDisplay}
              </Typography>
            </Box>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Teams</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Course</TableCell>
                    <TableCell align="center">Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {week.matches.map((match: any) => (
                    <TableRow 
                      key={match.id}
                      onClick={() => navigate(`/matchDetails/${match.id}`)}
                      sx={{ 
                        bgcolor: isPlayerTeamMatch(match) ? 'rgba(25, 118, 210, 0.08)' : 'inherit',
                        '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.04)' },
                        cursor: 'pointer'
                      }}
                    >
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {format(new Date(match.date), 'MMM d')}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' } }}>
                          <Typography 
                            variant="body2" 
                            sx={{ 
                              fontWeight: match.home_team_id === playerTeam?.id ? 'bold' : 'normal',
                              color: match.home_team_id === playerTeam?.id ? 'primary.main' : 'inherit',
                              fontSize: { xs: '0.75rem', sm: '0.875rem' }
                            }}
                          >
                            {match.home_team?.name || `Team ${match.home_team_id?.substring(0, 8)}`}
                          </Typography>
                          <Typography variant="body2" sx={{ mx: { xs: 0, sm: 1 }, display: { xs: 'none', sm: 'block' } }}>vs</Typography>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              fontWeight: match.away_team_id === playerTeam?.id ? 'bold' : 'normal',
                              color: match.away_team_id === playerTeam?.id ? 'primary.main' : 'inherit',
                              fontSize: { xs: '0.75rem', sm: '0.875rem' }
                            }}
                          >
                            {match.away_team?.name || `Team ${match.away_team_id?.substring(0, 8)}`}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.course?.name || 'TBD'}</TableCell>
                      <TableCell align="center">{getStatusChip(match.status)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        ))
      ) : (
        <Paper sx={{ p: { xs: 2, sm: 3 }, textAlign: 'center' }}>
          <Typography variant="body1">
            No schedule available for this season yet.
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Schedule;
