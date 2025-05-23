export interface Course {
  id: string;
  name: string; // Blue or Green at Heron Lakes
  holes: Hole[];
  created_at?: string;
  updated_at?: string;
}

export interface Hole {
  id: string;
  courseId: string;
  holeNumber: number;
  par: number;
  strokeIndex: number; // Used for handicap calculations
  created_at?: string;
  updated_at?: string;
}

export interface Tee {
  id: string;
  courseId: string;
  name: string; // e.g., Blue, White, Red
  slope: number;
  rating: number;
  created_at?: string;
  updated_at?: string;
}

export interface TeeDistance {
  id: string;
  teeId: string;
  holeId: string;
  distance: number;
  created_at?: string;
  updated_at?: string;
}
