import { SupabaseClient } from '@supabase/supabase-js';
import { Course, CourseHole, Tee } from '../types/course';
import { GolfCourse } from '../types/golfCourse';
import { 
  getApiKey, 
  API_BASE_URL, 
  CourseSearchResponse, 
  ApiCourseResponse,
  SupabaseCourseRow,
  toSupabaseRow,
  fromSupabaseRow
 } from '../api/golfCourse';



/**
 * Repository for course-related database operations
 */
export class CourseRepository {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Get all courses
   */
  async getAllCourses(): Promise<Course[]> {
    const { data, error } = await this.supabase
      .from('courses')
      .select('*')
      .order('name');

    if (error) {
      console.error('Error fetching courses:', error);
      return [];
    }

    return data as Course[];
  }

  /**
   * Get a course by ID
   */
  async getCourseById(id: string): Promise<Course | null> {
    const { data, error } = await this.supabase
      .from('courses')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Error fetching course:', error);
      return null;
    }

    return data as Course;
  }

  /**
   * Get course holes for a specific course
   */
  async getCourseHoles(courseId: string): Promise<CourseHole[]> {
    const { data, error } = await this.supabase
      .from('course_holes')
      .select('*')
      .eq('course_id', courseId)
      .order('hole_number', { ascending: true });

    if (error) {
      console.error('Error fetching course holes:', error);
      return [];
    }

    return data as CourseHole[];
  }

  /**
   * Get tees for a specific course
   */
  async getCourseTees(courseId: string): Promise<Tee[]> {
    const { data, error } = await this.supabase
      .from('course_tees')
      .select('*')
      .eq('course_id', courseId)
      .order('name');

    if (error) {
      console.error('Error fetching course tees:', error);
      return [];
    }

    return data as Tee[];
  }

  /**
   * Save a course (create or update)
   */
  async saveCourse(course: Course): Promise<Course | null> {
    if (course.id) {
      // Update existing course
      const { data, error } = await this.supabase
        .from('courses')
        .update({
          name: course.name,
          location: course.location,
          contact: course.contact
        })
        .eq('id', course.id)
        .select();

      if (error) {
        console.error('Error updating course:', error);
        return null;
      }

      return data?.[0] as Course;
    } else {
      // Create new course
      const { data, error } = await this.supabase
        .from('courses')
        .insert([{
          name: course.name,
          location: course.location,
          contact: course.contact
        }])
        .select();

      if (error) {
        console.error('Error creating course:', error);
        return null;
      }

      return data?.[0] as Course;
    }
  }

  /**
   * Save course hole information
   */
  async saveCourseHole(courseId: string, hole: CourseHole): Promise<CourseHole | null> {
    // Check if hole exists for this course and hole number
    const { data: existingHole, error: findError } = await this.supabase
      .from('course_holes')
      .select('*')
      .eq('course_id', courseId)
      .eq('hole_number', hole.hole_number)
      .single();

    if (findError && findError.code !== 'PGRST116') { // PGRST116 is 'not found'
      console.error('Error checking for existing hole:', findError);
      return null;
    }

    if (existingHole) {
      // Update existing hole
      const { data, error } = await this.supabase
        .from('course_holes')
        .update({
          hole_number: hole.hole_number,
          par: hole.par,
          stroke_index: hole.stroke_index
        })
        .eq('id', existingHole.id)
        .select();

      if (error) {
        console.error('Error updating course hole:', error);
        return null;
      }

      return data?.[0] as CourseHole;
    } else {
      // Create new hole
      const { data, error } = await this.supabase
        .from('course_holes')
        .insert([{
          course_id: courseId,
          hole_number: hole.hole_number,
          par: hole.par,
          stroke_index: hole.stroke_index
        }])
        .select();

      if (error) {
        console.error('Error creating course hole:', error);
        return null;
      }

      return data?.[0] as CourseHole;
    }
  }

  /**
   * Save course tee
   */
  async saveCourseTee(tee: Tee): Promise<Tee | null> {
    if (tee.id) {
      // Update existing tee
      const { data, error } = await this.supabase
        .from('course_tees')
        .update({
          name: tee.name,
          rating: tee.rating,
          slope: tee.slope,
          yardage: tee.yardage,
          is_default: tee.is_default,
          description: tee.description
        })
        .eq('id', tee.id)
        .select();

      if (error) {
        console.error('Error updating course tee:', error);
        return null;
      }

      return data?.[0] as Tee;
    } else {
      // Create new tee
      const { data, error } = await this.supabase
        .from('course_tees')
        .insert([{
          course_id: tee.course_id,
          name: tee.name,
          rating: tee.rating,
          slope: tee.slope,
          yardage: tee.yardage,
          is_default: tee.is_default,
          description: tee.description
        }])
        .select();

      if (error) {
        console.error('Error creating course tee:', error);
        return null;
      }

      return data?.[0] as Tee;
    }
  }

  /**
   * Search courses by name or location
   */
  async searchCourses(query: string): Promise<Course[]> {
    if (!query || query.trim() === '') {
      return this.getAllCourses();
    }

    const searchTerm = `%${query}%`;
    
    const { data, error } = await this.supabase
      .from('courses')
      .select('*')
      .or(`name.ilike.${searchTerm},location->city.ilike.${searchTerm},location->state.ilike.${searchTerm}`)
      .order('name');

    if (error) {
      console.error('Error searching courses:', error);
      return [];
    }

    return data as Course[];
  }
  
  /**
 * Search for golf courses by name
 */
async searchApiCourses(searchQuery: string): Promise<ApiCourseResponse[]> {
  if (!getApiKey()) {
    throw new Error('API key is required. Please set your API key first.');
  }

  try {
    const response = await fetch(`${API_BASE_URL}/search?search_query=${encodeURIComponent(searchQuery)}`, {
      headers: {
        'Authorization': `Key ${getApiKey()}`
      }
    });

    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }

    const data: CourseSearchResponse = await response.json();
    return data.courses.map((apiCourse) => ({
      id: apiCourse.id,
      club_name: apiCourse.club_name,
      course_name: apiCourse.course_name,
      location: apiCourse.location,
      tees: apiCourse.tees,
    }));
  } catch (error) {
    throw new Error('Failed to fetch courses: ' + (error instanceof Error ? error.message : error));
  }
};

  
  // Save a course to Supabase
  async saveGolfCourse(course: GolfCourse) {
    console.log('Saving golf course:', course);
    console.log('Supabase row to save:', toSupabaseRow(course));
    
    try {
      // Check if the table exists
      const { data: tables, error: tableError } = await this.supabase
        .from('information_schema.tables')
        .select('table_name')
        .eq('table_schema', 'public');
      
      console.log('Available tables:', tables);
      
      if (tableError) {
        console.error('Error checking tables:', tableError);
        throw new Error(`Error checking tables: ${tableError.message}`);
      }
      
      // Try to use 'golf_courses' table first
      let { data, error } = await this.supabase
        .from('golf_courses')
        .upsert([toSupabaseRow(course)]);
      
      // If that fails with a specific error about the table not existing, try 'courses' instead
      if (error && error.message.includes('does not exist')) {
        console.log('Trying courses table instead of golf_courses');
        ({ data, error } = await this.supabase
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
  async loadGolfCourses(): Promise<GolfCourse[]> {
    const { data, error } = await this.supabase
      .from('golf_courses')
      .select('*');
    if (error) throw error;
    return data ? data.map(fromSupabaseRow) : ([] as GolfCourse[]);
  }



  /**
   * Fetch full course details by ID
   */
  async fetchCourseDetails(courseId: number): Promise<ApiCourseResponse> {
    if (!getApiKey()) {
      throw new Error('API key is required. Please set your API key first.');
    }
    const response = await fetch(`${API_BASE_URL}/courses/${courseId}`, {
      headers: {
        'Authorization': `Key ${getApiKey()}`
      }
    });
    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }
    return await response.json();
  };

}
