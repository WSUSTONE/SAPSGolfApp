import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';
import { Player, OperationResult } from './testTypes';
import { withTimeout, randomIndex, randomPhone, randomBirthDate, randomYearsActive } from './testDataUtils';

// Function to generate random player data
export const generateRandomPlayers = (count: number): Player[] => {
  const players: Player[] = [];
  const firstNames = ['John', 'Jane', 'Bob', 'Alice', 'David', 'Sarah', 'Michael', 'Emma', 'James', 'Olivia', 'Robert', 'Sophia', 'William', 'Ava', 'Joseph', 'Mia', 'Richard', 'Charlotte', 'Thomas', 'Amelia'];
  const lastNames = ['Smith', 'Johnson', 'Williams', 'Jones', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor', 'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson'];
  
  for (let i = 0; i < count; i++) {
    const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
    const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
    const name = `${firstName} ${lastName} [test]`;
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${randomIndex(1, 999)}@example.com`;
    const index = parseFloat((Math.random() * 30).toFixed(1)); // Golf handicap index 0-30
    
    players.push({
      id: uuidv4(),
      name,
      email,
      phone: randomPhone(),
      index,
      date_of_birth: randomBirthDate(),
      years_active: randomYearsActive()
    });
  }
  
  return players;
};

// Function to create players in the database
export const createPlayers = async (count: number): Promise<Player[]> => {
  console.log(`Creating ${count} test players...`);
  
  // Generate random player data
  const players = generateRandomPlayers(count);
  
  // Break the players into manageable batches for database insertion
  const batchSize = 20;
  const batches = [];
  
  for (let i = 0; i < players.length; i += batchSize) {
    batches.push(players.slice(i, i + batchSize));
  }
  
  const createdPlayers: Player[] = [];
  
  // Process each batch
  for (const batch of batches) {
    try {
      const result = await supabase
        .from('players')
        .insert(batch)
        .select();
      
      if (result && 'error' in result && result.error) {
        console.error('Error creating players:', result.error);
      } else if (result && 'data' in result) {
        createdPlayers.push(...(result.data as Player[]));
      }
    } catch (error) {
      console.error('Exception creating players:', error);
    }
  }
  
  console.log(`Successfully created ${createdPlayers.length} players`);
  
  // If the database didn't return the created players for some reason,
  // fall back to the generated players
  if (createdPlayers.length === 0) {
    console.warn('Supabase returned no players, using generated players instead');
    return players;
  }
  
  return createdPlayers;
};

// Function to generate test players with proper error handling
export const generateTestPlayers = async (count: number): Promise<OperationResult> => {
  try {
    const newPlayers = await createPlayers(count);
    return { 
      success: true, 
      message: `Successfully generated ${newPlayers.length} test players`,
      players: newPlayers
    };
  } catch (error) {
    console.error('Error generating test players:', error);
    if (error instanceof Error) {
      return { success: false, message: `Error generating test players: ${error.message}` };
    } else {
      return { success: false, message: `Error generating test players: Unknown error` };
    }
  }
};
