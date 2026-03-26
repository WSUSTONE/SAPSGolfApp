import {TestDataOperationResult} from './types';

/**
 * Gets a random element from an array
 */
export function getRandomElement<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * Generates a random integer between min (inclusive) and max (inclusive)
 */
export function getRandomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Shuffles an array in place using Fisher-Yates algorithm
 */
export function shuffleArray<T>(array: T[]): T[] {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
}


export function _simulateHoleScore(handicapIndex: number, holePar: number): number {
    // ... (rest of the code remains the same)
    let deviation = 0;
    const rand = Math.random();

    if (handicapIndex <= 5) { // Low handicap
        if (rand < 0.15) deviation = -1; // 15% Birdie
        else if (rand < 0.75) deviation = 0;  // 60% Par
        else if (rand < 0.95) deviation = 1;  // 20% Bogey
        else deviation = 2;                   // 5% Double
    } else if (handicapIndex <= 15) { // Mid handicap
        if (rand < 0.05) deviation = -1; // 5% Birdie
        else if (rand < 0.30) deviation = 0;  // 25% Par
        else if (rand < 0.80) deviation = 1;  // 50% Bogey
        else if (rand < 0.95) deviation = 2;  // 15% Double
        else deviation = 3;                   // 5% Triple
    } else { // High handicap
        if (rand < 0.25) deviation = 1;  // 25% Bogey
        else if (rand < 0.75) deviation = 2;  // 50% Double
        else if (rand < 0.95) deviation = 3;  // 20% Triple
        else deviation = 4;                   // 5% Quad
    }

    const score = holePar + deviation;
    return Math.min(score, holePar + 5);
}
/**
 * Creates a success result object
 */
export function createSuccessResult<T>(data: T, message: string = 'Operation completed successfully'): TestDataOperationResult<T> {
  return {
    success: true,
    data,
    message,
    error: null
  };
}

/**
 * Creates an error result object
 */
export function createErrorResult<T = null>(
  error: Error | string, 
  message: string = 'Operation failed'
): TestDataOperationResult<T> {
  return {
    data: null,
    error: typeof error === 'string' ? new Error(error) : error,
    success: false,
    message
  };
}
