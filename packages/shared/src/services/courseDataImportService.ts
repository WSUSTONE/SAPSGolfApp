import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from './serviceFactory';

// Note: To use Excel import, you'll need to install: npm install xlsx
// import * as XLSX from 'xlsx';

export interface DetailedCourseData {
  course_name: string;
  tee_name: string; // e.g., "Blue", "White" - this is both the name and color
  front_nine_rating: number;
  front_nine_slope: number;
  back_nine_rating: number;
  back_nine_slope: number;
  eighteen_hole_rating: number;
  eighteen_hole_slope: number;
  par_front: number;
  par_back: number;
  par_total: number;
}

export interface CourseDataImportResult {
  success: boolean;
  message: string;
  imported_records: number;
  updated_records: number;
  errors: string[];
}

export class CourseDataImportService {
  private supabase;

  // Course ID to name mapping for Heron Lakes
  private courseMapping = {
    'c770bb5a-1694-45b1-9185-21e9a5e8f2d5': 'Heron Lakes Blue',
    '2924d584-d4b7-4e33-b2bd-6b5e5d367527': 'Heron Lakes Green',
    // Add more mappings as needed
  };

  constructor(supabaseClient?: SupabaseClient) {
    if (supabaseClient) {
      this.supabase = supabaseClient;
    } else {
      // Use ServiceFactory to get a service that has supabase access
      const serviceFactory = new ServiceFactory();
      this.supabase = (serviceFactory as any).supabase;
    }
  }

  /**
   * Map course ID or name to standardized course name
   */
  private mapCourseName(courseInput: string): string {
    // If it's a UUID (course ID), map it
    if (this.courseMapping[courseInput as keyof typeof this.courseMapping]) {
      return this.courseMapping[courseInput as keyof typeof this.courseMapping];
    }
    
    // Handle common name variations
    const normalizedInput = courseInput.toLowerCase().trim();
    
    if (normalizedInput.includes('great blue') || normalizedInput.includes('greatblue')) {
      return 'Heron Lakes Blue';
    }
    
    if (normalizedInput.includes('greenback') || normalizedInput.includes('green back')) {
      return 'Heron Lakes Green';
    }
    
    // Return as-is if no mapping found
    return courseInput;
  }

  /**
   * Get course ID from the database, creating if necessary
   */
  private async getCourseId(courseName: string): Promise<string | null> {
    try {
      // First try to find existing course
      const { data: existingCourse, error: courseError } = await this.supabase
        .from('courses')
        .select('id')
        .eq('name', courseName)
        .single();

      if (!courseError && existingCourse) {
        return existingCourse.id;
      }

      // If course doesn't exist, create it
      if (courseError && courseError.code === 'PGRST116') {
        const { data: newCourse, error: createError } = await this.supabase
          .from('courses')
          .insert({
            name: courseName,
            city: 'Portland', // Default for Heron Lakes
            state: 'Oregon',
            country: 'USA'
          })
          .select('id')
          .single();

        if (createError) {
          console.error(`Failed to create course ${courseName}:`, createError);
          return null;
        }
        
        return newCourse.id;
      }

      console.error(`Error checking course ${courseName}:`, courseError);
      return null;
    } catch (error) {
      console.error(`Unexpected error getting course ID for ${courseName}:`, error);
      return null;
    }
  }

  /**
   * Parse Excel file into DetailedCourseData objects
   * Requires: npm install xlsx
   */
  parseCourseDataExcel(fileBuffer: ArrayBuffer): DetailedCourseData[] {
    // Uncomment this when xlsx is installed:
    /*
    const XLSX = require('xlsx');
    const workbook = XLSX.read(fileBuffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    
    // Convert to JSON
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    // Skip header row and process data
    const headers = jsonData[0] as string[];
    const data: DetailedCourseData[] = [];
    
    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i] as any[];
      if (row.length === 0) continue;
      
      const rowData: any = {};
      headers.forEach((header, index) => {
        rowData[header] = row[index];
      });
      
      // Map Excel columns to our interface (adjust column names as needed)
      const rawCourseName = rowData['Course'] || rowData['course_name'] || rowData['Course ID'] || 'Unknown Course';
      const courseData: DetailedCourseData = {
        course_name: this.mapCourseName(rawCourseName),
        tee_name: rowData['Tee'] || rowData['tee_name'] || rowData['Color'] || 'Blue',
        front_nine_rating: parseFloat(rowData['Front Rating'] || rowData['front_nine_rating'] || '36.0'),
        front_nine_slope: parseInt(rowData['Front Slope'] || rowData['front_nine_slope'] || '113'),
        back_nine_rating: parseFloat(rowData['Back Rating'] || rowData['back_nine_rating'] || '36.0'),
        back_nine_slope: parseInt(rowData['Back Slope'] || rowData['back_nine_slope'] || '113'),
        eighteen_hole_rating: parseFloat(rowData['18H Rating'] || rowData['eighteen_hole_rating'] || '72.0'),
        eighteen_hole_slope: parseInt(rowData['18H Slope'] || rowData['eighteen_hole_slope'] || '113'),
        par_front: parseInt(rowData['Par Front'] || rowData['par_front'] || '36'),
        par_back: parseInt(rowData['Par Back'] || rowData['par_back'] || '36'),
        par_total: parseInt(rowData['Par Total'] || rowData['par_total'] || '72')
      };
      
      data.push(courseData);
    }
    
    return data;
    */
    
    throw new Error('Excel parsing requires xlsx package. Please install: npm install xlsx');
  }

  /**
   * Parse CSV data into DetailedCourseData objects
   * Handles both standard format and SAPS-specific format
   */
  parseCourseDataCSV(csvContent: string): DetailedCourseData[] {
    const lines = csvContent.trim().split('\n');
    const data: DetailedCourseData[] = [];

    // Check if this is the SAPS format (no headers, specific structure)
    if (this.isSAPSFormat(lines)) {
      return this.parseSAPSFormat(lines);
    }

    // Standard CSV format with headers
    const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
      
      if (values.length !== headers.length) {
        console.warn(`Skipping malformed row ${i + 1}: ${lines[i]}`);
        continue;
      }

      const row: any = {};
      headers.forEach((header, index) => {
        row[header] = values[index];
      });

      // Map CSV columns to our interface
      const rawCourseName = row.course_name || row.Course || row.course || row['Course ID'] || 'Unknown Course';
      const courseData: DetailedCourseData = {
        course_name: this.mapCourseName(rawCourseName),
        tee_name: row.tee_name || row.Tee || row.tee || row.tee_color || row.Color || row.color,
        front_nine_rating: parseFloat(row.front_nine_rating || row.front_rating || row.f9_rating || '0'),
        front_nine_slope: parseInt(row.front_nine_slope || row.front_slope || row.f9_slope || '113'),
        back_nine_rating: parseFloat(row.back_nine_rating || row.back_rating || row.b9_rating || '0'),
        back_nine_slope: parseInt(row.back_nine_slope || row.back_slope || row.b9_slope || '113'),
        eighteen_hole_rating: parseFloat(row.eighteen_hole_rating || row.rating || row.course_rating || '0'),
        eighteen_hole_slope: parseInt(row.eighteen_hole_slope || row.slope || row.course_slope || '113'),
        par_front: parseInt(row.par_front || row.front_par || row.f9_par || '36'),
        par_back: parseInt(row.par_back || row.back_par || row.b9_par || '36'),
        par_total: parseInt(row.par_total || row.total_par || row.par || '72')
      };

      data.push(courseData);
    }

    return data;
  }

  /**
   * Check if this is the SAPS-specific CSV format
   */
  private isSAPSFormat(lines: string[]): boolean {
    // Look for characteristic SAPS format patterns
    return lines.some(line => 
      line.includes('Great Blue') || 
      line.includes('Green Back') ||
      line.includes('Front Nine') ||
      line.includes('Back Nine')
    );
  }

  /**
   * Parse the SAPS-specific CSV format
   */
  private parseSAPSFormat(lines: string[]): DetailedCourseData[] {
    const data: DetailedCourseData[] = [];
    const courseData: { [key: string]: any } = {};

    for (const line of lines) {
      const values = line.split(',').map(v => v.trim().replace(/"/g, ''));
      
      // Skip empty lines or header-like lines
      if (values.length < 4 || !values[1] || !values[2] || !values[3]) {
        continue;
      }

      const courseName = this.mapCourseName(values[1]); // "Great Blue" or "Green Back"
      const nineType = values[2]; // "Front Nine" or "Back Nine"
      const teeName = values[3]; // "Blue Tees", "White Tees", etc.
      const rating = parseFloat(values[4]) || 0;
      const slope = parseInt(values[5]) || 113;

      // Extract tee color from tee name (e.g., "Blue Tees" -> "Blue")
      const teeColor = teeName.replace(/\s+Tees?$/i, '').trim();

      // Create unique key for course + tee combination
      const key = `${courseName}-${teeColor}`;

      if (!courseData[key]) {
        courseData[key] = {
          course_name: courseName,
          tee_name: teeColor,
          front_nine_rating: 0,
          front_nine_slope: 113,
          back_nine_rating: 0,
          back_nine_slope: 113,
          eighteen_hole_rating: 0,
          eighteen_hole_slope: 113,
          par_front: 36,
          par_back: 36,
          par_total: 72
        };
      }

      // Assign rating and slope based on nine type
      if (nineType.toLowerCase().includes('front')) {
        courseData[key].front_nine_rating = rating;
        courseData[key].front_nine_slope = slope;
      } else if (nineType.toLowerCase().includes('back')) {
        courseData[key].back_nine_rating = rating;
        courseData[key].back_nine_slope = slope;
      }
    }

    // Calculate 18-hole ratings and convert to array
    for (const key in courseData) {
      const course = courseData[key];
      
      // Calculate 18-hole rating as average of front and back
      course.eighteen_hole_rating = (course.front_nine_rating + course.back_nine_rating);
      
      // Calculate 18-hole slope as average of front and back
      course.eighteen_hole_slope = Math.round((course.front_nine_slope + course.back_nine_slope) / 2);
      
      data.push(course);
    }

    return data;
  }

  /**
   * Import detailed course data from CSV
   */
  async importCourseData(csvContent: string, overwriteExisting: boolean = false): Promise<CourseDataImportResult> {
    try {
      const courseData = this.parseCourseDataCSV(csvContent);
      
      if (courseData.length === 0) {
        return {
          success: false,
          message: 'No valid course data found in CSV',
          imported_records: 0,
          updated_records: 0,
          errors: ['CSV parsing resulted in no valid records']
        };
      }

      let importedCount = 0;
      let updatedCount = 0;
      const errors: string[] = [];

      for (const data of courseData) {
        try {
          // Get or create the course
          const courseId = await this.getCourseId(data.course_name);
          
          if (!courseId) {
            errors.push(`Failed to get/create course: ${data.course_name}`);
            continue;
          }

          // Create tee records: 18-hole base + separate front/back 9
          const teeRecords = [
            {
              name: data.tee_name, // e.g., "Blue" - 18-hole data
              nine_played: null,
              rating: data.eighteen_hole_rating,
              slope: data.eighteen_hole_slope,
              par: data.par_total
            },
            {
              name: `${data.tee_name}.front`,
              nine_played: 'front',
              rating: data.front_nine_rating,
              slope: data.front_nine_slope,
              par: data.par_front
            },
            {
              name: `${data.tee_name}.back`,
              nine_played: 'back',
              rating: data.back_nine_rating,
              slope: data.back_nine_slope,
              par: data.par_back
            }
          ];

          for (const teeRecord of teeRecords) {
            // Check if tee already exists
            const { data: existingTee, error: teeError } = await this.supabase
              .from('tees')
              .select('id')
              .eq('course_id', courseId)
              .eq('name', teeRecord.name)
              .single();

            if (teeError && teeError.code === 'PGRST116') {
              // Tee doesn't exist, create it
              const { error: insertError } = await this.supabase
                .from('tees')
                .insert({
                  course_id: courseId,
                  name: teeRecord.name,
                  color: data.tee_name,
                  slope: teeRecord.slope,
                  rating: teeRecord.rating,
                  // Store which nine this represents
                  nine_played: teeRecord.nine_played,
                  // Store 18-hole data for reference
                  front_nine_rating: data.front_nine_rating,
                  front_nine_slope: data.front_nine_slope,
                  back_nine_rating: data.back_nine_rating,
                  back_nine_slope: data.back_nine_slope,
                  par_front: data.par_front,
                  par_back: data.par_back,
                  par_total: data.par_total
                });

              if (insertError) {
                errors.push(`Failed to create tee ${teeRecord.name} for ${data.course_name}: ${insertError.message}`);
                continue;
              }
              importedCount++;
            } else if (teeError) {
              errors.push(`Error checking tee ${teeRecord.name}: ${teeError.message}`);
              continue;
            } else {
              // Tee exists, update it if overwrite is enabled
              if (overwriteExisting) {
                const { error: updateError } = await this.supabase
                  .from('tees')
                  .update({
                    color: data.tee_name,
                    slope: teeRecord.slope,
                    rating: teeRecord.rating,
                    nine_played: teeRecord.nine_played,
                    front_nine_rating: data.front_nine_rating,
                    front_nine_slope: data.front_nine_slope,
                    back_nine_rating: data.back_nine_rating,
                    back_nine_slope: data.back_nine_slope,
                    par_front: data.par_front,
                    par_back: data.par_back,
                    par_total: data.par_total,
                    updated_at: new Date().toISOString()
                  })
                  .eq('id', existingTee.id);

                if (updateError) {
                  errors.push(`Failed to update tee ${teeRecord.name} for ${data.course_name}: ${updateError.message}`);
                  continue;
                }
                updatedCount++;
              }
            }
          }
        } catch (error) {
          errors.push(`Unexpected error processing ${data.course_name} - ${data.tee_name}: ${error}`);
        }
      }

      return {
        success: errors.length === 0,
        message: `Import completed. ${importedCount} new records, ${updatedCount} updated records${errors.length > 0 ? `, ${errors.length} errors` : ''}`,
        imported_records: importedCount,
        updated_records: updatedCount,
        errors
      };

    } catch (error) {
      return {
        success: false,
        message: `Import failed: ${error}`,
        imported_records: 0,
        updated_records: 0,
        errors: [String(error)]
      };
    }
  }

  /**
   * Get detailed course data for handicap calculations
   */
  async getDetailedCourseData(courseId: string, teeId: string): Promise<{
    front_nine_rating: number;
    front_nine_slope: number;
    back_nine_rating: number;
    back_nine_slope: number;
    eighteen_hole_rating: number;
    eighteen_hole_slope: number;
  } | null> {
    try {
      const { data, error } = await this.supabase
        .from('tees')
        .select('front_nine_rating, front_nine_slope, back_nine_rating, back_nine_slope, rating, slope')
        .eq('id', teeId)
        .eq('course_id', courseId)
        .single() as any;

      if (error) {
        console.error('Error fetching detailed course data:', error);
        return null;
      }

      return {
        front_nine_rating: data.front_nine_rating,
        front_nine_slope: data.front_nine_slope,
        back_nine_rating: data.back_nine_rating,
        back_nine_slope: data.back_nine_slope,
        eighteen_hole_rating: data.rating,
        eighteen_hole_slope: data.slope
      };
    } catch (error) {
      console.error('Unexpected error fetching course data:', error);
      return null;
    }
  }

  /**
   * Calculate course handicap for 9-hole play
   */
  calculateNineHoleCourseHandicap(
    playerIndex: number,
    nineHoleSlope: number,
    nineHoleRating: number,
    ninePlayed: 'front' | 'back'
  ): number {
    // USGA formula for 9-hole course handicap
    // Course Handicap = (Handicap Index × Slope Rating ÷ 113) + (Course Rating - Par)
    // For 9-hole, we use the specific 9-hole slope and rating
    
    const courseHandicap = Math.round((playerIndex * nineHoleSlope) / 113);
    return Math.max(0, courseHandicap); // Ensure non-negative
  }

  /**
   * Get appropriate slope and rating for a player's 9-hole round
   */
  async getNineHoleRatingData(
    courseId: string, 
    teeId: string, 
    ninePlayed: 'front' | 'back'
  ): Promise<{ slope: number; rating: number } | null> {
    const detailedData = await this.getDetailedCourseData(courseId, teeId);
    
    if (!detailedData) {
      return null;
    }

    if (ninePlayed === 'front') {
      return {
        slope: detailedData.front_nine_slope,
        rating: detailedData.front_nine_rating
      };
    } else {
      return {
        slope: detailedData.back_nine_slope,
        rating: detailedData.back_nine_rating
      };
    }
  }
}
