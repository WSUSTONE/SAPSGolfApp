import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
  TextField,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Alert,
  Tooltip,
  Grid
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  ArrowBack as ArrowBackIcon,
  Score as ScoreIcon
} from '@mui/icons-material';
import { Tournament, TournamentRound, TournamentStatus, formatDateForDB } from '@saps-golf/shared';
import { useSupabase } from '../../contexts/SupabaseContext';

type CourseOption = {
  id: string;
  name: string;
};

const normalizeCourseDisplay = (course?: {
  name?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}) => {
  if (!course) return undefined;
  return {
    name: course.name ?? 'Unnamed Course',
    city: course.city ?? undefined,
    state: course.state ?? undefined,
    country: course.country ?? undefined,
  };
};

const normalizeTournamentRound = (round: any): TournamentRound => ({
  ...round,
  status: (round?.status ?? 'scheduled') as TournamentStatus,
  course: normalizeCourseDisplay(round?.course),
});

const normalizeTournament = (raw: any): Tournament => ({
  ...raw,
  description: raw?.description ?? undefined,
});

const TournamentRounds = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [rounds, setRounds] = useState<TournamentRound[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  
  const [openRoundDialog, setOpenRoundDialog] = useState(false);
  const [currentRound, setCurrentRound] = useState<TournamentRound | null>(null);
  const [roundName, setRoundName] = useState('');
  const [roundDate, setRoundDate] = useState<Date | null>(new Date());
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [courseId, setCourseId] = useState('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [deleteRoundDialogOpen, setDeleteRoundDialogOpen] = useState(false);
  const [roundToDelete, setRoundToDelete] = useState<TournamentRound | null>(null);

  const supabase = useSupabase();

  useEffect(() => {
    if (!id) return;
    
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch tournament details
        const { data: tournamentData, error: tournamentError } = await supabase
          .from('tournaments')
          .select('*')
          .eq('id', id)
          .single();
        
        if (tournamentError) throw tournamentError;
        setTournament(normalizeTournament(tournamentData));
        
        // Fetch tournament rounds
        const { data: roundsData, error: roundsError } = await supabase
          .from('tournament_rounds')
          .select(`
            *,
            course:course_id (id, name, city, state, country)
          `)
          .eq('tournament_id', id)
          .order('round_number', { ascending: true });
        
        if (roundsError) throw roundsError;
        setRounds(((roundsData ?? []) as any[]).map((round) => normalizeTournamentRound(round)));

        // Fetch all courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('id, name')
          .order('name');
        
        if (coursesError) throw coursesError;
        setCourses(
          (coursesData || []).map((course) => ({
            id: course.id,
            name: course.name ?? 'Unnamed Course',
          }))
        );
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const openAddRoundDialog = () => {
    // Set the next round number
    const nextRoundNumber = rounds.length > 0 
      ? Math.max(...rounds.map(r => r.round_number)) + 1 
      : 1;
    
    setCurrentRound(null);
    setRoundName(tournament ? `Round ${nextRoundNumber}` : '');
    setRoundDate(new Date());
    setRoundNumber(nextRoundNumber);
    setCourseId(tournament?.course_id || '');
    setErrors({});
    setOpenRoundDialog(true);
  };

  const openEditRoundDialog = (round: TournamentRound) => {
    setCurrentRound(round);
    setRoundName(round.name || '');
    setRoundDate(round.date ? new Date(round.date) : new Date());
    setRoundNumber(round.round_number);
    setCourseId(round.course_id || '');
    setErrors({});
    setOpenRoundDialog(true);
  };

  const closeRoundDialog = () => {
    setOpenRoundDialog(false);
  };

  const openDeleteRoundDialog = (round: TournamentRound) => {
    setRoundToDelete(round);
    setDeleteRoundDialogOpen(true);
  };

  const closeDeleteRoundDialog = () => {
    setRoundToDelete(null);
    setDeleteRoundDialogOpen(false);
  };

  const validateRoundForm = () => {
    const newErrors: { [key: string]: string } = {};
    
    if (!roundName.trim()) {
      newErrors.roundName = 'Round name is required';
    }
    
    if (!roundDate) {
      newErrors.roundDate = 'Round date is required';
    }
    
    if (!roundNumber || roundNumber < 1) {
      newErrors.roundNumber = 'Valid round number is required';
    }
    
    if (!courseId) {
      newErrors.courseId = 'Course is required';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveRound = async () => {
    if (!validateRoundForm() || !id) return;
    
    try {
      if (currentRound) {
        // Update existing round
        const { error } = await supabase
          .from('tournament_rounds')
          .update({ 
            name: roundName,
            date: formatDateForDB(roundDate)!,
            round_number: roundNumber,
            course_id: courseId
          })
          .eq('id', currentRound.id);
        
        if (error) throw error;
        
        // Update local state
        setRounds((prev) =>
          prev.map((round) => {
            if (round.id !== currentRound.id) return round;
            const selectedCourse = courses.find((c) => c.id === courseId);
            return {
              ...round,
              name: roundName,
              date: formatDateForDB(roundDate) || null,
              round_number: roundNumber,
              course_id: courseId,
              course: normalizeCourseDisplay(
                selectedCourse
                  ? {
                      name: selectedCourse.name,
                    }
                  : undefined
              ),
            };
          })
        );
      } else {
        // Create new round
        const { data, error } = await supabase
          .from('tournament_rounds')
          .insert([{ 
            tournament_id: id, 
            name: roundName,
            date: formatDateForDB(roundDate)!,
            round_number: roundNumber,
            course_id: courseId
          }])
          .select(`
            *,
            course:course_id (id, name)
          `);
        
        if (error) throw error;
        
        // Update local state
        if (data && data.length > 0) {
          const insertedRound = normalizeTournamentRound(data[0]);
          setRounds((prev) => [...prev, insertedRound]);
        }
      }
      
      closeRoundDialog();
    } catch (error) {
      console.error('Error saving round:', error);
    }
  };

  const handleDeleteRound = async () => {
    if (!roundToDelete) return;
    
    try {
      // Check if there are scores for this round
      const { data: scoresData, error: scoresError } = await supabase
        .from('tournament_scores')
        .select('id')
        .eq('round_id', roundToDelete.id)
        .limit(1);
      
      if (scoresError) throw scoresError;
      
      if (scoresData && scoresData.length > 0) {
        throw new Error('Cannot delete round with existing scores');
      }
      
      // Delete the round
      const { error } = await supabase
        .from('tournament_rounds')
        .delete()
        .eq('id', roundToDelete.id);
      
      if (error) throw error;
      
      // Update local state
      setRounds(rounds.filter(round => round.id !== roundToDelete.id));
      closeDeleteRoundDialog();
    } catch (error) {
      console.error('Error deleting round:', error);
      alert(error instanceof Error ? error.message : 'Error deleting round');
      closeDeleteRoundDialog();
    }
  };

  const handleManageScores = (roundId: string) => {
    navigate(`/admin/tournaments/${id}/rounds/${roundId}/scores`);
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button component={Link} to="/admin/tournaments" sx={{ mt: 2 }}>
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/admin/tournaments/edit/${id}`}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h5" component="h1">
          Rounds Management: {tournament.name}
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" gutterBottom>
              Tournament Details
            </Typography>
            <Typography variant="body1">
              <strong>Start Date:</strong> {formatDate(tournament.start_date)}
            </Typography>
            <Typography variant="body1">
              <strong>End Date:</strong> {formatDate(tournament.end_date)}
            </Typography>
            <Typography variant="body1">
              <strong>Number of Rounds:</strong> {rounds.length}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6} sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={openAddRoundDialog}
            >
              Add Round
            </Button>
          </Grid>
        </Grid>
      </Paper>

      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Tournament Rounds
        </Typography>

        {rounds.length > 0 ? (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Round Number</TableCell>
                  <TableCell>Name</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Course</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rounds.sort((a, b) => a.round_number - b.round_number).map((round) => (
                  <TableRow key={round.id} hover>
                    <TableCell>{round.round_number}</TableCell>
                    <TableCell>{round.name}</TableCell>
                    <TableCell>{formatDate(round.date)}</TableCell>
                    <TableCell>{round.course?.name || 'N/A'}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="Manage Scores">
                        <IconButton
                          color="primary"
                          onClick={() => handleManageScores(round.id)}
                        >
                          <ScoreIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit Round">
                        <IconButton
                          color="primary"
                          onClick={() => openEditRoundDialog(round)}
                        >
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete Round">
                        <IconButton
                          color="error"
                          onClick={() => openDeleteRoundDialog(round)}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Box sx={{ textAlign: 'center', py: 3 }}>
            <Typography variant="body1">
              No rounds have been added yet.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Click "Add Round" to create your first tournament round.
            </Typography>
          </Box>
        )}
      </Paper>

      {/* Round Dialog */}
      <Dialog open={openRoundDialog} onClose={closeRoundDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{currentRound ? 'Edit Round' : 'Add Round'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                autoFocus
                margin="dense"
                label="Round Name"
                type="text"
                fullWidth
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                error={!!errors.roundName}
                helperText={errors.roundName}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                margin="dense"
                label="Round Number"
                type="number"
                fullWidth
                value={roundNumber}
                onChange={(e) => setRoundNumber(parseInt(e.target.value) || 0)}
                error={!!errors.roundNumber}
                helperText={errors.roundNumber}
                InputProps={{ inputProps: { min: 1 } }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <DatePicker
                  label="Round Date"
                  value={roundDate}
                  onChange={(newValue) => setRoundDate(newValue)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      margin: 'dense',
                      error: !!errors.roundDate,
                      helperText: errors.roundDate,
                    },
                  }}
                />
              </LocalizationProvider>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth margin="dense" error={!!errors.courseId}>
                <InputLabel id="course-select-label">Course</InputLabel>
                <Select
                  labelId="course-select-label"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value as string)}
                  label="Course"
                >
                  {courses.map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.name}
                    </MenuItem>
                  ))}
                </Select>
                {errors.courseId && <FormHelperText>{errors.courseId}</FormHelperText>}
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeRoundDialog}>Cancel</Button>
          <Button onClick={handleSaveRound} color="primary">
            {currentRound ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Round Confirmation Dialog */}
      <Dialog open={deleteRoundDialogOpen} onClose={closeDeleteRoundDialog}>
        <DialogTitle>Delete Round</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the round "{roundToDelete?.name}"?
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            This action cannot be undone. All scores associated with this round will be lost.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDeleteRoundDialog}>Cancel</Button>
          <Button onClick={handleDeleteRound} color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentRounds;
