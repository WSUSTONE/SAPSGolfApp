import { Course } from '../types/course';

/**
 * Type definitions for golf course API responses
 */

/**
 * Represents a single hole from an external golf course API
 */
export interface ApiHole {
  hole_number: number;
  par: number;
  yardage?: number; // Some APIs use yardage instead of distance
  distance?: number;
  handicap?: number;
}

/**
 * Represents a tee box from an external golf course API
 */
export interface ApiTeeBox {
  tee_name: string;
  color?: string;
  course_rating: number;
  slope_rating: number;
  yardage?: number;
  par?: number;
  total_yards?: number;
  par_total?: number;
  number_of_holes?: number;
  holes?: ApiHole[];
}

/**
 * Represents a course response from an external golf course API
 */
export interface ApiCourseResponse {
  id: number | string;
  club_name: string;
  course_name: string;
  location?: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  tees?: {
    female?: ApiTeeBox[];
    male?: ApiTeeBox[];
  };
}
export interface CourseSearchResponse {
  courses: ApiCourseResponse[];
}

// API Key management
// Using the original key that works in the previous version
const apiKey = 'M3HURN6VQTTDMXSQWFJK5L7W7I';

/**
 * Get the current API key
 */
export const getApiKey = () => {
  return apiKey;
};


/**
 * Base URL for the GolfCourseAPI 
 * Note: The API endpoint might be different based on environment
 */
export const API_BASE_URL = 'https://api.golfcourseapi.com/v1';

// Alternate endpoint to try if the main one fails
export const ALTERNATE_API_BASE_URL = 'https://golfcourseapi.com/api/v1';

/**
 * Transform Supabase row to Course
 */
export interface SupabaseCourseRow {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export function fromSupabaseRow(row: SupabaseCourseRow): Course {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    state: row.state,
    country: row.country,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function toSupabaseRow(course: Course): SupabaseCourseRow {
  return {
    id: course.id,
    name: course.name,
    city: course.city,
    state: course.state,
    country: course.country,
    created_at: course.created_at,
    updated_at: course.updated_at
  };
}

/**
 * Alias for ApiCourseResponse used in UI components
 */
export type ApiCourse = ApiCourseResponse;

/**
 * Search for golf courses by name or location
 * @param query Search term (course name, city, etc.)
 * @returns Promise with search results
 */
export async function searchGolfCourses(query: string): Promise<CourseSearchResponse> {
  try {
    const apiKey = getApiKey();
    
    // Based on the original working code, use /search endpoint with search_query parameter
    const url = new URL(`${API_BASE_URL}/search`);
    url.searchParams.append('search_query', query);
    
    // Log the URL being called (but mask the API key for security)
    console.log(`Searching golf courses with URL: ${url.toString()}`);
    
    // Use Key authentication in the Authorization header as in the original code
    const headers = {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Key ${apiKey}`
    };
    
    console.log('Headers used:', { 
      Accept: headers.Accept,
      'Content-Type': headers['Content-Type'],
      Authorization: '***HIDDEN***'
    });
    
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: headers
    });
    
    // Log response status for debugging
    console.log(`API Response status: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      // Try to get more detailed error information
      try {
        const errorText = await response.text();
        console.error(`API error ${response.status}: ${errorText}`);
        
        if (response.status === 401) {
          throw new Error(`API authentication failed (401). Response: ${errorText}`);
        } else if (response.status === 404) {
          console.warn('No courses found for search term:', query);
          return { courses: [] };
        } else {
          throw new Error(`API error: ${response.status}. Response: ${errorText}`);
        }
      } catch (parseError) {
        console.error('Failed to parse error response:', parseError);
        throw new Error(`API request failed with status ${response.status}`);
      }
    }
    
    const data = await response.json();
    console.log(`Found ${data.courses?.length || 0} courses`);
    return data as CourseSearchResponse;
  } catch (error) {
    console.error('Error searching for golf courses:', error);
    // Return empty results instead of throwing to prevent UI crashes
    return { courses: [] };
  }
}

/**
 * Transform API course response to app's Course format
 * @param courses Courses from API response
 * @returns Array of Course objects
 */
export function transformApiCoursesToAppFormat(courses: ApiCourseResponse[]): Course[] {
  return courses.map(course => {
    return {
      id: String(course.id),
      name: course.course_name || course.club_name || '',
      city: course.location?.city || course.city || null,
      state: course.location?.state || course.state || null,
      country: course.location?.country || course.country || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  });
}

/**
 * `/search` results only carry tee counts (e.g. `tees: { male: 6 }`), so the
 * full tee list must come from `/courses/:id`. This handles both shapes.
 */
export function countApiTees(tees: unknown): number {
  if (!tees || typeof tees !== 'object') return 0;
  return ['male', 'female'].reduce((total, gender) => {
    const value = (tees as Record<string, unknown>)[gender];
    if (Array.isArray(value)) return total + value.length;
    return total + (typeof value === 'number' ? value : 0);
  }, 0);
}

function normalizeApiTees(tees: unknown): ApiTeeBox[] {
  if (!Array.isArray(tees)) return [];
  return tees.map((tee: ApiTeeBox) => ({
    ...tee,
    yardage: tee.yardage ?? tee.total_yards,
    par: tee.par ?? tee.par_total,
    holes: (tee.holes || []).map((hole, index) => ({
      ...hole,
      hole_number: hole.hole_number ?? index + 1,
    })),
  }));
}

/**
 * Fetch a course's full details (tees with per-hole data) from GolfCourseAPI.
 */
export async function getGolfCourseDetails(courseId: ApiCourseResponse['id']): Promise<ApiCourseResponse> {
  const response = await fetch(`${API_BASE_URL}/courses/${encodeURIComponent(String(courseId))}`, {
    headers: {
      'Accept': 'application/json',
      'Authorization': `Key ${getApiKey()}`
    }
  });
  if (!response.ok) {
    throw new Error(`Failed to load course details (status ${response.status})`);
  }
  const json = await response.json();
  const course: ApiCourseResponse = json?.course ?? json;
  return {
    ...course,
    tees: {
      male: normalizeApiTees(course.tees?.male),
      female: normalizeApiTees(course.tees?.female),
    },
  };
}
