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
    // Get active season for testing
    const { data: seasons } = await supabase
      .from('seasons')
      .select('id, name')
      .eq('is_active', true)
      .limit(1);
    
    const activeSeason = seasons?.[0];
    
    // Test with default tee (no season mapping)
    console.log('\n   Testing with default tee (no season mapping)...');
    const defaultTee = await playerMatchService.getTeeForCourse(testCourseId);
    if (defaultTee) {
      console.log('   ✓ Default tee found:', {
        id: defaultTee.id,
        name: defaultTee.name,
        color: defaultTee.color,
        slope: defaultTee.slope,
        rating: defaultTee.rating
      });
    } else {
      console.log('   ✗ Default tee not found');
    }

    // Test with season mapping (if active season exists)
    if (activeSeason) {
      console.log('\n   Testing with season mapping for position group 1...');
      const seasonTee1 = await playerMatchService.getTeeForCourse(testCourseId, activeSeason.id, 1);
      if (seasonTee1) {
        console.log('   ✓ Season tee (positions 1-3) found:', {
          id: seasonTee1.id,
          name: seasonTee1.name,
          color: seasonTee1.color,
          slope: seasonTee1.slope,
          rating: seasonTee1.rating
        });
      } else {
        console.log('   ✗ Season tee (positions 1-3) not found');
      }

      console.log('\n   Testing with season mapping for position group 2...');
      const seasonTee2 = await playerMatchService.getTeeForCourse(testCourseId, activeSeason.id, 2);
      if (seasonTee2) {
        console.log('   ✓ Season tee (positions 4-6) found:', {
          id: seasonTee2.id,
          name: seasonTee2.name,
          color: seasonTee2.color,
          slope: seasonTee2.slope,
          rating: seasonTee2.rating
        });
      } else {
        console.log('   ✗ Season tee (positions 4-6) not found');
      }
    } else {
      console.log('\n   No active season found, skipping season mapping tests');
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
