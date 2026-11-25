import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';

// Interface for tee data from the golf course API
export interface ImportTeeData {
  tee_name: string;
  color?: string;
  course_rating: number;
  slope_rating: number;
  yardage?: number;
  par?: number;
  holes?: Array<{
    hole_number: number;
    par: number;
    yardage?: number;
    distance?: number;
    handicap?: number;
    stroke_index?: number;
  }>;
}

// Interface for course data from the golf course API
export interface ImportCourseData {
  id: number | string;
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
  tees: any;
}

// Result interfaces for RPC responses
export interface CourseImportResult {
  success: boolean;
  course?: {
    action: 'found' | 'created';
    course: Database['public']['Tables']['courses']['Row'];
  };
  tees?: Array<{
    success: boolean;
    action: 'created' | 'updated' | 'error';
    tee?: Database['public']['Tables']['tees']['Row'];
    error?: string;
  }>;
  holes?: Array<{
    success: boolean;
    action: 'created' | 'updated' | 'error';
    hole_data?: Database['public']['Tables']['course_data']['Row'];
    error?: string;
  }>;
  summary?: {
    course_action: string;
    tees_processed: number;
    holes_processed: number;
  };
  error?: string;
}

export class CourseImportService {
  constructor(private supabase: SupabaseClient<Database>) {}

  /**
   * Import a golf course with selected tees to the database
   * @param courseData Course information from the golf course API
   * @param selectedTees Array of selected tee data to import
   * @returns Promise with import results
   */
  async importCourseWithTees(
    courseData: ImportCourseData,
    selectedTees: ImportTeeData[]
  ): Promise<CourseImportResult> {
    try {
      // Prepare course information
      const courseName = courseData.course_name || courseData.club_name;
      const city = courseData.location?.city || '';
      const state = courseData.location?.state || '';
      const country = courseData.location?.country || '';

      // Prepare tees data for the RPC call
      const teesData = selectedTees.map(tee => ({
        tee_name: tee.tee_name,
        color: tee.color || '',
        course_rating: tee.course_rating,
        slope_rating: tee.slope_rating,
        yardage: tee.yardage,
        par: tee.par,
        holes: tee.holes || []
      }));

      console.log('Importing course with data:', {
        courseName,
        city,
        state,
        country,
        teesCount: teesData.length
      });

      // Call the main import RPC function
      const { data, error } = await (this.supabase as any).rpc('import_course_with_tees', {
        p_course_name: courseName,
        p_city: city || null,
        p_state: state || null,
        p_country: country || null,
        p_tees: teesData as any
      });

      if (error) {
        console.error('RPC error during course import:', error);
        return {
          success: false,
          error: `Failed to import course: ${error.message}`
        };
      }

      if (!data) {
        return {
          success: false,
          error: 'No data returned from import function'
        };
      }

      console.log('Course import completed:', data);
      const result = data as CourseImportResult;
      const importedId = result.course?.course?.id;
      const { latitude, longitude } = courseData.location || {};
      if (importedId && latitude != null && longitude != null) {
        await (this.supabase as any)
          .from('courses')
          .update({ latitude, longitude })
          .eq('id', importedId)
          .is('latitude', null);
      }
      return result;

    } catch (error: any) {
      console.error('Error importing course:', error);
      return {
        success: false,
        error: error.message || 'Unknown error during course import'
      };
    }
  }

  /**
   * Find existing course by name and location
   * @param name Course name
   * @param city City (optional)
   * @param state State (optional)
   * @param country Country (optional)
   * @returns Promise with course data if found
   */
  async findCourse(
    name: string,
    city?: string,
    state?: string,
    country?: string
  ): Promise<{ success: boolean; course?: Database['public']['Tables']['courses']['Row']; action?: string; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('find_or_create_course', {
        p_name: name,
        p_city: city || null,
        p_state: state || null,
        p_country: country || null
      });

      if (error) {
        console.error('Error finding course:', error);
        return {
          success: false,
          error: error.message
        };
      }

      return data as any;
    } catch (error: any) {
      console.error('Error in findCourse:', error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  }

  /**
   * Get all tees for a specific course
   * @param courseId Course ID
   * @returns Promise with array of tees
   */
  async getCourseTees(courseId: string): Promise<Database['public']['Tables']['tees']['Row'][]> {
    try {
      const { data, error } = await this.supabase
        .from('tees')
        .select('*')
        .eq('course_id', courseId)
        .order('color');

      if (error) {
        console.error('Error fetching course tees:', error);
        throw new Error(`Failed to fetch tees: ${error.message}`);
      }

      return data || [];
    } catch (error: any) {
      console.error('Error in getCourseTees:', error);
      throw error;
    }
  }

  /**
   * Add or update a single tee for a course
   * @param courseId Course ID
   * @param teeData Tee information
   * @returns Promise with tee creation/update result
   */
  async upsertTee(
    courseId: string,
    teeData: ImportTeeData
  ): Promise<{ success: boolean; action?: string; tee?: Database['public']['Tables']['tees']['Row']; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('upsert_course_tee', {
        p_course_id: courseId,
        p_tee_name: teeData.tee_name,
        p_color: teeData.color || '',
        p_slope: teeData.slope_rating,
        p_rating: teeData.course_rating
      });

      if (error) {
        console.error('Error upserting tee:', error);
        return {
          success: false,
          error: error.message
        };
      }

      return data as any;
    } catch (error: any) {
      console.error('Error in upsertTee:', error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  }
}
