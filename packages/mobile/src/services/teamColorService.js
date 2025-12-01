/**
 * Team Color Service
 * Fetches team colors from the database via RPC
 */

import { supabase } from '../config/supabase';
import { Colors } from '../styles/CommonStyles';

// Default team colors (fallback if no custom colors set)
const DEFAULT_TEAM_COLORS = {
  home: {
    primary: Colors.teamHome,
    light: Colors.teamHomeLight,
  },
  away: {
    primary: Colors.teamAway,
    light: Colors.teamAwayLight,
  },
};

/**
 * Fetch team colors for a session match
 * @param {string} sessionMatchId - The session match ID
 * @returns {Promise<{ home: { id: string, name: string, primary: string, light: string }, away: { id: string, name: string, primary: string, light: string } }>}
 */
export async function getTeamColors(sessionMatchId) {
  try {
    const { data, error } = await supabase.rpc('get_session_match_team_colors', {
      p_session_match_id: sessionMatchId,
    });

    if (error) {
      console.warn('Failed to fetch team colors, using defaults:', error.message);
      return DEFAULT_TEAM_COLORS;
    }

    // RPC returns an array with one row
    const row = Array.isArray(data) ? data[0] : data;
    
    if (!row) {
      return DEFAULT_TEAM_COLORS;
    }

    // Parse response and generate light variants
    return {
      home: {
        id: row.home_team_id,
        name: row.home_team_name,
        primary: row.home_team_color || DEFAULT_TEAM_COLORS.home.primary,
        light: lightenColor(row.home_team_color) || DEFAULT_TEAM_COLORS.home.light,
      },
      away: {
        id: row.away_team_id,
        name: row.away_team_name,
        primary: row.away_team_color || DEFAULT_TEAM_COLORS.away.primary,
        light: lightenColor(row.away_team_color) || DEFAULT_TEAM_COLORS.away.light,
      },
    };
  } catch (err) {
    console.error('Error fetching team colors:', err);
    return DEFAULT_TEAM_COLORS;
  }
}

/**
 * Generate a lighter version of a hex color
 * @param {string} hex - Hex color string (e.g., '#1976D2')
 * @param {number} percent - How much to lighten (0-100), default 80
 * @returns {string|null} - Lightened hex color or null if invalid input
 */
export function lightenColor(hex, percent = 80) {
  if (!hex || typeof hex !== 'string') return null;
  
  // Remove # if present
  hex = hex.replace(/^#/, '');
  
  if (hex.length !== 6) return null;
  
  // Parse RGB
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  
  if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
  
  // Lighten by mixing with white
  const factor = percent / 100;
  const newR = Math.round(r + (255 - r) * factor);
  const newG = Math.round(g + (255 - g) * factor);
  const newB = Math.round(b + (255 - b) * factor);
  
  // Convert back to hex
  return `#${newR.toString(16).padStart(2, '0')}${newG.toString(16).padStart(2, '0')}${newB.toString(16).padStart(2, '0')}`;
}

/**
 * Get default team colors (no database call)
 * @returns {{ home: { primary: string, light: string }, away: { primary: string, light: string } }}
 */
export function getDefaultTeamColors() {
  return DEFAULT_TEAM_COLORS;
}

export default {
  getTeamColors,
  getDefaultTeamColors,
  lightenColor,
};
