import { createClient } from '@supabase/supabase-js';
import { PlayerMatchService } from './playerMatchService';

// Test script to verify the improved tee lookup functionality
async function testTeeLookup() {
  // Initialize Supabase client (you'll need to provide your actual URL and key)
  const supabaseUrl = process.env.SUPABASE_URL || 'your-supabase-url';
  const supabaseKey = process.env.SUPABASE_ANON_KEY || 'your-supabase-key';
  
  const supabase = createClient(supabaseUrl, supabaseKey);
  const playerMatchService = new PlayerMatchService(supabase);

  console.log('Testing improved tee lookup functionality...\n');

  // Test 1: Get all courses to find a valid course ID
  console.log('1. Fetching available courses...');
  const { data: courses, error: coursesError } = await supabase
    .from('courses')
    .select('id, name')
    .limit(5);

  if (coursesError) {
    console.error('Error fetching courses:', coursesError);
    return;
  }

  if (!courses || courses.length === 0) {
    console.log('No courses found in database');
    return;
  }

  console.log('Available courses:', courses.map(c => `${c.name} (${c.id})`).join(', '));

  // Test 2: Test the improved getTeeForCourse method
  const testCourseId = courses[0].id;
  console.log(`\n2. Testing getTeeForCourse with course ID: ${testCourseId}`);

  try {
    // Test with default 'Blue' tee
    console.log('\n   Testing with default Blue tee...');
    const blueTee = await playerMatchService.getTeeForCourse(testCourseId);
    if (blueTee) {
      console.log('   ✓ Blue tee found:', {
        id: blueTee.id,
        name: blueTee.name,
        color: blueTee.color,
        slope: blueTee.slope,
        rating: blueTee.rating
      });
    } else {
      console.log('   ✗ Blue tee not found');
    }

    // Test with specific 'White' tee
    console.log('\n   Testing with White tee...');
    const whiteTee = await playerMatchService.getTeeForCourse(testCourseId, 'White');
    if (whiteTee) {
      console.log('   ✓ White tee found:', {
        id: whiteTee.id,
        name: whiteTee.name,
        color: whiteTee.color,
        slope: whiteTee.slope,
        rating: whiteTee.rating
      });
    } else {
      console.log('   ✗ White tee not found');
    }

    // Test with non-existent tee color
    console.log('\n   Testing with non-existent Purple tee...');
    const purpleTee = await playerMatchService.getTeeForCourse(testCourseId, 'Purple');
    if (purpleTee) {
      console.log('   ✓ Fallback tee found:', {
        id: purpleTee.id,
        name: purpleTee.name,
        color: purpleTee.color,
        slope: purpleTee.slope,
        rating: purpleTee.rating
      });
    } else {
      console.log('   ✗ No fallback tee found');
    }

  } catch (error) {
    console.error('Error testing tee lookup:', error);
  }

  // Test 3: Test with invalid course ID
  console.log('\n3. Testing with invalid course ID...');
  try {
    const invalidTee = await playerMatchService.getTeeForCourse('invalid-course-id');
    if (invalidTee) {
      console.log('   ✗ Unexpected: tee found for invalid course ID');
    } else {
      console.log('   ✓ Correctly handled invalid course ID');
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.log('   ✓ Correctly handled invalid course ID with error:', errorMessage);
  }

  console.log('\nTee lookup test completed!');
}

// Export the test function for use in other scripts
export { testTeeLookup };

// Run the test if this file is executed directly
if (require.main === module) {
  testTeeLookup().catch(console.error);
}
