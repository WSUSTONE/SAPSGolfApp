import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  InputAdornment,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  Language as ApiIcon,
} from '@mui/icons-material';
import { Course } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';
import GolfCourseSearch from './GolfCourseSearch';

const CourseManagement: React.FC = () => {
  const { courses, adminService, showNotification, showConfirmDialog } = useAdmin();
  
  // State for manual edit dialog
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentCourse, setCurrentCourse] = useState<Partial<Course>>({});
  
  // State for API search dialog
  const [openSearchDialog, setOpenSearchDialog] = useState(false);
  
  // State for filtering courses
  const [searchTerm, setSearchTerm] = useState('');

  // Filter courses based on search term
  const filteredCourses = courses.filter(course => 
    course.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.address?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.city?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Open dialog for adding or editing a course
  const handleOpenDialog = (course?: Course) => {
    if (course) {
      setCurrentCourse({ ...course });
      setEditMode(true);
      setOpenDialog(true);
    } else {
      // For new course, open the API search dialog instead of manual form
      setOpenSearchDialog(true);
    }
  };

  // Close the manual edit dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setCurrentCourse({});
  };

  // Close the API search dialog
  const handleCloseSearchDialog = () => {
    setOpenSearchDialog(false);
  };

  // Handle when a course is selected from the API
  const handleCourseSelected = async (golfCourse: any) => {
    try {
      // Map the GolfCourse to our Course format
      const mappedCourse: Partial<Course> = {
        name: golfCourse.course_name || golfCourse.club_name,
        address: golfCourse.location?.address || '',
        city: golfCourse.location?.city || '',
        state: golfCourse.location?.state || '',
        country: golfCourse.location?.country || 'USA',
        slope_rating: golfCourse.tees?.male?.[0]?.slope_rating || 0,
        course_rating: golfCourse.tees?.male?.[0]?.course_rating || 0,
        // Store API course data in the metadata field for future reference
        metadata: JSON.stringify(golfCourse)
      };

      if (!adminService) {
        showNotification('Admin service not available', 'error');
        return;
      }

      // Save the course
      const result = await adminService.createCourse(mappedCourse as Course);
      if (result.success) {
        showNotification('Course added successfully', 'success');
        // Close the search dialog
        setOpenSearchDialog(false);
      } else {
        showNotification(`Failed to add course: ${result.error?.message}`, 'error');
      }
    } catch (error) {
      console.error('Error adding course:', error);
      showNotification('Failed to add course', 'error');
    }
  };

  // Save the course (create or update)
  const handleSaveCourse = async () => {
    if (!adminService) {
      showNotification('Admin service not available', 'error');
      return;
    }

    try {
      if (editMode && currentCourse.id) {
        // Update existing course
        const result = await adminService.updateCourse(currentCourse as Course);
        if (result.success) {
          showNotification('Course updated successfully', 'success');
        } else {
          showNotification(`Failed to update course: ${result.error?.message}`, 'error');
        }
      } else {
        // This should not happen anymore since we're using API search for new courses
        showNotification('Please use the API search to add new courses', 'warning');
      }
      handleCloseDialog();
    } catch (error) {
      console.error('Error saving course:', error);
      showNotification('Failed to save course', 'error');
    }
  };

  // Handle delete confirmation
  const handleDeleteCourse = (id: string, name: string) => {
    showConfirmDialog(
      'Delete Course',
      `Are you sure you want to delete "${name}"? This action cannot be undone.`,
      async () => {
        if (!adminService) {
          showNotification('Admin service not available', 'error');
          return;
        }

        try {
          const result = await adminService.deleteCourse(id);
          if (result.success) {
            showNotification('Course deleted successfully', 'success');
          } else {
            showNotification(`Failed to delete course: ${result.error?.message}`, 'error');
          }
        } catch (error) {
          console.error('Error deleting course:', error);
          showNotification('Failed to delete course', 'error');
        }
      }
    );
  };

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5">Course Management</Typography>
        <Button
          variant="contained"
          color="primary"
          startIcon={<ApiIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Course
        </Button>
      </Box>

      {/* Search bar */}
      <TextField
        fullWidth
        placeholder="Search courses..."
        variant="outlined"
        margin="normal"
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        sx={{ mb: 2 }}
      />

      {/* Courses Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Location</TableCell>
              <TableCell>Rating</TableCell>
              <TableCell>Slope</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredCourses.length > 0 ? (
              filteredCourses.map((course) => (
                <TableRow key={course.id}>
                  <TableCell>{course.name}</TableCell>
                  <TableCell>{`${course.city}, ${course.state}`}</TableCell>
                  <TableCell>{course.course_rating}</TableCell>
                  <TableCell>{course.slope_rating}</TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenDialog(course)}
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => handleDeleteCourse(course.id, course.name)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  No courses found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Course Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {editMode ? 'Edit Course' : 'Add Course'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                label="Course Name"
                fullWidth
                value={currentCourse.name || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Address"
                fullWidth
                value={currentCourse.address || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, address: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="City"
                fullWidth
                value={currentCourse.city || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, city: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="State"
                fullWidth
                value={currentCourse.state || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, state: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="ZIP Code"
                fullWidth
                value={currentCourse.zip || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, zip: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Phone"
                fullWidth
                value={currentCourse.phone || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, phone: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Website"
                fullWidth
                value={currentCourse.website || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, website: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Course Rating"
                type="number"
                fullWidth
                InputProps={{ inputProps: { step: 0.1 } }}
                value={currentCourse.course_rating || ''}
                onChange={(e) => setCurrentCourse({ 
                  ...currentCourse, 
                  course_rating: parseFloat(e.target.value) || 0 
                })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Slope Rating"
                type="number"
                fullWidth
                value={currentCourse.slope_rating || ''}
                onChange={(e) => setCurrentCourse({ 
                  ...currentCourse, 
                  slope_rating: parseInt(e.target.value) || 0 
                })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button onClick={handleSaveCourse} variant="contained" color="primary">
            {editMode ? 'Update' : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Golf Course API Search Dialog */}
      <GolfCourseSearch
        open={openSearchDialog}
        onClose={handleCloseSearchDialog}
        onSelect={handleCourseSelected}
      />
    </Box>
  );
};

export default CourseManagement;
