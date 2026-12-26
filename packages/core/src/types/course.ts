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
  city: string | null;

  /** State or province where the course is located */
  state: string | null;

  /** Country where the course is located */
  country: string | null;

  /** Course location (used by the greens import and the GPS course list) */
  latitude?: number | null;
  longitude?: number | null;

  /** Timestamp when the record was created */
  created_at: string | null;

  /** Timestamp when the record was last updated */
  updated_at: string | null;
  
  /** Street address - backward compatibility field */
  address?: string;
  
  /** Zip/postal code - backward compatibility field */
  zip?: string;
  
  /** Contact phone number - backward compatibility field */
  phone?: string;
  
  /** Website URL - backward compatibility field */
  website?: string;
  
  /** Slope rating - backward compatibility field */
  slope_rating?: number;
  
  /** Course rating - backward compatibility field */
  course_rating?: number;
  
  /** Location data - backward compatibility field */
  location?: string | Record<string, any>;
  
  /** Contact information - backward compatibility field */
  contact?: string | Record<string, any>;
  
  /** Additional metadata - backward compatibility field */
  metadata?: Record<string, any> | null;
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

  /** Stroke index for handicap purposes */
  stroke_index: number;

  /** Foreign key to courses table */
  course_id: string;

  /** Foreign key to tees table (optional) */
  tee_id?: string | null;

  /** Timestamp when the record was created */
  created_at?: string | null;

  /** Timestamp when the record was last updated */
  updated_at?: string | null;
}

/**
 * Represents a tee box for a course
 * Maps to the 'tees' table in the database
 */
export interface Tee {
  /** Unique identifier for the tee */
  id: string;

  /** Name of the tee (e.g., 'Championship', 'Men's', 'Ladies') */
  name: string;

  /** Slope rating for this tee */
  slope: number;

  /** Course rating for this tee */
  rating: number;

  /** Foreign key to courses table */
  course_id: string;

  /** Timestamp when the record was created */
  created_at?: string | null;

  /** Timestamp when the record was last updated */
  updated_at?: string | null;
  
  /** Optional color field for backward compatibility */
  color?: string;
  
  /** Optional description field for backward compatibility */
  description?: string;
  
  /** Optional yardage field for backward compatibility */
  yardage?: number;
  
  /** Optional default flag for backward compatibility */
  is_default?: boolean;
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
