/**
 * Represents a golf course in the system.
 * Maps to the 'courses' table in the database.
 */
export interface Course {
  /** Unique identifier for the course */
  id: string;

  /** Name of the course (e.g., 'Blue Course' or 'Green Course') */
  name: string;

  /** City where the course is located */
  city?: string;

  /** State or province where the course is located */
  state?: string;

  /** Country where the course is located */
  country?: string;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;

  /** Additional properties that might be added by the application */
  [key: string]: any;
}

/**
 * Represents hole data for a course
 * Maps to the 'course_data' table in the database
 */
export interface CourseHole {
  /** Unique identifier */
  id: string;

  /** Course name (references courses.name) */
  course: string;

  /** Hole number (1-18) */
  hole_number: number;

  /** Par for the hole */
  par: number;

  /** Yardage for the hole */
  yardage: number;

  /** Stroke index for the hole */
  stroke_index: number;

  /** Reference to the course (foreign key) */
  course_id?: string;

  /** Reference to the tee (foreign key) */
  tee_id?: string;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;
}

/**
 * Represents a tee box for a course
 */
export interface Tee {
  /** Unique identifier */
  id: string;

  /** Name of the tee box (e.g., 'Blue', 'White', 'Red') */
  name: string;

  /** Color of the tee box */
  color: string;

  /** Course slope rating from this tee */
  slope: number;

  /** Course rating from this tee */
  rating: number;

  /** Total yardage from this tee */
  yardage: number;

  /** Whether this is the default tee for the course */
  is_default: boolean;

  /** Reference to the course this tee belongs to */
  course_id: string;

  /** Optional description of the tee box */
  description?: string;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;
}

/**
 * Represents a hole on a golf course
 */
export interface Hole {
  /** Unique identifier for the hole */
  id: string;

  /** ID of the course this hole belongs to */
  course_id: string;

  /** Hole number (1-18) */
  hole_number: number;

  /** Par for the hole (typically 3, 4, or 5) */
  par: number;

  /** Stroke index (1-18) used for handicap calculations */
  stroke_index: number;

  /** Optional yardage from the standard tee */
  yardage?: number;

  /** Optional handicap for the hole */
  handicap?: number;

  /** Optional description or notes about the hole */
  description?: string;

  /** URL or path to the hole layout/image */
  image_url?: string;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;

  // Relations (joined from database)
  tee_distances?: TeeDistance[];
}

/**
 * Represents a tee box on a golf course
 */
export interface Tee {
  /** Unique identifier for the tee */
  id: string;

  /** ID of the course this tee belongs to */
  course_id: string;

  /** Name of the tee (e.g., 'Blue', 'White', 'Red') */
  name: string;

  /** Course rating for this tee */
  rating: number;

  /** Slope rating for this tee */
  slope: number;

  /** Total yardage from this tee */
  yardage: number;

  /** Whether this is the default/standard tee for the course */
  is_default: boolean;

  /** Optional description or notes about the tee */
  description?: string;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;

  // Relations (joined from database)
  distances?: TeeDistance[];
}

/**
 * Represents the distance from a specific tee to a specific hole
 */
export interface TeeDistance {
  /** Unique identifier for the tee distance */
  id: string;

  /** ID of the tee */
  tee_id: string;

  /** ID of the hole */
  hole_id: string;

  /** Distance in yards from this tee to the hole */
  distance: number;

  /** Timestamp when the record was created */
  created_at?: string;

  /** Timestamp when the record was last updated */
  updated_at?: string;

  // Relations (joined from database)
  tee?: Tee;
  hole?: Hole;
}

/**
 * Simplified representation of a course hole
 * Used primarily for displaying hole information in tournament scorecards
 */
export interface CourseHole {
  /** Hole number (1-18) */
  hole_number: number;

  /** Par for the hole (typically 3, 4, or 5) */
  par: number;

  /** Stroke index (1-18) used for handicap calculations */
  stroke_index: number;
}
