import { parseDateLocal } from '@saps-golf/core';

export interface SessionProjection {
  dayNumber: number;
  sessionNumber: number;
  sessionName: string;
  matchFormat: string;
  multiplier: number;
  courseId: string;
  courseName: string;
  slope: number;
  rating: number | null;
  par: number;
}

export const formatDate = (dateString: string): string => {
  const date = parseDateLocal(dateString);
  if (!date) return dateString;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export const formatTeeTime = (time: string | null | undefined): string => {
  if (!time) return 'TBD';
  try {
    const [hours, minutes] = time.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
  } catch {
    return String(time);
  }
};

export const getStatusLabel = (status: string): string => {
  switch (status) {
    case 'scheduled': return 'Scheduled';
    case 'in_progress': return 'In Progress';
    case 'completed': return 'Completed';
    default: return status;
  }
};

export const getStatusChipColor = (status: string): 'warning' | 'primary' | 'success' | 'default' => {
  switch (status) {
    case 'scheduled': return 'warning';
    case 'in_progress': return 'primary';
    case 'completed': return 'success';
    default: return 'default';
  }
};
