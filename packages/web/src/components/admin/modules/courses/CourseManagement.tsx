import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Grid,
  IconButton,
  type Theme,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  alpha,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Language as ApiIcon,
  Link as LinkIcon,
  Flag as GreensIcon,
  Refresh as RefreshIcon,
  Add as AddIcon,
  GolfCourse as ScorecardIcon,
} from '@mui/icons-material';
import { Course } from '@saps-golf/core';
import { useAdmin } from '../../../../contexts/AdminContext';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import {
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import { getAdminButtonStyles } from '../../common/adminThemeColors';
import GolfCourseSearch from './GolfCourseSearch';
import OpenGolfLinkDialog from './OpenGolfLinkDialog';
import OsmGreensImportDialog from './OsmGreensImportDialog';

const CourseManagement: React.FC = () => {
  const { courses, adminService, showNotification, showConfirmDialog, fetchData } = useAdmin();
  const navigate = useNavigate();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  // State for manual edit dialog
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentCourse, setCurrentCourse] = useState<Partial<Course>>({});
  
  // State for API search dialog
  const [openSearchDialog, setOpenSearchDialog] = useState(false);

  // State for OpenGolf link dialog
  const [linkCourse, setLinkCourse] = useState<Course | null>(null);
  const [greensCourse, setGreensCourse] = useState<Course | null>(null);

  const handleLinked = async (message: string) => {
    showNotification(message, 'success');
    setLinkCourse(null);
    await fetchData();
  };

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
  const handleDeleteCourse = async (id: string, name: string) => {
    const confirmed = await showConfirmDialog(
      'Delete Course',
      `Are you sure you want to delete "${name}"? This action cannot be undone.`
    );

    if (!confirmed) return;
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
  };

  return (
    <>
      <AdminHero
        theme="green"
        title="Course Management"
        subtitle="Manage golf courses, add new venues, and import course data from external APIs"
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RefreshIcon />}
              onClick={fetchData}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Refresh
            </Button>
            <Button
              variant="contained"
              color="inherit"
              startIcon={<AddIcon />}
              onClick={() => setOpenDialog(true)}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              Add Course
            </Button>
            <Button
              variant="contained"
              color="inherit"
              startIcon={<ApiIcon />}
              onClick={() => handleOpenDialog()}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              Add from API
            </Button>
          </>
        }
      />

      {/* Courses Table */}
      <SearchableTable
        data={courses}
        keyField="id"
        searchFields={['name', 'city', 'state', 'country']}
        searchPlaceholder="Search by course name or location..."
        columns={[
          {
            id: 'name',
            label: 'Name',
            minWidth: 200,
          },
          {
            id: 'location',
            label: 'Location',
            minWidth: 180,
            format: (_value: any, row: any) => {
              const location = [row.city, row.state, row.country].filter(Boolean).join(', ');
              return location || 'Not specified';
            },
          },
          {
            id: 'created_at',
            label: 'Created',
            minWidth: 120,
            format: (value: any) => {
              return value ? new Date(value).toLocaleDateString() : 'Unknown';
            },
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 100,
            align: 'right',
            format: (_value: any, row: any) => (
              <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                <IconButton
                  size="small"
                  title="View scorecard / tees"
                  onClick={() => navigate(`/admin/course/${row.id}`)}
                  sx={{
                    color: '#64748b',
                    '&:hover': { color: '#0369a1', backgroundColor: alpha('#0369a1', 0.06) },
                  }}
                >
                  <ScorecardIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  title="Map greens from OpenStreetMap"
                  onClick={() => setGreensCourse(row)}
                  sx={{
                    color: '#64748b',
                    '&:hover': { color: '#0369a1', backgroundColor: alpha('#0369a1', 0.06) },
                  }}
                >
                  <GreensIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  title={row.opengolf_course_id ? 'OpenGolf linked' : 'Link to OpenGolf'}
                  onClick={() => setLinkCourse(row)}
                  sx={{
                    color: row.opengolf_course_id ? '#0369a1' : '#64748b',
                    '&:hover': { color: '#0369a1', backgroundColor: alpha('#0369a1', 0.06) },
                  }}
                >
                  <LinkIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  onClick={() => handleOpenDialog(row)}
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { 
                      color: buttonStyles.contained.color.replace(' !important', ''), 
                      backgroundColor: alpha(buttonStyles.contained.color.replace(' !important', ''), 0.04) 
                    } 
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  onClick={() => handleDeleteCourse(row.id, row.name)}
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { 
                      color: '#dc2626', 
                      backgroundColor: alpha('#dc2626', 0.04) 
                    } 
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ),
          },
        ]}
        emptyMessage="No courses found"
        sx={(theme: Theme) => adminTableSurfaceSx(theme)}
      />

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
      <OsmGreensImportDialog
        open={greensCourse !== null}
        course={greensCourse}
        onClose={() => setGreensCourse(null)}
        onDone={async (message) => {
          showNotification(message, 'success');
          await fetchData();
        }}
      />
      <OpenGolfLinkDialog
        open={linkCourse !== null}
        course={linkCourse}
        onClose={() => setLinkCourse(null)}
        onLinked={handleLinked}
      />
    </>
  );
};

export default CourseManagement;
