import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys for AsyncStorage
const PENDING_SCORES_KEY_PREFIX = 'pending_scores_';
const MATCH_DATA_KEY_PREFIX = 'match_data_';
const PLAYER_DATA_KEY_PREFIX = 'player_data_';

// Pending Score interface
export interface PendingScore {
  player_id: string;
  hole_number: number;
  gross_score: number;
  opponent_id: string;
  match_id: string;
  timestamp: number;
}

// Save pending scores to AsyncStorage
export const savePendingScores = async (matchId: string, scores: PendingScore[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      `${PENDING_SCORES_KEY_PREFIX}${matchId}`, 
      JSON.stringify(scores)
    );
  } catch (error) {
    console.error('Error saving pending scores:', error);
    throw error;
  }
};

// Load pending scores from AsyncStorage
export const loadPendingScores = async (matchId: string): Promise<PendingScore[]> => {
  try {
    const savedScores = await AsyncStorage.getItem(`${PENDING_SCORES_KEY_PREFIX}${matchId}`);
    return savedScores ? JSON.parse(savedScores) : [];
  } catch (error) {
    console.error('Error loading pending scores:', error);
    return [];
  }
};

// Remove pending scores from AsyncStorage
export const removePendingScores = async (matchId: string): Promise<void> => {
  try {
    await AsyncStorage.removeItem(`${PENDING_SCORES_KEY_PREFIX}${matchId}`);
  } catch (error) {
    console.error('Error removing pending scores:', error);
    throw error;
  }
};

// Save match data for offline access
export const saveMatchData = async (matchId: string, data: any): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      `${MATCH_DATA_KEY_PREFIX}${matchId}`, 
      JSON.stringify({
        data,
        timestamp: Date.now()
      })
    );
  } catch (error) {
    console.error('Error saving match data:', error);
    throw error;
  }
};

// Load match data from offline storage
export const loadMatchData = async (matchId: string): Promise<any> => {
  try {
    const savedData = await AsyncStorage.getItem(`${MATCH_DATA_KEY_PREFIX}${matchId}`);
    return savedData ? JSON.parse(savedData).data : null;
  } catch (error) {
    console.error('Error loading match data:', error);
    return null;
  }
};

// Save player data for offline access
export const savePlayerData = async (playerId: string, data: any): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      `${PLAYER_DATA_KEY_PREFIX}${playerId}`, 
      JSON.stringify({
        data,
        timestamp: Date.now()
      })
    );
  } catch (error) {
    console.error('Error saving player data:', error);
    throw error;
  }
};

// Load player data from offline storage
export const loadPlayerData = async (playerId: string): Promise<any> => {
  try {
    const savedData = await AsyncStorage.getItem(`${PLAYER_DATA_KEY_PREFIX}${playerId}`);
    return savedData ? JSON.parse(savedData).data : null;
  } catch (error) {
    console.error('Error loading player data:', error);
    return null;
  }
};

// Check if there are any pending scores to sync
export const hasPendingScores = async (): Promise<boolean> => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    return keys.some(key => key.startsWith(PENDING_SCORES_KEY_PREFIX));
  } catch (error) {
    console.error('Error checking pending scores:', error);
    return false;
  }
};

// Get all pending scores for syncing
export const getAllPendingScores = async (): Promise<PendingScore[]> => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const pendingScoreKeys = keys.filter(key => key.startsWith(PENDING_SCORES_KEY_PREFIX));
    
    let allScores: PendingScore[] = [];
    
    for (const key of pendingScoreKeys) {
      const scores = await loadPendingScores(key.replace(PENDING_SCORES_KEY_PREFIX, ''));
      allScores = [...allScores, ...scores];
    }
    
    return allScores;
  } catch (error) {
    console.error('Error getting all pending scores:', error);
    return [];
  }
};
