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
  Checkbox,

  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
} from '@mui/material';
import { ArrowBack } from '@mui/icons-material';
import { searchGolfCourses, ApiCourseResponse, ApiTeeBox, CourseImportService, ImportTeeData, ImportCourseData } from '@saps-golf/shared';
import { useSupabase } from '../../../../contexts/SupabaseContext';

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

// Interface for selected tee data
interface SelectedTee {
  tee_name: string;
  color?: string;
  course_rating: number;
  slope_rating: number;
  yardage?: number;
  par?: number;
}

interface GolfCourseSearchProps {
  open: boolean;
  onClose: () => void;
  onImportComplete?: (result: { success: boolean; message: string; courseId?: string }) => void;
}

const GolfCourseSearch: React.FC<GolfCourseSearchProps> = ({ open, onClose, onImportComplete }) => {
  const supabase = useSupabase();
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<ApiCourseResponse[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<ApiCourseResponse | null>(null);
  const [selectedTees, setSelectedTees] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'search' | 'tees'>('search');
  const [importing, setImporting] = useState(false);

  // Handle search
  const handleSearch = async () => {
    if (!searchTerm.trim()) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const result = await searchGolfCourses(searchTerm);
      setSearchResults(result.courses || []);
      
      if (!result.courses || result.courses.length === 0) {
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

  // Handle course selection to show tees
  const handleSelectCourse = (course: ApiCourseResponse) => {
    setSelectedCourse(course);
    setSelectedTees(new Set());
    setView('tees');
  };

  // Handle tee selection toggle
  const handleTeeToggle = (teeKey: string) => {
    const newSelected = new Set(selectedTees);
    if (newSelected.has(teeKey)) {
      newSelected.delete(teeKey);
    } else {
      newSelected.add(teeKey);
    }
    setSelectedTees(newSelected);
  };

  // Handle final course and tees import
  const handleImportCourse = async () => {
    if (!selectedCourse || selectedTees.size === 0) return;
    
    setImporting(true);
    setError(null);
    
    try {
      const selectedTeeData: ImportTeeData[] = [];
      
      // Collect selected tees from male and female arrays
      if (selectedCourse.tees?.male) {
        selectedCourse.tees.male.forEach((tee, index) => {
          const teeKey = `male-${index}`;
          if (selectedTees.has(teeKey)) {
            selectedTeeData.push({
              tee_name: tee.tee_name,
              color: tee.color,
              course_rating: tee.course_rating,
              slope_rating: tee.slope_rating,
              yardage: tee.yardage,
              par: tee.par,
              holes: tee.holes || []
            });
          }
        });
      }
      
      if (selectedCourse.tees?.female) {
        selectedCourse.tees.female.forEach((tee, index) => {
          const teeKey = `female-${index}`;
          if (selectedTees.has(teeKey)) {
            selectedTeeData.push({
              tee_name: tee.tee_name,
              color: tee.color,
              course_rating: tee.course_rating,
              slope_rating: tee.slope_rating,
              yardage: tee.yardage,
              par: tee.par,
              holes: tee.holes || []
            });
          }
        });
      }
      
      // Convert to ImportCourseData format
      const courseData: ImportCourseData = {
        id: selectedCourse.id,
        club_name: selectedCourse.club_name,
        course_name: selectedCourse.course_name,
        location: {
          address: selectedCourse.location?.address || selectedCourse.address || '',
          city: selectedCourse.location?.city || selectedCourse.city || '',
          state: selectedCourse.location?.state || selectedCourse.state || '',
          country: selectedCourse.location?.country || selectedCourse.country || '',
          latitude: selectedCourse.location?.latitude || selectedCourse.latitude || 0,
          longitude: selectedCourse.location?.longitude || selectedCourse.longitude || 0
        },
        tees: selectedCourse.tees
      };
      
      // Use the CourseImportService to import the course and tees
      const importService = new CourseImportService(supabase);
      const result = await importService.importCourseWithTees(courseData, selectedTeeData);
      
      if (result.success) {
        const courseId = result.course?.course?.id;
        const message = `Successfully imported "${courseData.course_name || courseData.club_name}" with ${selectedTeeData.length} tee${selectedTeeData.length !== 1 ? 's' : ''}`;
        
        onImportComplete?.({
          success: true,
          message,
          courseId
        });
        
        handleClose();
      } else {
        setError(result.error || 'Failed to import course');
      }
      
    } catch (error: any) {
      console.error('Error importing course:', error);
      setError(error.message || 'Failed to import course');
    } finally {
      setImporting(false);
    }
  };

  // Go back to search results
  const handleBackToSearch = () => {
    setView('search');
    setSelectedCourse(null);
    setSelectedTees(new Set());
  };

  // Clear search results when closing
  const handleClose = () => {
    setSearchResults([]);
    setSearchTerm('');
    setError(null);
    setView('search');
    setSelectedCourse(null);
    setSelectedTees(new Set());
    onClose();
  };

  // Get all available tees for the selected course
  const getAllTees = (): { tee: ApiTeeBox; key: string; gender: string }[] => {
    if (!selectedCourse?.tees) return [];
    
    const allTees: { tee: ApiTeeBox; key: string; gender: string }[] = [];
    
    if (selectedCourse.tees.male) {
      selectedCourse.tees.male.forEach((tee, index) => {
        allTees.push({ tee, key: `male-${index}`, gender: 'Male' });
      });
    }
    
    if (selectedCourse.tees.female) {
      selectedCourse.tees.female.forEach((tee, index) => {
        allTees.push({ tee, key: `female-${index}`, gender: 'Female' });
      });
    }
    
    return allTees;
  };

  return (
    <Dialog 
      open={open} 
      onClose={handleClose} 
      maxWidth="md" 
      fullWidth
      aria-labelledby="golf-course-search-dialog"
    >
      <DialogTitle id="golf-course-search-dialog">
        {view === 'search' ? 'Search Golf Courses' : 
         `Select Tees for ${selectedCourse?.course_name || selectedCourse?.club_name}`}
        {view === 'tees' && (
          <IconButton 
            onClick={handleBackToSearch} 
            sx={{ ml: 1 }}
            size="small"
          >
            <ArrowBack />
          </IconButton>
        )}
      </DialogTitle>
      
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
              onKeyDown={(e) => {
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

          {/* Search Results */}
          {view === 'search' && searchResults.length > 0 && (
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
                            {(course.location?.city || course.city) && `${course.location?.city || course.city}`}
                            {(course.location?.state || course.state) && `, ${course.location?.state || course.state}`}
                            {(course.location?.country || course.country) && `, ${course.location?.country || course.country}`}
                            {course.tees && (
                              <><br />Tees available: {(course.tees.male?.length || 0) + (course.tees.female?.length || 0)}</>
                            )}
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

          {/* Tee Selection View */}
          {view === 'tees' && selectedCourse && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Available Tees ({getAllTees().length})
              </Typography>
              
              {getAllTees().length === 0 ? (
                <Alert severity="warning">
                  No tee information available for this course.
                </Alert>
              ) : (
                <>
                  <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                    Select the tees you want to import to your database:
                  </Typography>
                  
                  <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                    <Table stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox">Select</TableCell>
                          <TableCell>Tee Name</TableCell>
                          <TableCell>Color</TableCell>
                          <TableCell>Gender</TableCell>
                          <TableCell align="right">Rating</TableCell>
                          <TableCell align="right">Slope</TableCell>
                          <TableCell align="right">Yardage</TableCell>
                          <TableCell align="right">Par</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {getAllTees().map(({ tee, key, gender }) => (
                          <TableRow key={key} hover>
                            <TableCell padding="checkbox">
                              <Checkbox
                                checked={selectedTees.has(key)}
                                onChange={() => handleTeeToggle(key)}
                                color="primary"
                              />
                            </TableCell>
                            <TableCell>
                              <strong>{tee.tee_name}</strong>
                            </TableCell>
                            <TableCell>
                              <Box 
                                sx={{ 
                                  display: 'inline-block',
                                  width: 20,
                                  height: 20,
                                  borderRadius: '50%',
                                  backgroundColor: tee.color?.toLowerCase() || '#gray',
                                  border: '1px solid #ccc',
                                  mr: 1
                                }}
                              />
                              {tee.color || 'Unknown'}
                            </TableCell>
                            <TableCell>{gender}</TableCell>
                            <TableCell align="right">{tee.course_rating}</TableCell>
                            <TableCell align="right">{tee.slope_rating}</TableCell>
                            <TableCell align="right">{tee.yardage || 'N/A'}</TableCell>
                            <TableCell align="right">{tee.par || 'N/A'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  
                  {selectedTees.size > 0 && (
                    <Box sx={{ mt: 2, p: 2, bgcolor: 'primary.light', borderRadius: 1 }}>
                      <Typography variant="body2" color="primary.contrastText">
                        {selectedTees.size} tee{selectedTees.size !== 1 ? 's' : ''} selected
                      </Typography>
                    </Box>
                  )}
                </>
              )}
            </Box>
          )}
          
          {/* Empty states */}
          {view === 'search' && !loading && searchResults.length === 0 && searchTerm && !error && (
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Typography variant="body1" color="textSecondary">
                No courses found. Try a different search term.
              </Typography>
            </Box>
          )}
          
          {view === 'search' && !searchTerm && !loading && (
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
        {view === 'tees' && (
          <Button 
            variant="contained" 
            onClick={handleImportCourse}
            disabled={selectedTees.size === 0 || importing}
            startIcon={importing ? <CircularProgress size={20} /> : undefined}
          >
            {importing ? 'Importing...' : `Import Course with ${selectedTees.size} Tee${selectedTees.size !== 1 ? 's' : ''}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default GolfCourseSearch;
