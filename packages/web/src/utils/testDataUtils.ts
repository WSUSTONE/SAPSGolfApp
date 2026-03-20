import { useSupabase } from '../contexts/SupabaseContext';

// Helper function to create a timeout for async operations
export const withTimeout = async <T>(
  asyncOperation: () => Promise<T>, 
  timeoutMs: number, 
  errorMessage: string
): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
  });
  
  try {
    return await Promise.race([asyncOperation(), timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

// Random data generation helpers
export const randomIndex = (min: number, max: number): number => {
  return Math.floor(Math.random() * (max - min) + min);
};

export const randomPhone = (): string => {
  return `${randomIndex(100, 999)}-${randomIndex(100, 999)}-${randomIndex(1000, 9999)}`;
};

export const randomBirthDate = (): string => {
  const year = randomIndex(1950, 2000);
  const month = randomIndex(1, 13);
  const day = randomIndex(1, 29); // Simplify to avoid month/day validation
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
};

export const randomYearJoined = (): number => {
  const currentYear = new Date().getFullYear();
  return randomIndex(currentYear - 30, currentYear + 1);
};

// Function to determine the appropriate tee for a player based on position
// Positions 1-3 use BLUE tees, positions 4-6 use WHITE tees
export const determinePlayerTee = async (position: number) => {
  // For testing purposes, use BLUE for positions 1-3 and WHITE for positions 4-6
  const teeName = position <= 3 ? 'BLUE' : 'WHITE';
  
  // Try to find the tee in the database
  const { data: tees, error } = await useSupabase()
    .from('tees')
    .select('*')
    .ilike('name', teeName)
    .limit(1);
  
  if (error) {
    console.error('Error fetching tees:', error);
    // Fallback to a default tee if there's an error
    return { id: '1', name: teeName };
  }
  
  if (!tees || tees.length === 0) {
    console.warn(`Tee ${teeName} not found in database, using default`);
    return { id: '1', name: teeName };
  }
  
  return tees[0];
};
