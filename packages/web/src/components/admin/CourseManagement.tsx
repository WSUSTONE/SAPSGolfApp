import React from 'react';
import {
  Typography,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  IconButton
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

interface CourseManagementProps {
  courses: any[];
  onDeleteConfirm: (type: string, id: string, name: string) => void;
}

const CourseManagement: React.FC<CourseManagementProps> = ({
  courses,
  onDeleteConfirm
}) => {
  const navigate = useNavigate();

  const filterCourses = (searchQuery: string) => {
    if (!searchQuery) return courses;
    return courses.filter(course => 
      course.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (course.city && course.city.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (course.state && course.state.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  };

  return (
    <>
      <List>
        {courses.map((course) => (
          <React.Fragment key={course.id}>
            <ListItem>
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="body1">{course.name}</Typography>
                <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                  {course.city && course.state ? `${course.city}, ${course.state}` : ''}
                  {course.country ? ` | ${course.country}` : ''}
                </Typography>
              </Box>
              <ListItemSecondaryAction>
                <Button 
                  variant="outlined" 
                  size="small" 
                  onClick={() => navigate(`/admin/course/${course.id}`)}
                  sx={{ mr: 1 }}
                >
                  View Details
                </Button>
                <IconButton edge="end" onClick={() => onDeleteConfirm('course', course.id, course.name)}>
                  <DeleteIcon />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
            <Divider />
          </React.Fragment>
        ))}
      </List>
      <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => navigate('/admin/course/new')}
        >
          Add New Course
        </Button>
      </Box>
    </>
  );
};

export default CourseManagement;
