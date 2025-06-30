import { useCallback, useEffect, useState } from 'react';
import { getMobileService } from './useMobileService';
import { CacheService } from '../services/cacheService';

/**
 * Determines if a player gets a stroke on a specific hole based on full handicap
 * This is used for Tournament Mode scoring
 * 
 * @param playerHandicap Player's handicap for the course
 * @param holeStrokeIndex The stroke index of the hole (1-18)
 * @returns boolean indicating if player gets a stroke on this hole
 */
export function playerGetsFullHandicapStroke(playerHandicap: number, holeStrokeIndex: number): boolean {
  // In Tournament Mode, player gets full handicap strokes
  // For a 9-hole course with 18-hole stroke indices:
  // If handicap is 9, they get 1 stroke on every hole
  // If handicap is 10, they get 2 strokes on the #1 stroke index and 1 on all others
  if (playerHandicap <= 0) return false;
  
  // Calculate how many strokes the player gets on this hole
  // First determine how many full rounds of strokes
  const fullRounds = Math.floor(playerHandicap / 18);
  // Then add an extra stroke if the hole's stroke index is low enough
  const extraStroke = holeStrokeIndex <= (playerHandicap % 18) ? 1 : 0;
  
  // Player gets at least one stroke if they have a handicap
  return (fullRounds > 0 || extraStroke > 0);
}

/**
 * Hook for using Tournament Mode scoring functionality
 * Provides scoring helpers and data for Tournament Mode
 */
export function useTournamentMode() {
  const [tournamentMode, setTournamentMode] = useState<boolean>(false);
  const [cachedPreference, setCachedPreference] = useState<boolean | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Load cached preference
  useEffect(() => {
    async function loadPreference() {
      try {
        const cached = await CacheService.get('tournament_mode_preference');
        if (cached !== null) {
          setTournamentMode(Boolean(cached));
          setCachedPreference(Boolean(cached));
        }
      } catch (err) {
        console.error('Error loading tournament mode preference:', err);
      } finally {
        setLoading(false);
      }
    }
    
    loadPreference();
  }, []);
  
  // Toggle tournament mode
  const toggleTournamentMode = useCallback(async () => {
    const newValue = !tournamentMode;
    setTournamentMode(newValue);
    
    // Cache the preference
    try {
      await CacheService.set('tournament_mode_preference', newValue, 365 * 24 * 60 * 60 * 1000); // Cache for 1 year
      setCachedPreference(newValue);
    } catch (err) {
      console.error('Error saving tournament mode preference:', err);
    }
  }, [tournamentMode]);
  
  /**
   * Calculate player strokes for scoring
   * Will use either differential handicap (Match Play) or full handicap (Tournament Mode)
   */
  const calculatePlayerStrokes = useCallback((playerHandicap: number, holeStrokeIndex: number, opponentHandicap?: number) => {
    if (tournamentMode || !opponentHandicap) {
      // Tournament Mode: use full handicap strokes
      return playerGetsFullHandicapStroke(playerHandicap, holeStrokeIndex) ? 1 : 0;
    } else {
      // Match Play: use handicap differential
      const handicapDiff = playerHandicap - opponentHandicap;
      if (handicapDiff <= 0) return 0;
      
      // For match play, we use differential handicap
      // Only give strokes on holes with stroke index <= the difference in handicaps
      return holeStrokeIndex <= handicapDiff ? 1 : 0;
    }
  }, [tournamentMode]);
  
  return {
    tournamentMode,
    toggleTournamentMode,
    calculatePlayerStrokes,
    cachedPreference,
    loading
  };
}
