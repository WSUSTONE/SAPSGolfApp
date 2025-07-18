import React, { useState } from 'react';
import { GolfCourse } from '../../../shared/src/types/golfCourse';
import { Box, Button, TextField, Typography, CircularProgress, Alert, Paper, List, ListItem, ListItemText } from '@mui/material';
import { supabase } from '../../utils/supabaseClient';
import { searchCourses, fetchCourseDetails, saveGolfCourse } from '../../api/golfCourseApi';


const CourseSelector: React.FC = () => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<GolfCourse[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<GolfCourse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);
    setResults([]);
    setSelectedCourse(null);
    try {
      const found = await searchCourses(search);
      setResults(found);
    } catch (err: any) {
      setError(err.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const [fullCourse, setFullCourse] = useState<any | null>(null);
  const [teeBoxes, setTeeBoxes] = useState<any[]>([]);

  const handleSelect = async (course: GolfCourse) => {
    setSelectedCourse(course);
    setMessage(null);
    setError(null);
    setFullCourse(null);
    setTeeBoxes([]);
    try {
      // Fetch full course details using new API module
      const data = await fetchCourseDetails(course.id);
      setFullCourse(data);
      // Flatten all tee boxes (male/female)
      const tees: any[] = [];
      if (data.tees) {
        if (Array.isArray(data.tees)) {
          tees.push(...data.tees);
        } else {
          if (data.tees.male) tees.push(...data.tees.male);
          if (data.tees.female) tees.push(...data.tees.female);
        }
      }
      setTeeBoxes(tees);
    } catch (err: any) {
      setError(err.message || 'Failed to load course details');
    }
  };


  // Function to check available tables in Supabase
  const checkAvailableTables = async () => {
    try {
      // This query lists all tables in the public schema
      const { data, error } = await supabase
        .rpc('get_tables');
      
      if (error) {
        console.error('Error getting tables:', error);
        return `Error getting tables: ${error.message}`;
      }
      
      console.log('Available tables:', data);
      return `Available tables: ${JSON.stringify(data)}`;
    } catch (err: any) {
      console.error('Exception checking tables:', err);
      return `Exception checking tables: ${err.message}`;
    }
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
      // Simplified approach: Just save the course directly to the database using a direct Supabase call
      // This bypasses the API layer that might be causing issues
      
      console.log('Saving course:', selectedCourse);
      
      // First, check if we can connect to Supabase
      const { data: connectionTest, error: connectionError } = await supabase.from('courses').select('id').limit(1);
      
      if (connectionError) {
        console.error('Connection error:', connectionError);
        throw new Error(`Supabase connection error: ${connectionError.message}`);
      }
      
      console.log('Connection successful, test data:', connectionTest);
      
      // Now we know the exact schema, let's insert the course data correctly
      // First, insert the course
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .insert({
          name: `${selectedCourse.club_name} - ${selectedCourse.course_name}`,
          city: selectedCourse.location.city,
          state: selectedCourse.location.state,
          country: selectedCourse.location.country
        })
        .select();
      
      if (courseError) {
        console.error('Error inserting course:', courseError);
        throw courseError;
      }
      
      if (!courseData || courseData.length === 0) {
        throw new Error('Failed to insert course data');
      }
      
      console.log('Course saved successfully:', courseData);
      const courseId = courseData[0].id;
      
      // If we have tee data, save that too
      console.log('Checking for tee data in fullCourse:', fullCourse);
      
      // Handle the nested course structure
      const actualCourse = fullCourse.course || fullCourse;
      console.log('Actual course structure:', actualCourse);
      
      if (actualCourse && actualCourse.tees) {
        console.log('Tees structure:', actualCourse.tees);
        
        // Process tees data for saving
        let allTees: any[] = [];
        
        if (Array.isArray(actualCourse.tees)) {
          console.log('Tees is an array with length:', actualCourse.tees.length);
          allTees = actualCourse.tees;
        } else {
          console.log('Tees is an object with properties:', Object.keys(actualCourse.tees));
          if (actualCourse.tees.male) {
            console.log('Male tees found:', actualCourse.tees.male.length);
            allTees = allTees.concat(actualCourse.tees.male);
          }
          if (actualCourse.tees.female) {
            console.log('Female tees found:', actualCourse.tees.female.length);
            allTees = allTees.concat(actualCourse.tees.female);
          }
        }
        
        if (allTees.length > 0) {
          console.log('Saving tees:', allTees);
          
          // Save each tee and its hole data
          for (const tee of allTees) {
            try {
              // First check if this tee already exists
              const { data: existingTees, error: teeQueryError } = await supabase
                .from('tees')
                .select('*')
                .eq('name', tee.tee_name)
                .eq('color', tee.tee_name.toLowerCase());
              
              if (teeQueryError) {
                console.error('Error checking existing tees:', teeQueryError);
                continue; // Try the next tee
              }
              
              let teeId;
              
              if (existingTees && existingTees.length > 0) {
                // Use the existing tee
                console.log('Using existing tee:', existingTees[0]);
                teeId = existingTees[0].id;
              } else {
                // Insert new tee data
                const { data: teeData, error: teeError } = await supabase
                  .from('tees')
                  .insert({
                    name: tee.tee_name,
                    color: tee.tee_name.toLowerCase(), // Using tee_name as color
                    slope: tee.slope_rating,
                    rating: tee.course_rating,
                    course_id: courseId
                  })
                  .select();
                
                if (teeError) {
                  console.error('Error inserting tee:', teeError);
                  continue; // Try the next tee
                }
                
                if (!teeData || teeData.length === 0) {
                  console.error('Failed to insert tee data');
                  continue;
                }
                
                teeId = teeData[0].id;
              }
              
              console.log('Tee ID:', teeId);
              
              // Save hole data if available
              console.log('Checking for holes in tee:', tee);
              console.log('Hole data structure:', JSON.stringify(tee.holes?.[0] || {}, null, 2));
              
              if (Array.isArray(tee.holes)) {
                console.log(`Found ${tee.holes.length} holes for tee ${tee.tee_name}`);
                
                // Log the first hole to see its structure
                if (tee.holes.length > 0) {
                  console.log('Sample hole data:', tee.holes[0]);
                }
                
                // Create a map to deduplicate hole numbers
                const holeMap = new Map();
                
                // Process each hole and ensure unique hole numbers
                tee.holes.forEach((hole: any, index: number) => {
                  // Ensure stroke_index is between 1 and 18 (expanded range)
                  let strokeIndex = hole.handicap || hole.strokeIndex || index + 1;
                  // If handicap is outside the allowed range, adjust it
                  if (strokeIndex < 1) strokeIndex = 1;
                  if (strokeIndex > 18) strokeIndex = ((strokeIndex - 1) % 18) + 1; // Map to 1-18 range
                  
                  // Ensure hole_number is between 1 and 18 (expanded range)
                  let holeNumber = hole.number || index + 1;
                  // If hole number is outside the allowed range, adjust it
                  if (holeNumber < 1) holeNumber = 1;
                  if (holeNumber > 18) holeNumber = ((holeNumber - 1) % 18) + 1; // Map to 1-18 range
                  
                  const par = hole.par || 4; // Default par is 4 if not specified
                  const yardage = hole.yardage || hole.distance || 0; // Use distance as fallback
                  
                  // Store in map with hole_number as key to ensure uniqueness
                  holeMap.set(holeNumber, {
                    course: actualCourse.course_name,
                    hole_number: holeNumber,
                    par: par,
                    yardage: yardage,
                    stroke_index: strokeIndex,
                    course_id: courseId,
                    tee_id: teeId
                  });
                });
                
                // Convert map values to array for insertion
                const holeInserts = Array.from(holeMap.values());
                
                console.log('Hole data to insert:', holeInserts);
                
                try {
                  // First check if the hole data already exists
                  const { data: existingHoleData, error: existingHoleError } = await supabase
                    .from('course_data')
                    .select('*')
                    .eq('course_id', courseId)
                    .eq('tee_id', teeId);
                  
                  if (existingHoleError) {
                    console.error('Error checking existing hole data:', existingHoleError);
                  }
                  
                  if (existingHoleData && existingHoleData.length > 0) {
                    console.log('Hole data already exists for this course and tee, updating existing data');
                    // With the new constraint, we can update existing hole data for this tee
                    const { data: holeData, error: holeError } = await supabase
                      .from('course_data')
                      .upsert(holeInserts, { onConflict: 'course,hole_number,tee_id' });
                      
                    if (holeError) {
                      console.error('Error updating hole data:', holeError);
                      
                      if (holeError.code === '42501') { // Row-level security policy violation
                        console.log('RLS policy violation when updating hole data - this requires admin permissions');
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! 
Note: Updating hole data requires admin permissions. Please contact an administrator to update hole data.`);
                      } else {
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! Note: Could not update existing hole data.`);
                      }
                    } else {
                      console.log('Hole data updated successfully');
                      setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! Hole data was updated.`);
                    }
                  } else {
                    // No existing data, try to insert
                    // With the new constraint, we can just use upsert for new data too
                    const { data: holeData, error: holeError } = await supabase
                      .from('course_data')
                      .upsert(holeInserts, { onConflict: 'course,hole_number,tee_id' });
                    
                    if (holeError) {
                      console.error('Error inserting hole data:', holeError);
                      
                      if (holeError.code === '42501') { // Row-level security policy violation
                        console.log('RLS policy violation, trying to use service role if available');
                        
                        // This is expected - the RLS policy only allows admin users to insert course_data
                        console.log('Course and tees were saved successfully, but hole data requires admin permissions');
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! 
Note: Hole data requires admin permissions to save. Please contact an administrator to complete this process.`);
                      } else if (holeError.code === '23514') { // Constraint violation
                        console.log('Database constraint violation when saving hole data');
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! 
Note: Some hole data could not be saved due to database constraints. Please check the hole data format.`);
                      } else if (holeError.code === '23505') { // Duplicate key violation
                        console.log('Duplicate key violation when saving hole data - this is expected if the course already has hole data');
                        // This is normal - it means the course already has hole data
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! 
Existing hole data was preserved.`);
                      } else {
                        // Generic error handling
                        setMessage(`Course "${actualCourse.course_name}" and ${tee.name} tee saved successfully! 
Note: Some hole data could not be saved. Error: ${holeError.message}`);
                      }
                    } else {
                      console.log('Hole data inserted successfully');
                    }
                  }
                } catch (holeInsertError) {
                  console.error('Exception inserting hole data:', holeInsertError);
                }
              }
            } catch (err) {
              console.error('Error processing tee:', err);
            }
          }
          
          // If we've already set a message for RLS policy violation, don't override it
          if (!message || !message.includes('admin permissions')) {
            setMessage(`Course "${actualCourse.course_name}" with ${allTees.length} tee configurations saved successfully!`);
          }
        } else {
          setMessage(`Course "${actualCourse.course_name}" saved successfully!`);
        }
      } else {
        setMessage(`Course "${actualCourse.course_name}" saved successfully!`);
      }
    } catch (err: any) {
      console.error('Error saving course:', err);
      
      // Extract detailed error information
      let errorMessage = 'Failed to save course/tees';
      
      if (err.message) {
        errorMessage = err.message;
      }
      
      if (err.details) {
        errorMessage += ` - Details: ${JSON.stringify(err.details)}`;
      }
      
      if (err.hint) {
        errorMessage += ` - Hint: ${err.hint}`;
      }
      
      if (err.code) {
        errorMessage += ` - Code: ${err.code}`;
      }
      
      // Check Supabase connection
      try {
        const { data: connectionTest, error: connectionError } = await supabase.from('_dummy_query_for_connection_test_').select('*').limit(1);
        if (connectionError) {
          console.error('Supabase connection error:', connectionError);
          errorMessage += ` - Connection issue: ${connectionError.message}`;
        }
      } catch (connErr: any) {
        console.error('Connection test error:', connErr);
        errorMessage += ` - Connection test failed: ${connErr.message}`;
      }
      
      setError(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper sx={{ p: 2, mb: 2, backgroundColor: '#e3f2fd' }}>
      <Typography variant="h6" gutterBottom>
        Course Selector
      </Typography>
      <Box display="flex" gap={2} alignItems="center" mb={2}>
        <TextField
          label="Search for a course"
          value={search}
          onChange={e => setSearch(e.target.value)}
          size="small"
        />
        <Button variant="contained" onClick={handleSearch} disabled={loading || !search}>
          {loading ? <CircularProgress size={20} /> : 'Search'}
        </Button>
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="success">{message}</Alert>}
      <Box>
        {results.map(course => (
          <Paper key={course.id} sx={{ my: 1, p: 1, cursor: 'pointer', backgroundColor: selectedCourse?.id === course.id ? '#bbdefb' : '#fff' }} onClick={() => handleSelect(course)}>
            <Typography variant="subtitle1">{course.club_name} - {course.course_name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {course.location.city}, {course.location.state}, {course.location.country}
            </Typography>
          </Paper>
        ))}
      </Box>
      {selectedCourse && (
        <Box mt={2}>
          <Typography variant="subtitle1">Selected Course: {selectedCourse.club_name} - {selectedCourse.course_name}</Typography>
          {teeBoxes.length > 0 && (
            <>
              <Typography variant="body2" sx={{ mt: 1 }}>Tee Configurations:</Typography>
              <List>
                {teeBoxes.map((tee, idx) => (
                  <ListItem key={idx}>
                    <ListItemText
                      primary={`${tee.tee_name}`}
                      secondary={`Slope: ${tee.slope_rating}, Rating: ${tee.course_rating}`}
                    />
                  </ListItem>
                ))}
              </List>
            </>
          )}
          <Button variant="contained" color="success" onClick={handleSave} disabled={saving} sx={{ mt: 1 }}>
            {saving ? <CircularProgress size={20} /> : 'Save Course & Tees to Database'}
          </Button>
        </Box>
      )}
    </Paper>
  );
};

export default CourseSelector;
