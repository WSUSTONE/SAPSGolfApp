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

/**
 * Alias for ApiCourseResponse used in UI components
 */
export type ApiCourse = ApiCourseResponse;
