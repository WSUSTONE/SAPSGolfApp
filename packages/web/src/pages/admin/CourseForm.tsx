import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import { alpha } from '@mui/material';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Search as SearchIcon,
  Add as AddIcon,
  Male as MaleIcon,
  Female as FemaleIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import AdminHero from '../../components/admin/common/AdminHero';
import { adminPanelPaperSx } from '../../components/admin/common/adminModernStyles';
import { getAdminButtonStyles } from '../../components/admin/common/adminThemeColors';
// Import shared types and repositories
import { ApiCourseResponse as ApiCourse, getGolfCourseDetails } from '@saps-golf/core/api/golfCourse';
import { Course, Tee } from '@saps-golf/core/types';
import { ServiceFactory } from '@saps-golf/core/services/serviceFactory';


// Helper function to determine tee color from its name
const getTeeColorFromName = (teeName: string): string => {
  const lowerName = teeName.toLowerCase();
  if (lowerName.includes('blue')) return 'blue';
  if (lowerName.includes('white')) return 'white';
  if (lowerName.includes('red')) return 'red';
  if (lowerName.includes('gold')) return 'gold';
  if (lowerName.includes('black')) return 'black';
  if (lowerName.includes('green')) return 'green';
  if (lowerName.includes('yellow')) return 'yellow';
  // Add more common tee colors if needed
  return 'grey'; // Default color
};

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`course-tabpanel-${index}`}
      aria-labelledby={`course-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

// Interface for the course form state
interface CourseFormState {
  id?: string;
  name: string;
  city: string;
  state: string;
  country: string;
  phone?: string;
  email?: string;
  website?: string;
  latitude?: number;
  longitude?: number;
}

interface CourseHoleData {
  tee_id: string;
  hole_number: number;
  par: number;
  yardage: number | null;
  stroke_index: number | null;
}

const CourseForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNewCourse = !id;
  const supabase = useSupabase();
  const muiTheme = useTheme();
  const buttonStyles = getAdminButtonStyles('green');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ApiCourse[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  // const [selectedApiCourse, setSelectedApiCourse] = useState<ApiCourse | null>(null); // This state is not used
  const [tees, setTees] = useState<Tee[]>([]);
  const [teesLoading, setTeesLoading] = useState<boolean>(false);
  const [holeData, setHoleData] = useState<CourseHoleData[]>([]);
  
  
  // Course state
  const [course, setCourse] = useState<CourseFormState>({
    name: '',
    city: '',
    state: '',
    country: ''
    // par, holes, rating, slope, yards are tee-specific or standard
  });

  // Load course data if editing
  useEffect(() => {
    if (id) {
      loadCourse(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadCourse = async (courseId: string) => {
    setLoading(true);
    setTeesLoading(true);
    setError(null);

    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const courseRepository = serviceFactory.getCourseRepository();
      const courseData = await courseRepository.getCourseById(courseId);
      
      if (!courseData) {
        setError('Course not found');
        return;
      }
      
      setCourse({
        id: courseData.id, // Make sure to set the id when loading existing course
        name: courseData.name,
        city: courseData.city || '',
        state: courseData.state || '',
        country: courseData.country || ''
      });

      // Load tees for the course
      const courseTees = await courseRepository.getCourseTees(courseId);
      setTees(courseTees);

      // Load hole data (par, yardage, stroke_index) for all tees
      const { data: holes } = await (supabase as any)
        .from('course_data')
        .select('tee_id, hole_number, par, yardage, stroke_index')
        .eq('course_id', courseId)
        .order('hole_number');
      setHoleData(Array.isArray(holes) ? holes : []);

    } catch (err) {
      console.error('Error loading course:', err);
      setError('Failed to load course. Please try again.');
    } finally {
      setLoading(false);
      setTeesLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearchLoading(true);
    setError(null);
    
    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const courseRepository = serviceFactory.getCourseRepository();
      const results = await courseRepository.searchApiCourses(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setError('No courses found. Try a different search term.');
      }
    } catch (error) {
      console.error('Error searching courses:', error);
      setError('Failed to search for courses. Please try again.');
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSelectApiCourse = async (summary: ApiCourse) => {
    setSaving(true);
    setError(null);
    
    try {
      const course = await getGolfCourseDetails(supabase, summary.id);
      const serviceFactory = ServiceFactory.create(supabase);
      const courseRepository = serviceFactory.getCourseRepository();
      
      // Create the basic course object
      const newCourse: Partial<Course> = {
        id: undefined, // Will be auto-generated by the database
        name: course.course_name || course.club_name,
        city: course.location?.city || '',
        state: course.location?.state || '',
        country: course.location?.country || 'USA',
        latitude: course.location?.latitude ?? course.latitude ?? null,
        longitude: course.location?.longitude ?? course.longitude ?? null,
      };
      
      // Save the course using the repository
      const savedCourse = await courseRepository.saveCourse(newCourse as Course);
      
      if (!savedCourse) {
        throw new Error('Failed to create course record');
      }

      const courseId = savedCourse.id;

      // Step 2: Create tees for the course
      const teePromises = [];
      let isFirstTee = true; // For setting default tee

      // Process male tees
      if (course.tees?.male) {
        for (const apiTee of course.tees.male) {
          const tee: Tee = {
            id: '', // Will be auto-generated
            course_id: courseId,
            name: apiTee.tee_name,
            rating: apiTee.course_rating,
            color: getTeeColorFromName(apiTee.tee_name),
            slope: apiTee.slope_rating,
            yardage: apiTee.yardage || 0,
            is_default: isFirstTee,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          teePromises.push(courseRepository.saveCourseTee(tee));
          if (isFirstTee) isFirstTee = false;
        }
      }

      // Process female tees
      if (course.tees?.female) {
        for (const apiTee of course.tees.female) {
          const tee: Tee = {
            id: '', // Will be auto-generated
            course_id: courseId,
            name: apiTee.tee_name,
            rating: apiTee.course_rating, 
            color: getTeeColorFromName(apiTee.tee_name),
            slope: apiTee.slope_rating,
            yardage: apiTee.yardage || 0,
            is_default: isFirstTee,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          teePromises.push(courseRepository.saveCourseTee(tee));
          if (isFirstTee) isFirstTee = false;
        }
      }
      
      // Wait for all tee creation operations to complete
      await Promise.all(teePromises);

      // Reload the course data into the form and navigate to the tees tab
      await loadCourse(courseId);
      setTabValue(1); // Navigate to Tees tab (index 1)
      setSuccess(true); // Set success to true, message is in Alert component
      navigate(`/admin/courses/${courseId}`, { replace: true }); // Update URL without adding to history
    } catch (err) {
      console.error('Error importing course:', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleAddTeeClick = () => {
    const tee: Tee = {
      id: '',
      course_id: id || '',
      name: '',
      color: '',
      rating: 0,
      slope: 0,
      yardage: 0,
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    setTees([...tees, tee]);
    setTeesLoading(true);
  };

  // TODO: Add handleEditTeeClick, handleTeeFormClose, handleTeeFormSave, handleTeeDelete

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCourse(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const courseRepository = serviceFactory.getCourseRepository();
      
      // Create the course object with proper structure for the repository
      const courseData: Course = {
        id: id || '', // Empty string for new courses
        name: course.name,
        city: course.city,
        state: course.state,
        country: course.country,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      
      const savedCourse = await courseRepository.saveCourse(courseData);
      
      if (!savedCourse) {
        throw new Error('Failed to save course');
      }
      
      setSuccess(true);
      
      // Redirect based on whether this was a new course or an update
      if (isNewCourse) {
        navigate(`/admin/courses/${savedCourse.id}`);
      } else {
        navigate('/admin/courses');
      }
    } catch (err) {
      console.error('Error saving course:', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <>
        <AdminHero
          theme="green"
          title={isNewCourse ? 'Add New Course' : (course.name || 'Course Details')}
          subtitle="Manage course details, tee boxes, and scorecard data"
          showReturnButton={false}
        />
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '40vh' }}>
          <CircularProgress />
        </Box>
      </>
    );
  }

  return (
    <>
      <AdminHero
        theme="green"
        title={isNewCourse ? 'Add New Course' : (course.name || 'Course Details')}
        subtitle={isNewCourse ? 'Add a new golf course manually or import from the API' : `${[course.city, course.state, course.country].filter(Boolean).join(', ')}`}
        showReturnButton={false}
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<ArrowBackIcon />}
            component={Link}
            to="/admin/courses"
            sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
          >
            Back to Courses
          </Button>
        }
      />

      <Paper elevation={0} sx={theme => ({ ...adminPanelPaperSx(theme), mt: 0 })}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>Course saved successfully!</Alert>}

        <Tabs value={tabValue} onChange={handleTabChange} aria-label="course form tabs">
          <Tab label="Basic Information" />
          <Tab label="Tees" />
          <Tab label="Search Golf Course" />
        </Tabs>
        
        <TabPanel value={tabValue} index={0}>
          <form onSubmit={handleSubmit}>
            <Grid container spacing={3}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Course Name"
                  name="name"
                  value={course.name}
                  onChange={handleChange}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="City"
                  name="city"
                  value={course.city}
                  onChange={handleChange}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="State"
                  name="state"
                  value={course.state}
                  onChange={handleChange}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Country"
                  name="country"
                  value={course.country}
                  onChange={handleChange}
                  required
                />
              </Grid>
              <Grid item xs={12}>
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  startIcon={<SaveIcon />}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Course'}
                </Button>
              </Grid>
            </Grid>
          </form>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <Box sx={{ my: 2 }}>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleAddTeeClick}
              sx={{ mb: 3 }}
            >
              Add New Tee
            </Button>

            {teesLoading ? (
              <CircularProgress />
            ) : tees.length === 0 ? (
              <Typography color="text.secondary">
                No tees added yet. Import from the Search tab or add manually.
              </Typography>
            ) : (
              <Grid container spacing={3}>
                {tees
                  .slice()
                  .sort((a, b) => {
                    // Sort: men first, then women; within gender by yardage desc
                    const ga = (a as any).gender ?? '';
                    const gb = (b as any).gender ?? '';
                    if (ga !== gb) return ga === 'women' ? 1 : -1;
                    return ((b as any).yardage ?? 0) - ((a as any).yardage ?? 0);
                  })
                  .map((tee) => {
                    const teeHoles = holeData
                      .filter(h => h.tee_id === tee.id)
                      .sort((a, b) => a.hole_number - b.hole_number);
                    const gender = (tee as any).gender as string | null;
                    const parTotal = (tee as any).par_total as number | null;
                    const parFront = (tee as any).par_front as number | null;
                    const parBack = (tee as any).par_back as number | null;
                    const frontHoles = teeHoles.filter(h => h.hole_number <= 9);
                    const backHoles = teeHoles.filter(h => h.hole_number >= 10);
                    const totalYards = teeHoles.reduce((s, h) => s + (h.yardage ?? 0), 0);
                    const frontYards = frontHoles.reduce((s, h) => s + (h.yardage ?? 0), 0);
                    const backYards = backHoles.reduce((s, h) => s + (h.yardage ?? 0), 0);
                    const teeColor = getTeeColorFromName(tee.name);
                    const teeDisplayColor = teeColor === 'white' ? '#e0e0e0'
                      : teeColor === 'gold' ? '#FFD700'
                      : teeColor === 'grey' ? '#9e9e9e'
                      : teeColor;
                    const isDark = muiTheme.palette.mode === 'dark';

                    return (
                      <Grid item xs={12} key={tee.id}>
                        <Card
                          variant="outlined"
                          sx={{
                            borderLeft: `6px solid ${teeDisplayColor}`,
                            bgcolor: isDark ? alpha('#1e293b', 0.96) : '#ffffff',
                            borderColor: isDark ? alpha('#334155', 0.6) : alpha('#e2e8f0', 1),
                          }}
                        >
                          <CardContent sx={{ pb: 1 }}>
                            {/* Header row */}
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                              <Box
                                sx={{
                                  width: 18, height: 18, borderRadius: '50%',
                                  bgcolor: teeDisplayColor,
                                  border: '1px solid rgba(0,0,0,0.2)',
                                  flexShrink: 0,
                                }}
                              />
                              <Typography variant="h6" fontWeight={700}>{tee.name}</Typography>
                              {gender === 'men' && (
                                <Chip icon={<MaleIcon />} label="Men" size="small" color="primary" variant="outlined" />
                              )}
                              {gender === 'women' && (
                                <Chip icon={<FemaleIcon />} label="Women" size="small" color="secondary" variant="outlined" />
                              )}
                              <Box sx={{ ml: 'auto', display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                                <Box sx={{ textAlign: 'center' }}>
                                  <Typography variant="caption" color="text.secondary" display="block">Rating</Typography>
                                  <Typography variant="body1" fontWeight={700}>{tee.rating}</Typography>
                                </Box>
                                <Box sx={{ textAlign: 'center' }}>
                                  <Typography variant="caption" color="text.secondary" display="block">Slope</Typography>
                                  <Typography variant="body1" fontWeight={700}>{tee.slope}</Typography>
                                </Box>
                                <Box sx={{ textAlign: 'center' }}>
                                  <Typography variant="caption" color="text.secondary" display="block">Par</Typography>
                                  <Typography variant="body1" fontWeight={700}>
                                    {parTotal ?? (teeHoles.reduce((s, h) => s + h.par, 0) || '—')}
                                  </Typography>
                                </Box>
                                <Box sx={{ textAlign: 'center' }}>
                                  <Typography variant="caption" color="text.secondary" display="block">Yards</Typography>
                                  <Typography variant="body1" fontWeight={700}>
                                    {totalYards > 0 ? totalYards.toLocaleString() : (tee.yardage ? tee.yardage.toLocaleString() : '—')}
                                  </Typography>
                                </Box>
                              </Box>
                            </Box>

                            <Divider sx={{ mb: 1.5, borderColor: isDark ? alpha('#334155', 0.6) : alpha('#e2e8f0', 1) }} />

                            {/* Hole-by-hole scorecard */}
                            {teeHoles.length > 0 ? (
                              <TableContainer>
                                <Table size="small" sx={{ '& th, & td': { px: 0.75, py: 0.4, textAlign: 'center', fontSize: '0.75rem' } }}>
                                  <TableHead>
                                    <TableRow sx={{ bgcolor: isDark ? alpha('#334155', 0.5) : alpha('#f1f5f9', 0.9) }}>
                                      <TableCell sx={{ textAlign: 'left !important', fontWeight: 700, minWidth: 48 }}>Hole</TableCell>
                                      {frontHoles.map(h => (
                                        <TableCell key={h.hole_number} sx={{ fontWeight: 700 }}>{h.hole_number}</TableCell>
                                      ))}
                                      {frontHoles.length > 0 && <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#334155', 0.7) : alpha('#e2e8f0', 0.8) }}>OUT</TableCell>}
                                      {backHoles.map(h => (
                                        <TableCell key={h.hole_number} sx={{ fontWeight: 700 }}>{h.hole_number}</TableCell>
                                      ))}
                                      {backHoles.length > 0 && <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#334155', 0.7) : alpha('#e2e8f0', 0.8) }}>IN</TableCell>}
                                      {teeHoles.length > 9 && <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#475569', 0.7) : alpha('#cbd5e1', 0.8) }}>TOT</TableCell>}
                                    </TableRow>
                                  </TableHead>
                                  <TableBody>
                                    {/* Par row */}
                                    <TableRow>
                                      <TableCell sx={{ textAlign: 'left !important', fontWeight: 600, color: 'text.secondary' }}>Par</TableCell>
                                      {frontHoles.map(h => <TableCell key={h.hole_number}>{h.par}</TableCell>)}
                                      {frontHoles.length > 0 && (
                                        <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }}>
                                          {parFront ?? frontHoles.reduce((s, h) => s + h.par, 0)}
                                        </TableCell>
                                      )}
                                      {backHoles.map(h => <TableCell key={h.hole_number}>{h.par}</TableCell>)}
                                      {backHoles.length > 0 && (
                                        <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }}>
                                          {parBack ?? backHoles.reduce((s, h) => s + h.par, 0)}
                                        </TableCell>
                                      )}
                                      {teeHoles.length > 9 && (
                                        <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#334155', 0.4) : alpha('#f1f5f9', 1) }}>
                                          {parTotal ?? teeHoles.reduce((s, h) => s + h.par, 0)}
                                        </TableCell>
                                      )}
                                    </TableRow>
                                    {/* Yardage row */}
                                    {teeHoles.some(h => h.yardage) && (
                                      <TableRow sx={{ bgcolor: 'rgba(0,0,0,0.02)' }}>
                                        <TableCell sx={{ textAlign: 'left !important', fontWeight: 600, color: 'text.secondary' }}>Yards</TableCell>
                                        {frontHoles.map(h => <TableCell key={h.hole_number}>{h.yardage ?? '—'}</TableCell>)}
                                        {frontHoles.length > 0 && (
                                          <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }}>
                                            {frontYards > 0 ? frontYards : '—'}
                                          </TableCell>
                                        )}
                                        {backHoles.map(h => <TableCell key={h.hole_number}>{h.yardage ?? '—'}</TableCell>)}
                                        {backHoles.length > 0 && (
                                          <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }}>
                                            {backYards > 0 ? backYards : '—'}
                                          </TableCell>
                                        )}
                                        {teeHoles.length > 9 && (
                                          <TableCell sx={{ fontWeight: 700, bgcolor: isDark ? alpha('#334155', 0.4) : alpha('#f1f5f9', 1) }}>
                                            {totalYards > 0 ? totalYards.toLocaleString() : '—'}
                                          </TableCell>
                                        )}
                                      </TableRow>
                                    )}
                                    {/* Stroke index row */}
                                    {teeHoles.some(h => h.stroke_index != null) && (
                                      <TableRow>
                                        <TableCell sx={{ textAlign: 'left !important', fontWeight: 600, color: 'text.secondary' }}>H'cap</TableCell>
                                        {frontHoles.map(h => (
                                          <TableCell key={h.hole_number} sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                                            {h.stroke_index ?? '—'}
                                          </TableCell>
                                        ))}
                                        {frontHoles.length > 0 && <TableCell sx={{ bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }} />}
                                        {backHoles.map(h => (
                                          <TableCell key={h.hole_number} sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                                            {h.stroke_index ?? '—'}
                                          </TableCell>
                                        ))}
                                        {backHoles.length > 0 && <TableCell sx={{ bgcolor: isDark ? alpha('#1e293b', 0.6) : alpha('#f8fafc', 1) }} />}
                                        {teeHoles.length > 9 && <TableCell sx={{ bgcolor: isDark ? alpha('#334155', 0.4) : alpha('#f1f5f9', 1) }} />}
                                      </TableRow>
                                    )}
                                  </TableBody>
                                </Table>
                              </TableContainer>
                            ) : (
                              <Typography variant="caption" color="text.secondary">
                                No hole data available for this tee.
                              </Typography>
                            )}
                          </CardContent>
                        </Card>
                      </Grid>
                    );
                  })}
              </Grid>
            )}
          </Box>
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom>
              Search External Golf Course API
              Search for a golf course to import
            </Typography>
            <Box sx={{ display: 'flex', mb: 2 }}>
              <TextField
                fullWidth
                label="Search Golf Courses"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter course name or location"
                variant="outlined"
                sx={{ mr: 1 }}
              />
              <Button
                variant="contained"
                color="primary"
                onClick={handleSearch}
                disabled={searchLoading}
                startIcon={<SearchIcon />}
              >
                {searchLoading ? 'Searching...' : 'Search'}
              </Button>
            </Box>
          </Box>
          
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          
          <Grid container spacing={2}>
            {searchResults.map((course) => (
              <Grid item xs={12} md={6} lg={4} key={course.id}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {course.course_name || course.club_name}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      {course.location?.city || ''}, {course.location?.state || ''}
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Button 
                      size="small" 
                      color="primary"
                      onClick={() => handleSelectApiCourse(course)}
                      disabled={saving}
                    >
                      {saving ? 'Importing...' : 'Import'}
                    </Button>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>
      </Paper>
    </>
  );
};

export default CourseForm;
