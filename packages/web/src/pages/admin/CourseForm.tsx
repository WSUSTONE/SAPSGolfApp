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
import Divider from '@mui/material/Divider';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Search as SearchIcon,
  Add as AddIcon,
  Place as PlaceIcon,
  GolfCourse as GolfCourseIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';
import { searchCourses } from '../../api/golfCourseApi';

// Import shared types and repositories
import { ApiCourse, ApiCourseResponse } from '@saps-golf/shared/types/api';
import { Course, Tee } from '@saps-golf/shared/types';
import { ServiceFactory } from '@saps-golf/shared/services/serviceFactory';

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
  
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ApiCourseResponse[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedApiCourse, setSelectedApiCourse] = useState<ApiCourse | null>(null);
  
  // Course state
  const [course, setCourse] = useState({
    name: '',
    city: '',
    state: '',
    country: '',
    par: 72,
    holes: 18,
    rating: 0,
    slope: 0,
    yards: 0
  });

  // Load course data if editing
  useEffect(() => {
    if (id) {
      loadCourse(id);
    }
  }, [id]);

  const loadCourse = async (courseId: string) => {
    setLoading(true);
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
        name: courseData.name,
        city: courseData.location?.city || '',
        state: courseData.location?.state || '',
        country: courseData.location?.country || '',
        par: 72, // Default values, replace with actual values if available
        holes: 18,
        rating: 0,
        slope: 0,
        yards: 0
      });
    } catch (err) {
      console.error('Error loading course:', err);
      setError('Failed to load course. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearchLoading(true);
    setError(null);
    
    try {
      const results = await searchCourses(searchQuery);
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
    setSelectedApiCourse(course);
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
          latitude: course.location?.latitude || course.latitude,
          longitude: course.location?.longitude || course.longitude,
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

      // Process male tees
      if (course.tees?.male) {
        for (const apiTee of course.tees.male) {
          const tee: Tee = {
            id: '', // Will be auto-generated
            course_id: courseId,
            name: apiTee.tee_name,
            rating: apiTee.course_rating,
            color: apiTee.tee_name,
            slope: apiTee.slope_rating,
            yardage: apiTee.yardage || 0,
            is_default: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          teePromises.push(courseRepository.saveCourseTee(tee));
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
            color: apiTee.tee_name,
            slope: apiTee.slope_rating,
            yardage: apiTee.yardage || 0,
            is_default: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          teePromises.push(courseRepository.saveCourseTee(tee));
        }
      }
      
      // Wait for all tee creation operations to complete
      await Promise.all(teePromises);

      navigate(`/admin/courses/${courseId}`);
    } catch (err) {
      console.error('Error importing course:', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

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
        
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="course form tabs">
          <Tab label="Basic Information" />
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
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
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
