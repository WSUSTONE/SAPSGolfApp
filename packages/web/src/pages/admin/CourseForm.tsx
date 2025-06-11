import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
// import Divider from '@mui/material/Divider'; // Unused for now
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
// import InputAdornment from '@mui/material/InputAdornment'; // Unused for now
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Search as SearchIcon,
  Add as AddIcon
  // Place as PlaceIcon, // Unused for now
  // GolfCourse as GolfCourseIcon // Unused for now
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
// Import shared types and repositories
import { ApiCourseResponse as ApiCourse } from '@saps-golf/shared/api/golfCourse';
import { Course, Tee } from '@saps-golf/shared/types';
import { ServiceFactory } from '@saps-golf/shared/services/serviceFactory';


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

const CourseForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNewCourse = !id;
  const supabase = useSupabase();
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
  const [teeFormOpen, setTeeFormOpen] = useState(false);
  const [currentTee, setCurrentTee] = useState<Partial<Tee> | null>(null);
  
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
        city: courseData.location?.city || '',
        state: courseData.location?.state || '',
        country: courseData.location?.country || '',
        phone: courseData.contact?.phone || '', // Assuming contact info might be part of CourseFormState
        email: courseData.contact?.email || '',
        website: courseData.contact?.website || '',
        latitude: courseData.location?.latitude,
        longitude: courseData.location?.longitude
      });

      // Load tees for the course
      const courseTees = await courseRepository.getCourseTees(courseId);
      setTees(courseTees);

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

  const handleSelectApiCourse = async (course: ApiCourse) => {
    // setSelectedApiCourse(course); // This state is not used, the 'course' param is used directly
    setSaving(true);
    setError(null);
    
    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const courseRepository = serviceFactory.getCourseRepository();
      
      // Create the basic course object
      const newCourse: Partial<Course> = {
        id: undefined, // Will be auto-generated by the database
        name: course.course_name || course.club_name,
        location: {
          city: course.location?.city || '',
          state: course.location?.state || '',
          country: course.location?.country || 'USA',
          latitude: course.location?.latitude || course.location?.latitude,
          longitude: course.location?.longitude || course.location?.longitude,
        }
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
    setCurrentTee({ course_id: id, name: '', color: '', rating: 0, slope: 0, yardage: 0, is_default: false });
    setTeeFormOpen(true);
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
        location: {
          city: course.city,
          state: course.state,
          country: course.country
        },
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
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Paper elevation={3} sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h5">
            {isNewCourse ? 'Add New Course' : 'Edit Course'}
          </Typography>
          <Button 
            startIcon={<ArrowBackIcon />} 
            component={Link} 
            to="/admin/courses"
          >
            Back to Courses
          </Button>
        </Box>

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
              sx={{ mb: 2 }}
            >
              Add New Tee
            </Button>
            {teesLoading ? (
              <CircularProgress />
            ) : tees.length > 0 ? (
              <List>
                {tees.map((tee) => (
                  <ListItem key={tee.id}>
                    <ListItemText 
                      primary={tee.name} 
                      secondary={`Color: ${tee.color}, Rating: ${tee.rating}, Slope: ${tee.slope}, Yardage: ${tee.yardage}`}
                    />
                    {/* TODO: Add Edit and Delete buttons here */}
                  </ListItem>
                ))}
              </List>
            ) : (
              <Typography>No tees added yet. Import from API or add manually.</Typography>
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
    </Box>
  );
};

export default CourseForm;
