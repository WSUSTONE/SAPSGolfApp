import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  List,
  ListItem,
  ListItemText,
  Typography,
  CircularProgress,
  Box,
  Divider,
  Alert,
} from '@mui/material';
import { searchGolfCourses, ApiCourseResponse, transformApiCoursesToAppFormat } from '@saps-golf/shared';

// Define local interface for the Course to be saved to database
interface GolfCourse {
  id: number;
  club_name: string;
  course_name: string;
  location: {
    address: string;
    city: string;
    state: string;
    country: string;
    latitude: number;
    longitude: number;
  };
  tees: any;
}

interface GolfCourseSearchProps {
  open: boolean;
  onClose: () => void;
  onSelect: (course: GolfCourse) => void;
}

const GolfCourseSearch: React.FC<GolfCourseSearchProps> = ({ open, onClose, onSelect }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<GolfCourse[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Handle search
  const handleSearch = async () => {
    if (!searchTerm.trim()) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const result = await searchGolfCourses(searchTerm);
      const formattedCourses = transformApiCoursesToAppFormat(result.courses || []);
      setSearchResults(formattedCourses);
      
      if (formattedCourses.length === 0) {
        setError(`No courses found matching "${searchTerm}". Please try a different search term.`);
      }
    } catch (error: any) {
      console.error('Error searching courses:', error);
      setSearchResults([]);
      setError(error.message || 'Failed to search for golf courses');
    } finally {
      setLoading(false);
    }
  };

  // Handle course selection
  const handleSelectCourse = (course: GolfCourse) => {
    onSelect(course);
    onClose();
  };

  // Clear search results when closing
  const handleClose = () => {
    setSearchResults([]);
    setSearchTerm('');
    setError(null);
    onClose();
  };

  return (
    <Dialog 
      open={open} 
      onClose={handleClose} 
      maxWidth="md" 
      fullWidth
      aria-labelledby="golf-course-search-dialog"
    >
      <DialogTitle id="golf-course-search-dialog">Search Golf Courses</DialogTitle>
      
      <DialogContent>
        <Box sx={{ minWidth: '500px', pt: 1 }}>
          {/* Search input area */}
          <Box sx={{ mb: 2 }}>
            {error && (
              <Alert 
                severity="error" 
                sx={{ mb: 2 }} 
                onClose={() => setError(null)}
              >
                {error}
              </Alert>
            )}
            
            <TextField
              autoFocus
              fullWidth
              label="Search for courses by name or location"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && !loading) {
                  handleSearch();
                }
              }}
              disabled={loading}
              margin="normal"
            />
            
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
              <Button 
                variant="contained" 
                onClick={handleSearch}
                disabled={loading || !searchTerm.trim()}
              >
                {loading ? <CircularProgress size={24} /> : 'Search'}
              </Button>
            </Box>
          </Box>

          {/* Results area */}
          {searchResults.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Search Results ({searchResults.length})
              </Typography>
              
              <List>
                {searchResults.map((course) => (
                  <React.Fragment key={`course-${course.id}`}>
                    <ListItem 
                      button 
                      onClick={() => handleSelectCourse(course)}
                    >
                      <ListItemText
                        primary={
                          <>
                            <strong>{course.course_name || course.club_name}</strong>
                            {course.course_name && course.course_name !== course.club_name && 
                              ` at ${course.club_name}`
                            }
                          </>
                        }
                        secondary={
                          <>
                            {course.location?.city && `${course.location.city}`}
                            {course.location?.state && `, ${course.location.state}`}
                            {course.tees?.male && course.tees.male.length > 0 && 
                              ` | Rating: ${course.tees.male[0].course_rating}, Slope: ${course.tees.male[0].slope_rating}`
                            }
                          </>
                        }
                      />
                    </ListItem>
                    <Divider component="li" />
                  </React.Fragment>
                ))}
              </List>
            </Box>
          )}
          
          {/* Empty state */}
          {!loading && searchResults.length === 0 && searchTerm && !error && (
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Typography variant="body1" color="textSecondary">
                No courses found. Try a different search term.
              </Typography>
            </Box>
          )}
          
          {!searchTerm && !loading && (
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Typography variant="body1" color="textSecondary">
                Enter search terms to find golf courses
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>
      
      <DialogActions>
        <Button onClick={handleClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
};

export default GolfCourseSearch;
