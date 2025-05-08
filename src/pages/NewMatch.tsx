import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Grid,
  TextField,
  Button,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Alert,
  Stepper,
  Step,
  StepLabel,
  Autocomplete,
  Chip
} from '@mui/material';
import {
  Save as SaveIcon,
  ArrowBack as ArrowBackIcon,
  ArrowForward as ArrowForwardIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { format } from 'date-fns';

const NewMatch = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [playerData, setPlayerData] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [tees, setTees] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [teamMatches, setTeamMatches] = useState<any[]>([]);
  const [notification, setNotification] = useState({
    show: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning'
  });
  
  const [matchForm, setMatchForm] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    courseId: '',
    teeId: '',
    player1Id: '',
    player2Id: '',
    player1Handicap: 0,
    player2Handicap: 0,
    teamMatchId: ''
  });
  
  const [errors, setErrors] = useState({
    date: '',
    courseId: '',
    teeId: '',
    player1Id: '',
    player2Id: '',
    player1Handicap: '',
    player2Handicap: ''
  });

  const steps = ['Select Course', 'Select Players', 'Set Handicaps', 'Review'];

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch current user's player data
        if (user) {
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError && playerError.code !== 'PGRST116') throw playerError;
          setPlayerData(playerData);
          
          if (playerData) {
            setMatchForm(prev => ({
              ...prev,
              player1Id: playerData.id,
              player1Handicap: playerData.index
            }));
          }
        }

        // Fetch courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('*')
          .order('name');

        if (coursesError) throw coursesError;
        setCourses(coursesData || []);

        // Fetch players
        const { data: playersData, error: playersError } = await supabase
          .from('players')
          .select('*')
          .eq('is_active', true)
          .order('name');

        if (playersError) throw playersError;
        setPlayers(playersData || []);

        // Fetch active team matches
        const { data: teamMatchesData, error: teamMatchesError } = await supabase
          .from('team_matches')
          .select(`
            *,
            team1:teams!team1_id(*),
            team2:teams!team2_id(*)
          `)
          .eq('is_completed', false)
          .order('date', { ascending: true });

        if (teamMatchesError) throw teamMatchesError;
        setTeamMatches(teamMatchesData || []);
      } catch (error) {
        console.error('Error fetching data:', error);
        setNotification({
          show: true,
          message: 'Failed to load data',
          severity: 'error'
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  useEffect(() => {
    // Fetch tees when course is selected
    const fetchTees = async () => {
      if (!matchForm.courseId) {
        setTees([]);
        return;
      }
      
      try {
        const { data, error } = await supabase
          .from('tees')
          .select('*')
          .eq('course_id', matchForm.courseId)
          .order('name');

        if (error) throw error;
        setTees(data || []);
        
        // Auto-select first tee if available
        if (data && data.length > 0) {
          setMatchForm(prev => ({
            ...prev,
            teeId: data[0].id
          }));
        }
      } catch (error) {
        console.error('Error fetching tees:', error);
      }
    };

    fetchTees();
  }, [matchForm.courseId]);

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | { name?: string; value: unknown }>) => {
    const { name, value } = e.target;
    if (!name) return;
    
    setMatchForm(prev => ({
      ...prev,
      [name]: value
    }));
    
    // Clear error when field is updated
    if (name in errors) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const calculateHandicap = (index: number, teeId: string) => {
    // Find the selected tee
    const selectedTee = tees.find(tee => tee.id === teeId);
    if (!selectedTee) return Math.round(index);
    
    // Calculate course handicap for 9 holes
    // Formula: (Index × (Slope Rating ÷ 113) × (9 ÷ 18)) + (Course Rating - Par)
    const slope = selectedTee.slope || 113;
    const rating = selectedTee.rating || 72;
    const par = 36; // Assuming par 36 for 9 holes
    
    const handicap = (index * (slope / 113) * (9 / 18)) + (rating - par);
    return Math.round(handicap);
  };

  const handlePlayerSelect = (playerId: string, playerNumber: 1 | 2) => {
    const selectedPlayer = players.find(player => player.id === playerId);
    if (!selectedPlayer) return;
    
    const fieldName = playerNumber === 1 ? 'player1Id' : 'player2Id';
    const handicapField = playerNumber === 1 ? 'player1Handicap' : 'player2Handicap';
    
    setMatchForm(prev => ({
      ...prev,
      [fieldName]: playerId,
      [handicapField]: calculateHandicap(selectedPlayer.index, prev.teeId)
    }));
  };

  const validateStep = () => {
    const newErrors = { ...errors };
    let isValid = true;
    
    switch (activeStep) {
      case 0: // Course selection
        if (!matchForm.date) {
          newErrors.date = 'Date is required';
          isValid = false;
        }
        if (!matchForm.courseId) {
          newErrors.courseId = 'Course is required';
          isValid = false;
        }
        if (!matchForm.teeId) {
          newErrors.teeId = 'Tee is required';
          isValid = false;
        }
        break;
      case 1: // Player selection
        if (!matchForm.player1Id) {
          newErrors.player1Id = 'Player 1 is required';
          isValid = false;
        }
        if (!matchForm.player2Id) {
          newErrors.player2Id = 'Player 2 is required';
          isValid = false;
        }
        if (matchForm.player1Id === matchForm.player2Id) {
          newErrors.player2Id = 'Players must be different';
          isValid = false;
        }
        break;
      case 2: // Handicap setting
        if (matchForm.player1Handicap < 0) {
          newErrors.player1Handicap = 'Handicap cannot be negative';
          isValid = false;
        }
        if (matchForm.player2Handicap < 0) {
          newErrors.player2Handicap = 'Handicap cannot be negative';
          isValid = false;
        }
        break;
    }
    
    setErrors(newErrors);
    return isValid;
  };

  const handleNext = () => {
    if (validateStep()) {
      setActiveStep(prevStep => prevStep + 1);
    }
  };

  const handleBack = () => {
    setActiveStep(prevStep => prevStep - 1);
  };

  const handleCreateMatch = async () => {
    setSaving(true);
    try {
      // Create the match
      const { data, error } = await supabase
        .from('matches')
        .insert({
          date: matchForm.date,
          course_id: matchForm.courseId,
          tee_id: matchForm.teeId,
          player1_id: matchForm.player1Id,
          player2_id: matchForm.player2Id,
          player1_handicap: matchForm.player1Handicap,
          player2_handicap: matchForm.player2Handicap,
          team_match_id: matchForm.teamMatchId || null,
          is_completed: false,
          player1_points: 0,
          player2_points: 0
        })
        .select()
        .single();
        
      if (error) throw error;
      
      setNotification({
        show: true,
        message: 'Match created successfully',
        severity: 'success'
      });
      
      // Navigate to the new match
      navigate(`/matches/${data.id}`);
    } catch (error: any) {
      console.error('Error creating match:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to create match',
        severity: 'error'
      });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Create New Match
      </Typography>
      
      {notification.show && (
        <Alert 
          severity={notification.severity}
          sx={{ mb: 2 }}
          onClose={() => setNotification({ ...notification, show: false })}
        >
          {notification.message}
        </Alert>
      )}
      
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 4 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
        
        {activeStep === 0 && (
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Select Course and Date
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Match Date"
                type="date"
                name="date"
                value={matchForm.date}
                onChange={handleFormChange}
                InputLabelProps={{ shrink: true }}
                error={!!errors.date}
                helperText={errors.date}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!errors.courseId} required>
                <InputLabel>Course</InputLabel>
                <Select
                  name="courseId"
                  value={matchForm.courseId}
                  onChange={handleFormChange}
                  label="Course"
                >
                  {courses.map(course => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.name}
                    </MenuItem>
                  ))}
                </Select>
                {errors.courseId && <FormHelperText>{errors.courseId}</FormHelperText>}
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!errors.teeId} required disabled={!matchForm.courseId}>
                <InputLabel>Tee</InputLabel>
                <Select
                  name="teeId"
                  value={matchForm.teeId}
                  onChange={handleFormChange}
                  label="Tee"
                >
                  {tees.map(tee => (
                    <MenuItem key={tee.id} value={tee.id}>
                      {tee.name} (Slope: {tee.slope}, Rating: {tee.rating})
                    </MenuItem>
                  ))}
                </Select>
                {errors.teeId && <FormHelperText>{errors.teeId}</FormHelperText>}
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Team Match (Optional)</InputLabel>
                <Select
                  name="teamMatchId"
                  value={matchForm.teamMatchId}
                  onChange={handleFormChange}
                  label="Team Match (Optional)"
                >
                  <MenuItem value="">
                    <em>None (Individual Match)</em>
                  </MenuItem>
                  {teamMatches.map(match => (
                    <MenuItem key={match.id} value={match.id}>
                      {match.team1.name} vs {match.team2.name} ({format(new Date(match.date), 'MMM dd, yyyy')})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        )}
        
        {activeStep === 1 && (
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Select Players
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!errors.player1Id} required>
                <Autocomplete
                  options={players}
                  getOptionLabel={(option) => option.name}
                  value={players.find(p => p.id === matchForm.player1Id) || null}
                  onChange={(_, newValue) => {
                    if (newValue) {
                      handlePlayerSelect(newValue.id, 1);
                    }
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Player 1"
                      error={!!errors.player1Id}
                      helperText={errors.player1Id}
                      required
                    />
                  )}
                />
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!errors.player2Id} required>
                <Autocomplete
                  options={players.filter(p => p.id !== matchForm.player1Id)}
                  getOptionLabel={(option) => option.name}
                  value={players.find(p => p.id === matchForm.player2Id) || null}
                  onChange={(_, newValue) => {
                    if (newValue) {
                      handlePlayerSelect(newValue.id, 2);
                    }
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Player 2"
                      error={!!errors.player2Id}
                      helperText={errors.player2Id}
                      required
                    />
                  )}
                />
              </FormControl>
            </Grid>
          </Grid>
        )}
        
        {activeStep === 2 && (
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Set Handicaps
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Handicaps are calculated based on player index and course slope/rating.
                You can adjust them if needed.
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label={`${players.find(p => p.id === matchForm.player1Id)?.name} Handicap`}
                name="player1Handicap"
                type="number"
                value={matchForm.player1Handicap}
                onChange={handleFormChange}
                error={!!errors.player1Handicap}
                helperText={errors.player1Handicap}
                InputProps={{ inputProps: { min: 0 } }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label={`${players.find(p => p.id === matchForm.player2Id)?.name} Handicap`}
                name="player2Handicap"
                type="number"
                value={matchForm.player2Handicap}
                onChange={handleFormChange}
                error={!!errors.player2Handicap}
                helperText={errors.player2Handicap}
                InputProps={{ inputProps: { min: 0 } }}
                required
              />
            </Grid>
          </Grid>
        )}
        
        {activeStep === 3 && (
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Review Match Details
              </Typography>
            </Grid>
            <Grid item xs={12}>
              <Paper elevation={1} sx={{ p: 2 }}>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="subtitle2">Date:</Typography>
                    <Typography variant="body1">{format(new Date(matchForm.date), 'MMMM dd, yyyy')}</Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="subtitle2">Course:</Typography>
                    <Typography variant="body1">
                      {courses.find(c => c.id === matchForm.courseId)?.name} - 
                      {tees.find(t => t.id === matchForm.teeId)?.name} Tees
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="subtitle2">Player 1:</Typography>
                    <Typography variant="body1">
                      {players.find(p => p.id === matchForm.player1Id)?.name} (Handicap: {matchForm.player1Handicap})
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="subtitle2">Player 2:</Typography>
                    <Typography variant="body1">
                      {players.find(p => p.id === matchForm.player2Id)?.name} (Handicap: {matchForm.player2Handicap})
                    </Typography>
                  </Grid>
                  {matchForm.teamMatchId && (
                    <Grid item xs={12}>
                      <Typography variant="subtitle2">Team Match:</Typography>
                      <Typography variant="body1">
                        {teamMatches.find(m => m.id === matchForm.teamMatchId)?.team1.name} vs 
                        {teamMatches.find(m => m.id === matchForm.teamMatchId)?.team2.name}
                      </Typography>
                    </Grid>
                  )}
                </Grid>
              </Paper>
            </Grid>
          </Grid>
        )}
        
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3 }}>
          <Button
            disabled={activeStep === 0}
            onClick={handleBack}
            startIcon={<ArrowBackIcon />}
          >
            Back
          </Button>
          <Box>
            <Button
              variant="outlined"
              onClick={() => navigate('/matches')}
              sx={{ mr: 1 }}
            >
              Cancel
            </Button>
            {activeStep === steps.length - 1 ? (
              <Button
                variant="contained"
                color="primary"
                onClick={handleCreateMatch}
                startIcon={<SaveIcon />}
                disabled={saving}
              >
                {saving ? <CircularProgress size={24} /> : 'Create Match'}
              </Button>
            ) : (
              <Button
                variant="contained"
                color="primary"
                onClick={handleNext}
                endIcon={<ArrowForwardIcon />}
              >
                Next
              </Button>
            )}
          </Box>
        </Box>
      </Paper>
    </Box>
  );
};

export default NewMatch;
