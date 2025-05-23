/**
 * generateTestData.ts
 * 
 * This file serves as a backward-compatible entry point for the test data generation system.
 * We've refactored the original monolithic code into several smaller, more focused files:
 * - testTypes.ts: Type definitions
 * - testDataUtils.ts: Utility functions
 * - playerManagement.ts: Player-related functions
 * - teamManagement.ts: Team-related functions
 * - matchManagement.ts: Match-related functions
 * 
 * This file provides legacy wrappers to maintain backward compatibility with existing code.
 */

// Import from supabase client
import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';
import { generateRoundRobinSchedule } from './scheduleGenerator';

// Import from testTypes
import type { Player } from './testTypes';
import type { Team } from './testTypes';
import type { Season } from './testTypes';
import type { Match } from './testTypes';
import type { TeamPlayer } from './testTypes';
import type { OperationResult } from './testTypes';

// Import utility functions
import { withTimeout, determinePlayerTee } from './testDataUtils';

// Import player management functions
import { 
  generateRandomPlayers as generatePlayersModule, 
  createPlayers as createPlayersModule, 
  generateTestPlayers as generateTestPlayersModule 
} from './playerManagement';

// Import team management functions
import { 
  createSeason as createSeasonModule, 
  createTeams as createTeamsModule, 
  createTeamsOnly as createTeamsOnlyModule,
  assignPlayersToTeams as assignPlayersToTeamsModule, 
  assignPlayersToExistingTeams as assignPlayersToExistingTeamsModule 
} from './teamManagement';

// Import match management functions
import { 
  createMatches as createMatchesModule, 
  simulateMatchResults as simulateMatchResultsModule 
} from './matchManagement';

/**
 * Legacy wrapper functions that maintain backward compatibility
 * while delegating to the new modular implementations
 */

// Legacy wrapper for generateTeams
export const generateTeams = async (teamCount: number, _unused: boolean = false, seasonId?: string): Promise<OperationResult> => {
  console.log(`Legacy generateTeams called with teamCount=${teamCount}, seasonId=${seasonId || 'not provided'}`);
  try {
    if (!seasonId) {
      throw new Error('Season ID is required. Please select a season first.');
    }
    
    // Get the existing season
    const { data: season, error } = await supabase
      .from('seasons')
      .select('*')
      .eq('id', seasonId)
      .single();
      
    if (error) throw new Error(`Failed to find season with ID ${seasonId}: ${error.message}`);
    if (!season) throw new Error(`Season with ID ${seasonId} not found`);
    
    console.log(`Using existing season: ${season.name} (ID: ${season.id})`);

    // Generate teams
    const teams = await createTeamsModule(season.id, teamCount);
    console.log(`Created ${teams.length} teams`);

    // Note: Auto-generate players functionality has been removed
    // Users should generate players separately using the generateTestPlayers function

    // Create matches based on teams
    const matches = await createMatchesModule(season, teams);
    console.log(`Created ${matches.length} matches`);

    return { 
      success: true, 
      message: `Generated ${teamCount} teams successfully. Use 'Generate Players' and assign them manually.`,
      data: { season, teams }
    };
  } catch (error) {
    console.error('Error in generateTeams:', error);
    return { 
      success: false, 
      message: `Error generating teams: ${error instanceof Error ? error.message : String(error)}`,
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
};

// Legacy wrapper for createSeason
export const createSeason = async (): Promise<Season> => {
  return await createSeasonModule();
};

// Legacy wrapper for createTeams
export const createTeams = async (seasonId: string, count: number): Promise<Team[]> => {
  return await createTeamsModule(seasonId, count);
};

// Legacy wrapper for createTeamsOnly
export const createTeamsOnly = async (teamCount: number, seasonId: string): Promise<OperationResult> => {
  if (!seasonId) {
    throw new Error('Season ID is required. Please select a season first.');
  }
  return await createTeamsOnlyModule(teamCount, seasonId);
};

// Legacy wrapper for assignPlayersToTeams
export const assignPlayersToTeams = async (
  teams: Team[], 
  players: Player[], 
  playersPerTeam: number | number[]
): Promise<TeamPlayer[]> => {
  return await assignPlayersToTeamsModule(teams, players, playersPerTeam);
};

// Legacy wrapper for assignPlayersToExistingTeams
export const assignPlayersToExistingTeams = async (
  seasonId: string, 
  autoGenerate: boolean = false
): Promise<OperationResult> => {
  return await assignPlayersToExistingTeamsModule(seasonId, autoGenerate);
};

// Legacy wrapper for generateRandomPlayers
export const generateRandomPlayers = (count: number): Player[] => {
  return generatePlayersModule(count);
};

// Legacy wrapper for createPlayers
export const createPlayers = async (count: number): Promise<Player[]> => {
  return await createPlayersModule(count);
};

// Legacy wrapper for generateTestPlayers
export const generateTestPlayers = async (count: number): Promise<OperationResult> => {
  return await generateTestPlayersModule(count);
};

// Legacy wrapper for simulateMatchResults
export const simulateMatchResults = async (weekNumber?: number): Promise<OperationResult> => {
  return await simulateMatchResultsModule(weekNumber);
};

// Legacy function for backward compatibility
export const generateTestData = async (seasonId: string): Promise<OperationResult> => {
  console.log('Starting legacy test data generation...');
  try {
    if (!seasonId) {
      throw new Error('Season ID is required. Please select a season first.');
    }
    
    // Get the existing season
    const { data: season, error: seasonError } = await supabase
      .from('seasons')
      .select('*')
      .eq('id', seasonId)
      .single();
      
    if (seasonError) throw new Error(`Failed to find season with ID ${seasonId}: ${seasonError.message}`);
    if (!season) throw new Error(`Season with ID ${seasonId} not found`);
    
    console.log(`Using existing season: ${season.name} (ID: ${season.id})`);
    
    // Create 6 teams
    const teams = await createTeams(season.id, 6);
    console.log(`Created ${teams.length} teams`);
    
    // Generate and create 36 players (6 per team)
    const players = generateRandomPlayers(36);
    const createdPlayers = await createPlayers(36);
    console.log(`Created ${createdPlayers.length} players`);
    
    // Assign players to teams (6 players per team)
    await assignPlayersToTeams(teams, createdPlayers, 6);
    console.log('Assigned players to teams');
    
    // Generate matches for the season
    const matches = await createMatchesModule(season, teams);
    console.log(`Created ${matches.length} matches`);
    
    console.log('Test data generation completed successfully!');
    return { success: true, message: 'Test data generated successfully' };
  } catch (error) {
    console.error('Error generating test data:', error);
    return { 
      success: false, 
      message: `Error generating test data: ${error instanceof Error ? error.message : String(error)}`,
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
};

// Re-export the types and utility functions
export type { Player, Team, Season, Match, TeamPlayer, OperationResult } from './testTypes';
export { determinePlayerTee };
