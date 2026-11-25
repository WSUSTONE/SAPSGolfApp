import React, { useState } from 'react';
import { ApiCourseResponse } from '@saps-golf/core/api/golfCourse';
import { searchGolfCourses } from '@saps-golf/core';
import { useSupabase } from '../contexts/SupabaseContext';
import { 
  Box, 
  Button, 
  TextField, 
  Typography, 
  CircularProgress, 
  Alert, 
  Paper, 
  List, 
  ListItem, 
  ListItemText,
  ListItemButton,
  Container,
  Grid
} from '@mui/material';


const CourseSelector: React.FC = () => {
  const supabase = useSupabase();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<ApiCourseResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<ApiCourseResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!search.trim()) {
      setError('Please enter a search term');
      return;
    }
    
    setLoading(true);
    setError(null);
    setMessage(null);
    setResults([]);
    setSelectedCourse(null);
    
    try {
      const response = await searchGolfCourses(supabase, search);
      setResults(response.courses);
      
      if (response.courses.length === 0) {
        setMessage('No courses found. Try a different search term.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to search for courses');
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (course: ApiCourseResponse) => {
    setSelectedCourse(course);
    setMessage('Course selected. Click "Save Course" to add it to your database.');
  };


  const handleSave = async () => {
    if (!selectedCourse) {
      setError('No course selected');
      return;
    }
    
    setSaving(true);
    setMessage(null);
    setError(null);
    
    try {
      // In a real implementation, you would save the course to your database here
      // For now, we'll just show a success message
      setMessage(`Course "${selectedCourse.course_name}" would be saved to the database.`);
      
      // Reset the form after a short delay
      setTimeout(() => {
        setSelectedCourse(null);
        setResults([]);
        setSearch('');
      }, 2000);
      
    } catch (err: any) {
      console.error('Error saving course:', err);
      setError(`Failed to save course: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container maxWidth="md">
      <Paper sx={{ p: 3, mt: 4 }}>
        <Typography variant="h5" component="h2" gutterBottom>
          Find a Golf Course
        </Typography>
        
        {/* Search Box */}
        <Box display="flex" gap={2} alignItems="center" mb={3}>
          <TextField
            fullWidth
            label="Search by course name or location"
            variant="outlined"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            size="small"
          />
          <Button 
            variant="contained" 
            color="primary"
            onClick={handleSearch}
            disabled={!search.trim() || loading}
          >
            {loading ? 'Searching...' : 'Search'}
          </Button>
        </Box>

        {/* Status Messages */}
        {loading && (
          <Box display="flex" justifyContent="center" my={2}>
            <CircularProgress />
          </Box>
        )}
        
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}
        
        {message && (
          <Alert severity="info" sx={{ mb: 3 }}>
            {message}
          </Alert>
        )}

        <Grid container spacing={3}>
          {/* Search Results */}
          <Grid item xs={12} md={6}>
            <Typography variant="h6" gutterBottom>
              Search Results
            </Typography>
            
            {results.length > 0 ? (
              <Paper variant="outlined" sx={{ maxHeight: 400, overflow: 'auto' }}>
                <List>
                  {results.map((course) => (
                    <ListItem 
                      key={course.id}
                      disablePadding
                    >
                      <ListItemButton 
                        onClick={() => handleSelect(course)}
                        selected={selectedCourse?.id === course.id}
                      >
                        <ListItemText 
                          primary={course.course_name} 
                          secondary={course.location ? `${course.location.city || ''}, ${course.location.state || ''} ${course.location.country || ''}` : `${course.city || ''}, ${course.state || ''} ${course.country || ''}`}
                          primaryTypographyProps={{
                            fontWeight: selectedCourse?.id === course.id ? 'bold' : 'normal'
                          }}
                        />
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              </Paper>
            ) : (
              <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
                {search ? 'No courses found. Try a different search term.' : 'Enter a search term to find courses.'}
              </Paper>
            )}
          </Grid>

          {/* Selected Course */}
          <Grid item xs={12} md={6}>
            <Typography variant="h6" gutterBottom>
              Selected Course
            </Typography>
            
            {selectedCourse ? (
              <Paper variant="outlined" sx={{ p: 3, height: '100%' }}>
                <Box mb={2}>
                  <Typography variant="h6" component="h3" gutterBottom>
                    {selectedCourse.course_name}
                  </Typography>
                  <Typography color="text.secondary">
                    {selectedCourse.location ? `${selectedCourse.location.city || ''}, ${selectedCourse.location.state || ''} ${selectedCourse.location.country || ''}` : `${selectedCourse.city || ''}, ${selectedCourse.state || ''} ${selectedCourse.country || ''}`}
                  </Typography>
                </Box>
                
                <Box mt={3}>
                  <Button 
                    fullWidth
                    variant="contained" 
                    color="primary" 
                    onClick={handleSave}
                    disabled={saving}
                    size="large"
                  >
                    {saving ? 'Saving...' : 'Save Course'}
                  </Button>
                </Box>
              </Paper>
            ) : (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', color: 'text.secondary', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography>Select a course from the search results</Typography>
              </Paper>
            )}
          </Grid>
        </Grid>
      </Paper>
    </Container>
  );
};

export default CourseSelector;
