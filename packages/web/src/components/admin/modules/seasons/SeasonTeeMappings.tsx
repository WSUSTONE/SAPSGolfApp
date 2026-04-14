import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Tooltip,
  Chip,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import SectionHeader from '../../common/SectionHeader';
import { getAdminThemeColors } from '../../common/adminThemeColors';

interface Season {
  id: string;
  name: string;
  is_active: boolean | null;
}

interface Course {
  id: string;
  name: string;
}

interface Tee {
  id: string;
  name: string;
  slope: number;
  rating: number;
  course_id: string;
  back_nine_rating: number | null;
  back_nine_slope: number | null;
  front_nine_rating: number | null;
  front_nine_slope: number | null;
  par_back: number | null;
  par_front: number | null;
  par_total: number | null;
  created_at: string | null;
  updated_at: string | null;
}

interface SeasonTeeMapping {
  course_id: string;
  course_name: string;
  position_group: number;
  tee_id: string;
  tee_name: string;
  tee_slope: number;
  tee_rating: number;
}

interface MappingDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (mapping: { course_id: string; position_group: number; tee_id: string }) => void;
  seasons: Season[];
  courses: Course[];
  tees: Tee[];
  initialData?: SeasonTeeMapping;
  loadTeesForCourse: (courseId: string) => Promise<void>;
  setTees: (tees: Tee[]) => void;
}

const MappingDialog: React.FC<MappingDialogProps> = ({
  open,
  onClose,
  onSave,
  courses,
  tees,
  initialData,
  loadTeesForCourse,
  setTees,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedPositionGroup, setSelectedPositionGroup] = useState<number>(1);
  const [selectedTeeId, setSelectedTeeId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialData) {
      setSelectedCourseId(initialData.course_id);
      setSelectedPositionGroup(initialData.position_group);
      setSelectedTeeId(initialData.tee_id);
    } else {
      setSelectedCourseId('');
      setSelectedPositionGroup(1);
      setSelectedTeeId('');
    }
  }, [initialData, open]);

  // Load tees when course changes
  useEffect(() => {
    if (selectedCourseId) {
      loadTeesForCourse(selectedCourseId);
    } else {
      setTees([]);
    }
  }, [selectedCourseId]);

  const handleSave = async () => {
    if (!selectedCourseId || !selectedTeeId) return;
    
    setLoading(true);
    try {
      await onSave({
        course_id: selectedCourseId,
        position_group: selectedPositionGroup,
        tee_id: selectedTeeId,
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  // Filter by course and deduplicate by tee name (keep highest rating = 18-hole version)
  const filteredTees = (() => {
    const courseTees = tees.filter(tee => selectedCourseId === '' || tee.course_id === selectedCourseId);
    const byName = new Map<string, Tee>();
    for (const tee of courseTees) {
      const existing = byName.get(tee.name);
      if (!existing || tee.rating > existing.rating) {
        byName.set(tee.name, tee);
      }
    }
    return Array.from(byName.values());
  })();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {initialData ? 'Edit Tee Mapping' : 'Add Tee Mapping'}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <FormControl fullWidth>
            <InputLabel>Course</InputLabel>
            <Select
              value={selectedCourseId}
              label="Course"
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSelectedTeeId(''); // Reset tee selection when course changes
              }}
            >
              {courses.map(course => (
                <MenuItem key={course.id} value={course.id}>
                  {course.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth>
            <InputLabel>Position Group</InputLabel>
            <Select
              value={selectedPositionGroup}
              label="Position Group"
              onChange={(e) => setSelectedPositionGroup(Number(e.target.value))}
            >
              <MenuItem value={1}>
                <Box>
                  <Typography variant="body2">Positions 1-3 (Harder/Back Tees)</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Better players play the more challenging tees
                  </Typography>
                </Box>
              </MenuItem>
              <MenuItem value={2}>
                <Box>
                  <Typography variant="body2">Positions 4-6 (Easier/Forward Tees)</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Higher handicap players play the easier tees
                  </Typography>
                </Box>
              </MenuItem>
              <MenuItem value={3}>
                <Box>
                  <Typography variant="body2">Senior/Forward (Age-Adjusted)</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Used when players opt into age-adjusted tee assignments
                  </Typography>
                </Box>
              </MenuItem>
            </Select>
          </FormControl>

          <FormControl fullWidth>
            <InputLabel>Tee</InputLabel>
            <Select
              value={selectedTeeId}
              label="Tee"
              onChange={(e) => setSelectedTeeId(e.target.value)}
            >
              {filteredTees.length > 0 ? (
              filteredTees.map(tee => {
                // Determine if this is a harder or easier tee based on slope
                const avgSlope = filteredTees.reduce((sum, t) => sum + (t.slope || 0), 0) / filteredTees.length;
                const isHarderTee = (tee.slope || 0) > avgSlope;
                
                return (
                  <MenuItem key={tee.id} value={tee.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                      <Typography variant="body2" sx={{ flexGrow: 1 }}>
                        {tee.name}
                      </Typography>
                      <Chip 
                        label={isHarderTee ? 'Harder' : 'Easier'} 
                        size="small"
                        color={isHarderTee ? 'error' : 'success'}
                        variant="outlined"
                      />
                      <Typography variant="caption" color="text.secondary">
                        S:{tee.slope} R:{tee.rating}
                      </Typography>
                    </Box>
                  </MenuItem>
                );
              })
            ) : (
              <MenuItem disabled>
                <Typography variant="body2" color="text.secondary">
                  {selectedCourseId ? 'No tees found for this course' : 'Select a course first'}
                </Typography>
              </MenuItem>
            )}
            </Select>
          </FormControl>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!selectedCourseId || !selectedTeeId || loading}
        >
          {loading ? <CircularProgress size={20} /> : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const SeasonTeeMappings: React.FC = () => {
  const supabase = useSupabase();
  const colors = getAdminThemeColors('green'); // Get green theme colors
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [tees, setTees] = useState<Tee[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [mappings, setMappings] = useState<SeasonTeeMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<SeasonTeeMapping | undefined>();

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedSeason) {
      loadMappings();
    }
  }, [selectedSeason]);

  const loadData = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const [seasonsRes, coursesRes] = await Promise.all([
        supabase.from('seasons').select('id, name, is_active').order('name'),
        supabase.from('courses').select('id, name').order('name'),
      ]);

      console.log('SeasonTeeMappings - Debug Data:', {
        seasons: seasonsRes.data,
        courses: coursesRes.data,
        seasonsError: seasonsRes.error,
        coursesError: coursesRes.error
      });

      if (seasonsRes.error) throw seasonsRes.error;
      if (coursesRes.error) throw coursesRes.error;

      setSeasons(seasonsRes.data || [] as Season[]);
      setCourses(coursesRes.data || []);
      setTees([]); // Start with empty tees, will load per course

      // Select active season by default
      const activeSeason = seasonsRes.data?.find(s => s.is_active);
      if (activeSeason) {
        setSelectedSeason(activeSeason.id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const loadTeesForCourse = async (courseId: string) => {
    if (!supabase || !courseId) return;
    
    try {
      console.log('Loading tees for course:', courseId);
      const { data, error } = await (supabase as any).rpc('get_course_tees', {
        p_course_id: courseId
      });

      if (error) throw error;

      console.log('Tees loaded for course:', courseId, data);
      setTees(data || []);
    } catch (err: any) {
      console.error('Error loading tees for course:', err);
      setError(err.message || 'Failed to load tees for course');
      setTees([]);
    }
  };

  const loadMappings = async () => {
    if (!supabase || !selectedSeason) return;

    try {
      const { data, error } = await (supabase as any).rpc('get_season_tee_mappings', {
        p_season_id: selectedSeason,
      });

      if (error) throw error;
      setMappings(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load mappings');
    }
  };

  const handleSaveMapping = async (mapping: { course_id: string; position_group: number; tee_id: string }) => {
    if (!supabase || !selectedSeason) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const { error } = await (supabase as any).rpc('admin_upsert_season_tee_mapping', {
        p_season_id: selectedSeason,
        p_course_id: mapping.course_id,
        p_position_group: mapping.position_group,
        p_tee_id: mapping.tee_id,
      });

      if (error) throw error;

      setSuccess('Tee mapping saved successfully');
      await loadMappings();
      setDialogOpen(false);
      setEditingMapping(undefined);
    } catch (err: any) {
      setError(err.message || 'Failed to save mapping');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMapping = async (courseId: string, positionGroup: number) => {
    if (!supabase || !selectedSeason) return;
    if (!window.confirm('Are you sure you want to delete this tee mapping?')) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const { error } = await (supabase as any).rpc('admin_delete_season_tee_mapping', {
        p_season_id: selectedSeason,
        p_course_id: courseId,
        p_position_group: positionGroup,
      });

      if (error) throw error;

      setSuccess('Tee mapping deleted successfully');
      await loadMappings();
    } catch (err: any) {
      setError(err.message || 'Failed to delete mapping');
    } finally {
      setSaving(false);
    }
  };

  const handleEditMapping = (mapping: SeasonTeeMapping) => {
    setEditingMapping(mapping);
    setDialogOpen(true);
  };

  const handleAddMapping = () => {
    setEditingMapping(undefined);
    setDialogOpen(true);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <SectionHeader
        title="Season Tee Mappings"
        subtitle="Manage tee assignments and slope/rating configurations for each season"
        groupWithContent={true}
        theme="green" // Use green theme
      />
      
      <Box
        sx={{
          backgroundColor: colors.heroBackground, // Use theme hero background
          border: `1px solid ${colors.shadowColor}`, // Use theme shadow color
          borderTop: 'none',
          borderRadius: '0 0 8px 8px',
          p: 2,
          mb: 3,
        }}
      >
        {/* Guidance Section */}
        <Alert
          severity="info"
          sx={{
            mb: 3,
            backgroundColor: (theme) => theme.palette.mode === 'dark' ? 'rgba(30, 41, 59, 0.9)' : 'rgba(255, 255, 255, 0.9)',
            color: colors.accent,
            '& .MuiAlert-icon': {
              color: colors.accent,
            }
          }}
        >
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>How tee mappings work:</strong>
          </Typography>
          <Typography variant="body2" component="div">
            <ul style={{ margin: 0, paddingLeft: '1.5em' }}>
              <li>Each season can have multiple tee assignments</li>
              <li>Tees are used for handicap calculations and score posting</li>
              <li>Slope and rating values come from the official course rating</li>
              <li>You can map multiple tees to the same season (e.g., Men&apos;s & Women&apos;s tees)</li>
            </ul>
          </Typography>
        </Alert>

        {/* Season Selector and Actions */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 3 }}>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel>Season</InputLabel>
            <Select
              value={selectedSeason}
              label="Season"
              onChange={(e) => setSelectedSeason(e.target.value)}
            >
              {seasons.map(season => (
                <MenuItem key={season.id} value={season.id}>
                  {season.name} {season.is_active && '(Active)'}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleAddMapping}
            disabled={!selectedSeason}
          >
            Add Mapping
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
      
      {tees.length === 0 && !loading && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Typography variant="body2">
            <strong>No tees found in the system!</strong>
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Please add tees to your courses first using the Course Management page, then return here to set up tee mappings.
          </Typography>
        </Alert>
      )}

      {selectedSeason ? (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Course</TableCell>
                <TableCell>Position Group</TableCell>
                <TableCell>Tee</TableCell>
                <TableCell align="center">Slope</TableCell>
                <TableCell align="center">Rating</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {mappings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                    <Typography variant="body2" color="text.secondary">
                      No tee mappings found for this season
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                mappings.map((mapping) => (
                  <TableRow key={`${mapping.course_id}-${mapping.position_group}`} hover>
                    <TableCell>{mapping.course_name}</TableCell>
                    <TableCell>
                      <Chip
                        label={
                          mapping.position_group === 1
                            ? 'Positions 1-3'
                            : mapping.position_group === 2
                              ? 'Positions 4-6'
                              : 'Senior/Forward'
                        }
                        size="small"
                        color={
                          mapping.position_group === 1
                            ? 'primary'
                            : mapping.position_group === 2
                              ? 'secondary'
                              : 'warning'
                        }
                      />
                    </TableCell>
                    <TableCell>{mapping.tee_name}</TableCell>
                    <TableCell align="center">{mapping.tee_slope}</TableCell>
                    <TableCell align="center">{mapping.tee_rating}</TableCell>
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                        <Tooltip title="Edit mapping">
                          <IconButton size="small" onClick={() => handleEditMapping(mapping)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete mapping">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteMapping(mapping.course_id, mapping.position_group)}
                            disabled={saving}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Alert severity="info">Please select a season to view tee mappings</Alert>
      )}

      <MappingDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingMapping(undefined);
        }}
        onSave={handleSaveMapping}
        seasons={seasons}
        courses={courses}
        tees={tees}
        initialData={editingMapping}
        loadTeesForCourse={loadTeesForCourse}
        setTees={setTees}
      />
    </>
  );
};

export default SeasonTeeMappings;
