import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Grid,
  CircularProgress,
  Divider,
  Alert,
  AlertTitle
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import { supabase } from '../../utils/supabaseClient';
import { Tournament, ScoringTypeLabels, ScoringTypeRequiresTeams, ScoringTypeTeamSize } from '../../types/tournament';

// Initial empty tournament object
const emptyTournament: Partial<Tournament> = {
  name: '',
  description: '',
  season_id: '',
  start_date: new Date().toISOString().split('T')[0],
  end_date: new Date().toISOString().split('T')[0],
  status: 'scheduled',
  scoring_type: 'net',
  team_size: undefined,
  course_id: undefined
};

const TournamentForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState<Partial<Tournament>>(emptyTournament);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(false);
  const [seasons, setSeasons] = useState<{ id: string; name: string }[]>([]);
  const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const isEditMode = !!id;

  // Fetch seasons, courses, and current user on component mount
  useEffect(() => {
    const fetchFormData = async () => {
      try {
        // Get the current user
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        setUser(userData.user);
        
        // Fetch active seasons
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('id, name')
          .order('name');
        
        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData || []);

        // Fetch courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('id, name')
          .order('name');
        
        if (coursesError) throw coursesError;
        setCourses(coursesData || []);

        // If we don't have any active seasons, select the first season
        if (seasonsData && seasonsData.length > 0 && !tournament.season_id) {
          setTournament(prev => ({
            ...prev,
            season_id: seasonsData[0].id
          }));
        }

      } catch (error) {
        console.error('Error fetching form data:', error);
      }
    };

    fetchFormData();
  }, []);

  // If in edit mode, fetch the tournament data
  useEffect(() => {
    if (isEditMode && id) {
      const fetchTournament = async () => {
        setFetchingData(true);
        try {
          const { data, error } = await supabase
            .from('tournaments')
            .select('*')
            .eq('id', id)
            .single();
          
          if (error) throw error;
          
          if (data) {
            setTournament(data);
          }
        } catch (error) {
          console.error('Error fetching tournament:', error);
          // Handle error - perhaps navigate back or show an error
        } finally {
          setFetchingData(false);
        }
      };

      fetchTournament();
    }
  }, [id, isEditMode]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (!tournament.name?.trim()) {
      newErrors.name = 'Tournament name is required';
    }
    
    if (!tournament.season_id) {
      newErrors.season_id = 'Season is required';
    }
    
    if (!tournament.start_date) {
      newErrors.start_date = 'Start date is required';
    }
    
    if (!tournament.end_date) {
      newErrors.end_date = 'End date is required';
    } else if (tournament.start_date && tournament.end_date && new Date(tournament.end_date) < new Date(tournament.start_date)) {
      newErrors.end_date = 'End date must be after start date';
    }
    
    if (!tournament.scoring_type) {
      newErrors.scoring_type = 'Scoring type is required';
    }
    
    if (ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type']) && !tournament.team_size) {
      newErrors.team_size = 'Team size is required for this scoring type';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | { name?: string; value: unknown }>) => {
    const { name, value } = e.target;
    if (!name) return;
    
    setTournament(prev => ({
      ...prev,
      [name]: value
    }));
    
    // Clear error for this field if any
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleDateChange = (name: string, date: Date | null) => {
    if (!date) return;
    
    setTournament(prev => ({
      ...prev,
      [name]: date.toISOString().split('T')[0]
    }));
    
    // Clear error for this field if any
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleScoringTypeChange = (e: React.ChangeEvent<{ name?: string; value: unknown }>) => {
    const { name, value } = e.target;
    if (!name) return;
    
    const scoringType = value as Tournament['scoring_type'];
    
    // Update scoring type
    setTournament(prev => {
      // Get the team size - if null or not required, convert to undefined
      const teamSizeValue = ScoringTypeRequiresTeams(scoringType)
        ? ScoringTypeTeamSize(scoringType) || undefined
        : undefined;
        
      return {
        ...prev,
        [name]: scoringType,
        // Only allow 2, 4, or undefined for team_size
        team_size: teamSizeValue as 2 | 4 | undefined
      };
    });
    
    // Clear error for this field if any
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Clear previous submit error
    setSubmitError(null);
    
    // Validate form
    if (!validateForm()) {
      return;
    }
    
    setLoading(true);
    
    try {
      let result;
      
      if (isEditMode) {
        // Update existing tournament
        result = await supabase
          .from('tournaments')
          .update(tournament)
          .eq('id', id);
      } else {
        // Create new tournament with standard insertion now that RLS is updated
        console.log('Creating new tournament:', tournament);
        
        // Insert new tournament with fields that match the database schema
        result = await supabase
          .from('tournaments')
          .insert([{
            name: tournament.name,
            description: tournament.description || '',
            season_id: tournament.season_id,
            start_date: tournament.start_date,
            end_date: tournament.end_date,
            status: tournament.status || 'scheduled',
            scoring_type: tournament.scoring_type,
            team_size: tournament.team_size,
            course_id: tournament.course_id
          }])
          .select();
      }
      
      if (result.error) throw result.error;
      
      // Navigate back to tournaments list
      navigate('/admin/tournaments');
    } catch (error: any) {
      console.error('Error saving tournament:', error);
      setSubmitError(error.message || 'An error occurred while saving the tournament');
    } finally {
      setLoading(false);
    }
  };

  if (fetchingData) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h1">
          {isEditMode ? 'Edit Tournament' : 'Create Tournament'}
        </Typography>
      </Box>

      {submitError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          <AlertTitle>Error</AlertTitle>
          {submitError}
        </Alert>
      )}

      <Paper elevation={2} sx={{ p: 3 }}>
        <form onSubmit={handleSubmit}>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <TextField
                name="name"
                label="Tournament Name"
                value={tournament.name || ''}
                onChange={handleInputChange}
                fullWidth
                required
                error={!!errors.name}
                helperText={errors.name}
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                name="description"
                label="Description"
                value={tournament.description || ''}
                onChange={handleInputChange}
                fullWidth
                multiline
                rows={3}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormControl fullWidth required error={!!errors.season_id}>
                <InputLabel id="season-label">Season</InputLabel>
                <Select
                  labelId="season-label"
                  name="season_id"
                  value={tournament.season_id || ''}
                  onChange={handleInputChange}
                  label="Season"
                >
                  {seasons.map(season => (
                    <MenuItem key={season.id} value={season.id}>
                      {season.name}
                    </MenuItem>
                  ))}
                </Select>
                {errors.season_id && <FormHelperText>{errors.season_id}</FormHelperText>}
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel id="course-label">Course</InputLabel>
                <Select
                  labelId="course-label"
                  name="course_id"
                  value={tournament.course_id || ''}
                  onChange={handleInputChange}
                  label="Course"
                >
                  <MenuItem value="">
                    <em>None (TBD)</em>
                  </MenuItem>
                  {courses.map(course => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle1" sx={{ mb: 2 }}>Tournament Dates & Status</Typography>
            </Grid>

            <Grid item xs={12} sm={4}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <DatePicker
                  label="Start Date"
                  value={tournament.start_date ? new Date(tournament.start_date) : null}
                  onChange={(date) => handleDateChange('start_date', date)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      required: true,
                      error: !!errors.start_date,
                      helperText: errors.start_date
                    }
                  }}
                />
              </LocalizationProvider>
            </Grid>

            <Grid item xs={12} sm={4}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <DatePicker
                  label="End Date"
                  value={tournament.end_date ? new Date(tournament.end_date) : null}
                  onChange={(date) => handleDateChange('end_date', date)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      required: true,
                      error: !!errors.end_date,
                      helperText: errors.end_date
                    }
                  }}
                />
              </LocalizationProvider>
            </Grid>

            <Grid item xs={12} sm={4}>
              <FormControl fullWidth required>
                <InputLabel id="status-label">Status</InputLabel>
                <Select
                  labelId="status-label"
                  name="status"
                  value={tournament.status || 'scheduled'}
                  onChange={handleInputChange}
                  label="Status"
                >
                  <MenuItem value="scheduled">Scheduled</MenuItem>
                  <MenuItem value="in_progress">In Progress</MenuItem>
                  <MenuItem value="completed">Completed</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle1" sx={{ mb: 2 }}>Scoring Settings</Typography>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormControl fullWidth required error={!!errors.scoring_type}>
                <InputLabel id="scoring-type-label">Scoring Type</InputLabel>
                <Select
                  labelId="scoring-type-label"
                  name="scoring_type"
                  value={tournament.scoring_type || 'net'}
                  onChange={handleScoringTypeChange}
                  label="Scoring Type"
                >
                  {Object.entries(ScoringTypeLabels).map(([value, label]) => (
                    <MenuItem key={value} value={value}>
                      {label}
                    </MenuItem>
                  ))}
                </Select>
                {errors.scoring_type && <FormHelperText>{errors.scoring_type}</FormHelperText>}
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormControl 
                fullWidth 
                required={ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
                disabled={!ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
                error={!!errors.team_size}
              >
                <InputLabel id="team-size-label">Team Size</InputLabel>
                <Select
                  labelId="team-size-label"
                  name="team_size"
                  value={tournament.team_size || ''}
                  onChange={handleInputChange}
                  label="Team Size"
                >
                  <MenuItem value={2}>2 Players</MenuItem>
                  <MenuItem value={4}>4 Players</MenuItem>
                </Select>
                {errors.team_size && <FormHelperText>{errors.team_size}</FormHelperText>}
              </FormControl>
            </Grid>

            <Grid item xs={12} sx={{ mt: 3, display: 'flex', justifyContent: 'space-between' }}>
              <Button
                variant="outlined"
                onClick={() => navigate('/admin/tournaments')}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                disabled={loading}
                startIcon={loading ? <CircularProgress size={20} /> : null}
              >
                {isEditMode ? 'Update Tournament' : 'Create Tournament'}
              </Button>
            </Grid>
          </Grid>
        </form>
      </Paper>
    </Box>
  );
};

export default TournamentForm;
