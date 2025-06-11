import { GolfCourse } from '../types/golfCourse';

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
  holes?: ApiHole[];
}

/**
 * Represents a course response from an external golf course API
 */
export interface ApiCourseResponse {
  id: number;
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


// Transform Supabase row to GolfCourse
export type SupabaseCourseRow = {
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

export function fromSupabaseRow(row: SupabaseCourseRow): GolfCourse {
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

export function toSupabaseRow(course: GolfCourse): SupabaseCourseRow {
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
 * Transform API course response to app's GolfCourse format
 * @param courses Courses from API response
 * @returns Array of GolfCourse objects
 */
export function transformApiCoursesToAppFormat(courses: ApiCourseResponse[]): GolfCourse[] {
  return courses.map(course => {
    return {
      id: course.id,
      club_name: course.club_name || '',
      course_name: course.course_name || '',
      location: {
        address: course.location?.address || course.address || '',
        city: course.location?.city || course.city || '',
        state: course.location?.state || course.state || '',
        country: course.location?.country || course.country || '',
        latitude: course.location?.latitude || course.latitude || 0,
        longitude: course.location?.longitude || course.longitude || 0,
      },
      tees: course.tees || { male: [], female: [] }
    };
  });
}
