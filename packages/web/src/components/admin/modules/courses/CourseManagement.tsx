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
  Refresh as RefreshIcon,
  Add as AddIcon,
} from '@mui/icons-material';
import { Course } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';
import GolfCourseSearch from './GolfCourseSearch';

const CourseManagement: React.FC = () => {
  const { courses, adminService, showNotification, showConfirmDialog, fetchData } = useAdmin();
  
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
    course.city?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.state?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.country?.toLowerCase().includes(searchTerm.toLowerCase())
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

  // Open manual course creation dialog
  const handleOpenManualDialog = () => {
    setCurrentCourse({ name: '', city: '', state: '', country: '' });
    setEditMode(false);
    setOpenDialog(true);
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

  // Handle when a course import is completed from the API
  const handleImportComplete = async (result: { success: boolean; message: string; courseId?: string }) => {
    if (result.success) {
      showNotification('Course added successfully', 'success');
      setOpenSearchDialog(false);
      // Refresh the courses list
      await fetchData();
    } else {
      showNotification(`Failed to add course: ${result.message}`, 'error');
    }
  };

  // Save the course (create or update)
  const handleSaveCourse = async () => {
    if (!adminService) {
      showNotification('Admin service not available', 'error');
      return;
    }

    if (!currentCourse.name?.trim()) {
      showNotification('Course name is required', 'error');
      return;
    }

    try {
      if (editMode && currentCourse.id) {
        // Update existing course
        const result = await adminService.updateCourse(currentCourse as Course);
        if (result.success) {
          showNotification('Course updated successfully', 'success');
          await fetchData(); // Refresh the list
        } else {
          showNotification(`Failed to update course: ${result.error?.message}`, 'error');
        }
      } else {
        // Create new course manually (simplified version)
        const result = await adminService.createCourse(currentCourse as Course);
        if (result.success) {
          showNotification('Course created successfully', 'success');
          await fetchData(); // Refresh the list
        } else {
          showNotification(`Failed to create course: ${result.error?.message}`, 'error');
        }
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
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={fetchData}
          >
            Refresh
          </Button>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={handleOpenManualDialog}
          >
            Add Manual
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<ApiIcon />}
            onClick={() => handleOpenDialog()}
          >
            Add from API
          </Button>
        </Box>
      </Box>

      {/* Search bar */}
      <TextField
        fullWidth
        placeholder="Search courses..."
        variant="outlined"
        margin="normal"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
        sx={{ mb: 2 }}
      />

      {/* Courses Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Location</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredCourses.length > 0 ? (
              filteredCourses.map((course) => (
                <TableRow key={course.id}>
                  <TableCell>{course.name}</TableCell>
                  <TableCell>
                    {[course.city, course.state, course.country]
                      .filter(Boolean)
                      .join(', ') || 'Not specified'}
                  </TableCell>
                  <TableCell>
                    {course.created_at 
                      ? new Date(course.created_at).toLocaleDateString()
                      : 'Unknown'}
                  </TableCell>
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
                <TableCell colSpan={4} align="center">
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
                required
                value={currentCourse.name || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, name: e.target.value })}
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
                label="Country"
                fullWidth
                value={currentCourse.country || ''}
                onChange={(e) => setCurrentCourse({ ...currentCourse, country: e.target.value })}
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
        onImportComplete={handleImportComplete}
      />
    </Box>
  );
};

export default CourseManagement;
