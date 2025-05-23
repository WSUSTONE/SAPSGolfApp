import React, { useState, useEffect } from 'react';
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
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Autocomplete from '@mui/material/Autocomplete';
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
import { searchCourses, saveGolfCourse } from '../../api/golfCourseApi';

// Import the GolfCourse type from the types directory
import { GolfCourse } from '../../types/golfCourse';

// Define an API course interface for use in this component only
interface HoleData {
  par: number;
  yardage: number;
  handicap: number;
}

interface TeeData {
  tee_name: string;
  course_rating: number;
  slope_rating: number;
  total_yards: number;
  holes?: HoleData[];
}

interface ApiCourse {
  id: number;
  club_name: string;
  course_name: string;
  location?: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };
  // Some APIs return location data at the top level
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  tees?: {
    female?: TeeData[];
    male?: TeeData[];
  };
}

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

const CourseForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNewCourse = id === 'new';
  
  const [loading, setLoading] = useState(!isNewCourse);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ApiCourse[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedApiCourse, setSelectedApiCourse] = useState<ApiCourse | null>(null);
  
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

  useEffect(() => {
    const fetchCourse = async () => {
      if (isNewCourse) {
        setLoading(false);
        return;
      }
      
      try {
        const { data, error } = await supabase
          .from('courses')
          .select('*')
          .eq('id', id)
          .single();
        
        if (error) throw error;
        
        setCourse({
          name: data.name || '',
          city: data.city || '',
          state: data.state || '',
          country: data.country || '',
          par: data.par || 72,
          holes: data.holes || 18,
          rating: data.rating || 0,
          slope: data.slope || 0,
          yards: data.yards || 0
        });
      } catch (error) {
        console.error('Error fetching course:', error);
        setError('Failed to load course data.');
      } finally {
        setLoading(false);
      }
    };

    fetchCourse();
  }, [id, isNewCourse]);
  
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearchLoading(true);
    setError(null);
    
    try {
      const results = await searchCourses(searchQuery);
      setSearchResults(results);
      
      if (results.length === 0) {
        setError('No courses found matching your search. Try a different query.');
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
      // Step 1: Insert basic course info into the courses table - match the existing schema
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .insert([{
          name: course.course_name || course.club_name,
          city: course.location?.city || '',
          state: course.location?.state || '',
          country: course.location?.country || ''
          // Removed fields that don't exist in the schema: par, holes, rating, slope, yards
        }])
        .select();
      
      if (courseError) {
        console.error('Error saving to courses table:', courseError);
        throw new Error(courseError.message);
      }
      
      if (!courseData || courseData.length === 0) {
        throw new Error('Failed to retrieve the newly created course data');
      }
      
      const newCourseId = courseData[0].id;
      console.log('Course saved successfully with ID:', newCourseId);
      
      // Step 2: Save tee data
      // Process male tees
      if (course.tees?.male && course.tees.male.length > 0) {
        for (const tee of course.tees.male) {
          try {
            // First check if this tee already exists
            const { data: existingTees, error: queryError } = await supabase
              .from('tees')
              .select('*')
              .eq('name', tee.tee_name)
              .eq('color', tee.tee_name.toLowerCase());
              
            if (queryError) {
              console.error('Error checking for existing tees:', queryError);
              throw queryError;
            }
            
            let teeId: string;
            
            if (existingTees && existingTees.length > 0) {
              // Use the existing tee
              teeId = existingTees[0].id;
              console.log(`Using existing male tee (${tee.tee_name}) with ID:`, teeId);
              
              // Update the existing tee with course_id and the latest rating/slope
              const { error: updateError } = await supabase
                .from('tees')
                .update({
                  course_id: newCourseId,
                  rating: tee.course_rating,
                  slope: tee.slope_rating
                })
                .eq('id', teeId);
                
              if (updateError) {
                console.error('Error updating existing tee:', updateError);
              }
            } else {
              // Create a new tee
              const { data: teeData, error } = await supabase
                .from('tees')
                .insert([{
                  course_id: newCourseId,
                  name: tee.tee_name,
                  color: tee.tee_name.toLowerCase(), // Required field
                  rating: tee.course_rating,
                  slope: tee.slope_rating
                }])
                .select();
                
              if (error) {
                console.error('Error saving male tee data:', error);
                throw error;
              } else if (!teeData || teeData.length === 0) {
                throw new Error('Failed to create new tee');
              }
              
              teeId = teeData[0].id;
              console.log('New male tee saved with ID:', teeId);
            }
            
            // If this tee has hole data, save it to course_data table
            if (tee.holes && tee.holes.length > 0) {
              for (let i = 0; i < tee.holes.length; i++) {
                const hole = tee.holes[i];
                if (hole) {
                  try {
                    // First check if this hole data already exists
                    const { data: existingHoleData, error: holeQueryError } = await supabase
                      .from('course_data')
                      .select('*')
                      .eq('course_id', newCourseId)
                      .eq('tee_id', teeId)
                      .eq('hole_number', i + 1);
                      
                    if (holeQueryError) {
                      console.error(`Error checking for existing hole ${i + 1} data:`, holeQueryError);
                      throw holeQueryError;
                    }
                    
                    if (existingHoleData && existingHoleData.length > 0) {
                      // Update the existing hole data
                      const { error: updateHoleError } = await supabase
                        .from('course_data')
                        .update({
                          course: course.course_name || course.club_name,
                          par: hole.par,
                          yardage: hole.yardage,
                          stroke_index: hole.handicap
                        })
                        .eq('id', existingHoleData[0].id);
                        
                      if (updateHoleError) {
                        console.error(`Error updating hole ${i + 1} data:`, updateHoleError);
                      } else {
                        console.log(`Updated existing hole ${i + 1} data for ${tee.tee_name} tee`);
                      }
                    } else {
                      // Insert new hole data
                      const { error: insertHoleError } = await supabase
                        .from('course_data')
                        .insert([{
                          course_id: newCourseId,
                          tee_id: teeId,
                          course: course.course_name || course.club_name, // Required field
                          hole_number: i + 1,
                          par: hole.par,
                          yardage: hole.yardage, // Note: renamed from yards to yardage
                          stroke_index: hole.handicap // Note: renamed from handicap to stroke_index
                        }]);
                        
                      if (insertHoleError) {
                        console.error(`Error inserting hole ${i + 1} data:`, insertHoleError);
                      } else {
                        console.log(`Inserted new hole ${i + 1} data for ${tee.tee_name} tee`);
                      }
                    }
                  } catch (holeErr) {
                    console.error(`Error processing hole ${i + 1} for male tee:`, holeErr);
                  }
                }
              }
            }
          } catch (err) {
            console.error('Exception saving male tee data:', err);
          }
        }
      }
      
      // Process female tees
      if (course.tees?.female && course.tees.female.length > 0) {
        for (const tee of course.tees.female) {
          try {
            // First check if this tee already exists
            const { data: existingTees, error: queryError } = await supabase
              .from('tees')
              .select('*')
              .eq('name', tee.tee_name)
              .eq('color', tee.tee_name.toLowerCase());
              
            if (queryError) {
              console.error('Error checking for existing tees:', queryError);
              throw queryError;
            }
            
            let teeId: string;
            
            if (existingTees && existingTees.length > 0) {
              // Use the existing tee
              teeId = existingTees[0].id;
              console.log(`Using existing female tee (${tee.tee_name}) with ID:`, teeId);
              
              // Update the existing tee with course_id and the latest rating/slope
              const { error: updateError } = await supabase
                .from('tees')
                .update({
                  course_id: newCourseId,
                  rating: tee.course_rating,
                  slope: tee.slope_rating
                })
                .eq('id', teeId);
                
              if (updateError) {
                console.error('Error updating existing tee:', updateError);
              }
            } else {
              // Create a new tee
              const { data: teeData, error } = await supabase
                .from('tees')
                .insert([{
                  course_id: newCourseId,
                  name: tee.tee_name,
                  color: tee.tee_name.toLowerCase(), // Required field
                  rating: tee.course_rating,
                  slope: tee.slope_rating
                }])
                .select();
                
              if (error) {
                console.error('Error saving female tee data:', error);
                throw error;
              } else if (!teeData || teeData.length === 0) {
                throw new Error('Failed to create new tee');
              }
              
              teeId = teeData[0].id;
              console.log('New female tee saved with ID:', teeId);
            }
            
            // If this tee has hole data, save it to course_data table
            if (tee.holes && tee.holes.length > 0) {
              for (let i = 0; i < tee.holes.length; i++) {
                const hole = tee.holes[i];
                if (hole) {
                  try {
                    // First check if this hole data already exists
                    const { data: existingHoleData, error: holeQueryError } = await supabase
                      .from('course_data')
                      .select('*')
                      .eq('course_id', newCourseId)
                      .eq('tee_id', teeId)
                      .eq('hole_number', i + 1);
                      
                    if (holeQueryError) {
                      console.error(`Error checking for existing hole ${i + 1} data:`, holeQueryError);
                      throw holeQueryError;
                    }
                    
                    if (existingHoleData && existingHoleData.length > 0) {
                      // Update the existing hole data
                      const { error: updateHoleError } = await supabase
                        .from('course_data')
                        .update({
                          course: course.course_name || course.club_name,
                          par: hole.par,
                          yardage: hole.yardage,
                          stroke_index: hole.handicap
                        })
                        .eq('id', existingHoleData[0].id);
                        
                      if (updateHoleError) {
                        console.error(`Error updating hole ${i + 1} data:`, updateHoleError);
                      } else {
                        console.log(`Updated existing hole ${i + 1} data for ${tee.tee_name} tee`);
                      }
                    } else {
                      // Insert new hole data
                      const { error: insertHoleError } = await supabase
                        .from('course_data')
                        .insert([{
                          course_id: newCourseId,
                          tee_id: teeId,
                          course: course.course_name || course.club_name, // Required field
                          hole_number: i + 1,
                          par: hole.par,
                          yardage: hole.yardage, // Note: renamed from yards to yardage
                          stroke_index: hole.handicap // Note: renamed from handicap to stroke_index
                        }]);
                        
                      if (insertHoleError) {
                        console.error(`Error inserting hole ${i + 1} data:`, insertHoleError);
                      } else {
                        console.log(`Inserted new hole ${i + 1} data for ${tee.tee_name} tee`);
                      }
                    }
                  } catch (holeErr) {
                    console.error(`Error processing hole ${i + 1} for female tee:`, holeErr);
                  }
                }
              }
            }
          } catch (err) {
            console.error('Exception saving female tee data:', err);
          }
        }
      }
      
      console.log('Course data processing completed');
      
      // Holes are now processed within the tee processing code to ensure proper tee-to-hole relationship
      
      setSuccess(true);
      setTimeout(() => {
        navigate('/admin');
      }, 1500);
    } catch (error) {
      console.error('Error saving course:', error);
      setError(`Failed to save course data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };
  
  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCourse(prev => ({
      ...prev,
      [name]: name === 'par' || name === 'holes' || name === 'rating' || name === 'slope' || name === 'yards'
        ? parseInt(value) || 0
        : value
    }));
  };

  const validateForm = () => {
    if (!course.name.trim()) {
      setError('Course name is required.');
      return false;
    }
    
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setSaving(true);
    setError(null);
    
    try {
      if (isNewCourse) {
        // Create new manual course
        const { data, error } = await supabase
          .from('courses')
          .insert([{
            name: course.name,
            city: course.city,
            state: course.state,
            country: course.country,
            par: course.par,
            holes: course.holes,
            rating: course.rating,
            slope: course.slope,
            yards: course.yards
          }])
          .select();
        
        if (error) throw error;
        
        setSuccess(true);
        setTimeout(() => {
          navigate('/admin');
        }, 1500);
      }
      else {
        // Update existing course
        const { error } = await supabase
          .from('courses')
          .update({
            name: course.name,
            city: course.city,
            state: course.state,
            country: course.country,
            par: course.par,
            holes: course.holes,
            rating: course.rating,
            slope: course.slope,
            yards: course.yards
          })
          .eq('id', id);
        
        if (error) throw error;
        
        setSuccess(true);
        setTimeout(() => {
          navigate('/admin');
        }, 1500);
      }
    } catch (error) {
      console.error('Error saving course:', error);
      setError('Failed to save course data.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to="/admin"
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h5" component="h1">
          {isNewCourse ? 'Add New Course' : `Edit Course: ${course.name}`}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }}>
          Course {isNewCourse ? 'created' : 'updated'} successfully!
        </Alert>
      )}
      
      {isNewCourse && (
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="course creation tabs">
            <Tab label="Search Golf Course API" />
            <Tab label="Manual Entry" />
          </Tabs>
        </Box>
      )}

      {isNewCourse && (
        <TabPanel value={tabValue} index={0}>
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              <GolfCourseIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
              Search for a Golf Course
            </Typography>
            <Typography variant="body2" paragraph>
              Search the Golf Course API database to find and add courses to your application.
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', mb: 3 }}>
              <Box sx={{ display: 'flex' }}>
                <TextField
                  fullWidth
                  label="Search by course name"
                  variant="outlined"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={handleSearch}
                          edge="end"
                        >
                          <SearchIcon />
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  disabled={searchLoading}
                />
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSearch}
                  disabled={searchLoading || !searchQuery.trim()}
                  sx={{ ml: 1 }}
                >
                  {searchLoading ? <CircularProgress size={24} /> : 'Search'}
                </Button>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, textAlign: 'right' }}>
                Powered by GolfCourseAPI
              </Typography>
            </Box>
            
            {searchLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            ) : searchResults.length > 0 ? (
              <Grid container spacing={2}>
                {searchResults.map((course) => (
                  <Grid key={course.id} sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="h6" component="div">
                          {course.course_name || course.club_name}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                          <PlaceIcon fontSize="small" sx={{ mr: 0.5 }} />
                          {course.location ? 
                            `${course.location.city || ''}${course.location.state ? `, ${course.location.state}` : ''}${course.location.country ? `, ${course.location.country}` : ''}` : 
                            'Location not available'}
                        </Typography>
                        {course.tees && (course.tees.male?.length || course.tees.female?.length) ? (
                          <Typography variant="body2" sx={{ mt: 1 }}>
                            <strong>Available Tees:</strong> 
                            {[...(course.tees.male || []), ...(course.tees.female || [])]
                              .map(tee => tee.tee_name)
                              .filter((name, i, arr) => arr.indexOf(name) === i)
                              .join(', ')}
                          </Typography>
                        ) : null}
                      </CardContent>
                      <CardActions>
                        <Button 
                          size="small" 
                          color="primary"
                          onClick={() => handleSelectApiCourse(course)}
                          startIcon={<AddIcon />}
                          disabled={saving}
                        >
                          {saving ? 'Saving...' : 'Add Course'}
                        </Button>
                      </CardActions>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            ) : null}
          </Paper>
        </TabPanel>
      )}
      
      <TabPanel value={tabValue} index={isNewCourse ? 1 : 0}>
        <Paper elevation={2} sx={{ p: 3 }}>
          <form onSubmit={handleSubmit}>
            <Grid container spacing={3}>
            <Grid sx={{ gridColumn: 'span 12' }}>
              <Typography variant="h6" gutterBottom>
                Course Information
              </Typography>
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="Course Name"
                name="name"
                value={course.name}
                onChange={handleChange}
                required
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="City"
                name="city"
                value={course.city}
                onChange={handleChange}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="State/Province"
                name="state"
                value={course.state}
                onChange={handleChange}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="Country"
                name="country"
                value={course.country}
                onChange={handleChange}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: 'span 12' }}>
              <Divider sx={{ my: 2 }} />
              <Typography variant="h6" gutterBottom>
                Course Details
              </Typography>
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
              <TextField
                fullWidth
                label="Par"
                name="par"
                type="number"
                value={course.par}
                onChange={handleChange}
                inputProps={{ min: 0 }}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
              <TextField
                fullWidth
                label="Number of Holes"
                name="holes"
                type="number"
                value={course.holes}
                onChange={handleChange}
                inputProps={{ min: 0 }}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
              <TextField
                fullWidth
                label="Total Yards"
                name="yards"
                type="number"
                value={course.yards}
                onChange={handleChange}
                inputProps={{ min: 0 }}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="Course Rating"
                name="rating"
                type="number"
                value={course.rating}
                onChange={handleChange}
                inputProps={{ min: 0, step: 0.1 }}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: { xs: 'span 12', sm: 'span 6' } }}>
              <TextField
                fullWidth
                label="Slope Rating"
                name="slope"
                type="number"
                value={course.slope}
                onChange={handleChange}
                inputProps={{ min: 0 }}
              />
            </Grid>
            
            <Grid sx={{ gridColumn: 'span 12', mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                startIcon={<SaveIcon />}
                disabled={saving}
                sx={{ mr: 1 }}
              >
                {saving ? 'Saving...' : 'Save Course'}
              </Button>
              <Button
                variant="outlined"
                component={Link}
                to="/admin"
              >
                Cancel
              </Button>
            </Grid>
          </Grid>
          </form>
        </Paper>
      </TabPanel>
    </Box>
  );
};

export default CourseForm;
