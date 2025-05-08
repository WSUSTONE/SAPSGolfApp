// API response types based on the GolfCourseAPI documentation
interface ApiCourseResponse {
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
  tees: {
    female?: ApiTeeBox[];
    male?: ApiTeeBox[];
  };
}

interface ApiTeeBox {
  tee_name: string;
  course_rating: number;
  slope_rating: number;
  bogey_rating?: number;
  total_yards: number;
  total_meters?: number;
  number_of_holes: number;
  par_total: number;
  holes?: ApiHole[];
}

interface ApiHole {
  par: number;
  yardage: number;
  handicap: number;
}

interface CourseSearchResponse {
  courses: ApiCourseResponse[];
}

// API Key management
// Using the hardcoded API key provided by the user
const apiKey = 'M3HURN6VQTTDMXSQWFJK5L7W7I';

/**
 * Get the current API key
 */
export const getApiKey = () => {
  return apiKey;
};

/**
 * Base URL for the GolfCourseAPI
 */
const API_BASE_URL = 'https://api.golfcourseapi.com/v1';

/**
 * Search for golf courses by name
 */
export const searchCourses = async (searchQuery: string): Promise<ApiCourseResponse[]> => {
  if (!apiKey) {
    throw new Error('API key is required. Please set your API key first.');
  }

  try {
    const response = await fetch(`${API_BASE_URL}/search?search_query=${encodeURIComponent(searchQuery)}`, {
      headers: {
        'Authorization': `Key ${apiKey}`
      }
    });

    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }

    const data: CourseSearchResponse = await response.json();
    return transformApiCoursesToAppFormat(data.courses);
  } catch (error) {
    throw new Error('Failed to fetch courses: ' + (error instanceof Error ? error.message : error));
  }
};

import { GolfCourse } from '../types/golfCourse';
import { createClient } from '@supabase/supabase-js';

// Set your Supabase credentials here or from environment variables
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Transform Supabase row to GolfCourse
type SupabaseCourseRow = {
  id: number;
  club_name: string;
  course_name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  tees: any;
};

function fromSupabaseRow(row: SupabaseCourseRow): GolfCourse {
  return {
    id: row.id,
    club_name: row.club_name,
    course_name: row.course_name,
    location: {
      address: row.address,
      city: row.city,
      state: row.state,
      country: row.country,
      latitude: row.latitude,
      longitude: row.longitude,
    },
    tees: row.tees,
  };
}

function toSupabaseRow(course: GolfCourse): SupabaseCourseRow {
  return {
    id: course.id,
    club_name: course.club_name,
    course_name: course.course_name,
    address: course.location.address,
    city: course.location.city,
    state: course.location.state,
    country: course.location.country,
    latitude: course.location.latitude,
    longitude: course.location.longitude,
    tees: course.tees,
  };
}

// Save a course to Supabase
export async function saveGolfCourse(course: GolfCourse) {
  console.log('Saving golf course:', course);
  console.log('Supabase row to save:', toSupabaseRow(course));
  
  try {
    // Check if the table exists
    const { data: tables, error: tableError } = await supabase
      .from('information_schema.tables')
      .select('table_name')
      .eq('table_schema', 'public');
    
    console.log('Available tables:', tables);
    
    if (tableError) {
      console.error('Error checking tables:', tableError);
      throw new Error(`Error checking tables: ${tableError.message}`);
    }
    
    // Try to use 'golf_courses' table first
    let { data, error } = await supabase
      .from('golf_courses')
      .upsert([toSupabaseRow(course)]);
    
    // If that fails with a specific error about the table not existing, try 'courses' instead
    if (error && error.message.includes('does not exist')) {
      console.log('Trying courses table instead of golf_courses');
      ({ data, error } = await supabase
        .from('courses')
        .upsert([toSupabaseRow(course)]));
    }
    
    if (error) {
      console.error('Error saving golf course:', error);
      throw error;
    }
    
    console.log('Save successful, data:', data);
    return data ? (data as SupabaseCourseRow[]).map(fromSupabaseRow) : ([] as GolfCourse[]);
  } catch (err) {
    console.error('Exception in saveGolfCourse:', err);
    throw err;
  }
}

// Load all courses from Supabase
export async function loadGolfCourses(): Promise<GolfCourse[]> {
  const { data, error } = await supabase
    .from('golf_courses')
    .select('*');
  if (error) throw error;
  return data ? data.map(fromSupabaseRow) : ([] as GolfCourse[]);
}

/**
 * Transform API course data to internal GolfCourse format
 */
function transformApiCoursesToAppFormat(apiCourses: ApiCourseResponse[]): GolfCourse[] {
  return apiCourses.map((apiCourse) => ({
    id: apiCourse.id,
    club_name: apiCourse.club_name,
    course_name: apiCourse.course_name,
    location: apiCourse.location,
    tees: apiCourse.tees,
  }));
}
// Optionally: Add a function to transform a single API course to GolfCourse
function transformApiCourseToGolfCourse(apiCourse: ApiCourseResponse): GolfCourse {
  return {
    id: apiCourse.id,
    club_name: apiCourse.club_name,
    course_name: apiCourse.course_name,
    location: apiCourse.location,
    tees: apiCourse.tees,
  };
}

/**
 * Fetch full course details by ID
 */
export const fetchCourseDetails = async (courseId: number): Promise<ApiCourseResponse> => {
  if (!apiKey) {
    throw new Error('API key is required. Please set your API key first.');
  }
  const response = await fetch(`${API_BASE_URL}/courses/${courseId}`, {
    headers: {
      'Authorization': `Key ${apiKey}`
    }
  });
  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`);
  }
  return await response.json();
};
