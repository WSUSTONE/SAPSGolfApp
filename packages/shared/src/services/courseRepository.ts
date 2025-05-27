import { SupabaseClient } from '@supabase/supabase-js';
import { Course, CourseHole, Tee } from '../types/course';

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
}
