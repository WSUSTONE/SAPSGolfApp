import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { Draft, DraftPick, DraftState, SeasonPlayer, AvailableDraftPlayer } from '../types/draft';

export class DraftService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Activate/deactivate players for the current season using RPC
   * Since only one season can be active at a time, this updates the players.is_active column
   */
  async setActivePlayers(playerIds: string[]): Promise<{ success: boolean; activated_count?: number; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('set_active_players' as any, {
        p_player_ids: playerIds
      });

      if (error) throw error;

      const result = data as { success: boolean; activated_count?: number; error?: string };
      return result;
    } catch (error: any) {
      console.error('Error setting active players:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get all active players
   */
  async getActivePlayers(): Promise<{
    success: boolean;
    data?: Array<{ id: string; name: string; handicap_index: number; is_active: boolean }>;
    error?: string;
  }> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .select('id, name, index, is_active')
        .eq('is_active', true)
        .order('index', { ascending: true });

      if (error) throw error;

      return { success: true, data: data as any };
    } catch (error: any) {
      console.error('Error fetching active players:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get all players with their active status
   */
  async getAllPlayers(): Promise<{
    success: boolean;
    data?: Array<{ id: string; name: string; index: number; is_active: boolean }>;
    error?: string;
  }> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .select('id, name, index, is_active')
        .order('index', { ascending: true });

      if (error) throw error;

      return { success: true, data: data as any };
    } catch (error: any) {
      console.error('Error fetching all players:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule a draft for a specific time
   */
  async scheduleDraft(
    seasonId: string,
    teamCount: 8 | 12 | 16 | 18,
    draftDate: Date
  ): Promise<{ success: boolean; draft_id?: string; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('schedule_draft' as any, {
        p_season_id: seasonId,
        p_team_count: teamCount,
        p_draft_date: draftDate.toISOString()
      });

      if (error) throw error;

      const result = data as { success: boolean; draft_id?: string; error?: string };
      return result;
    } catch (error: any) {
      console.error('Error scheduling draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule a draft with a pre-built defending champion team.
   * The 6 champion players are pre-assigned; remaining teams draft normally.
   */
  async scheduleDraftWithChampion(
    seasonId: string,
    teamCount: 8 | 12 | 16 | 18,
    draftDate: Date,
    championPlayers: Array<{ position_bucket: number; player_id: string }>
  ): Promise<{ success: boolean; draft_id?: string; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('schedule_draft_with_champion' as any, {
        p_season_id: seasonId,
        p_team_count: teamCount,
        p_draft_date: draftDate.toISOString(),
        p_champion_players: championPlayers
      });

      if (error) throw error;

      const result = data as { success: boolean; draft_id?: string; error?: string };
      return result;
    } catch (error: any) {
      console.error('Error scheduling draft with champion:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Randomize team order for a season
   */
  async randomizeTeamOrder(
    seasonId: string
  ): Promise<{ success: boolean; error?: string; team_count?: number }> {
    try {
      const { data, error } = await this.supabase.rpc('randomize_team_order' as any, {
        p_season_id: seasonId
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string; team_count?: number };
      return result;
    } catch (error: any) {
      console.error('Error randomizing team order:', error);
      return { success: false, error: error.message };
    }
  }
  async initializeDraft(
    seasonId: string,
    teamCount: 8 | 12 | 16 | 18
  ): Promise<{ success: boolean; draft_id?: string; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('initialize_draft' as any, {
        p_season_id: seasonId,
        p_team_count: teamCount
      });

      if (error) throw error;

      const result = data as { success: boolean; draft_id?: string; error?: string };
      return result;
    } catch (error: any) {
      console.error('Error initializing draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get current draft state
   * @param draftId - The draft ID
   * @param filterByTeamId - Optional team ID to filter available players by team needs
   */
  async getDraftState(draftId: string, filterByTeamId?: string | null): Promise<{
    success: boolean;
    data?: DraftState;
    error?: string;
  }> {
    try {
      // Get draft info
      const { data: draftArray, error: draftError } = await this.supabase
        .from('drafts' as any)
        .select('*')
        .eq('id', draftId)
        .limit(1);

      if (draftError) throw draftError;
      
      const draft = draftArray && draftArray.length > 0 ? draftArray[0] : null;
      if (!draft) {
        return { success: false, error: 'Draft not found' };
      }

      const draftData = draft as any;

      // Get all teams for this season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id, name, created_at')
        .eq('season_id', draftData.season_id)
        .order('created_at', { ascending: true });

      if (teamsError) throw teamsError;

      // Get all draft picks for this draft with player names
      const { data: allPicks, error: picksError } = await this.supabase
        .from('draft_picks' as any)
        .select(`
          *,
          players (
            name,
            index,
            discord_handle
          )
        `)
        .eq('draft_id', draftId);

      if (picksError) throw picksError;
      
      // Map picks to include player_name and handicap_index at the top level
      const picksWithNames = (allPicks || []).map((pick: any) => ({
        ...pick,
        player_name: pick.players?.name || null,
        handicap_index: pick.players?.index ?? 0,
      }));

      // Separate assigned picks (on teams) from available players (pool)
      const assignedPicks = picksWithNames.filter((pick: any) => pick.team_id !== null);
      const poolPicks = picksWithNames.filter((pick: any) => 
        pick.team_id === null && pick.picked_at === null && pick.position_bucket > 1
      );

      const participatingTeamIds = new Set(
        assignedPicks
          .map((pick: any) => pick.team_id)
          .filter((teamId: string | null) => Boolean(teamId))
      );

      const teamsForDraft = (teams || []).filter((team: any) => participatingTeamIds.has(team.id));

      // Organize assigned picks by team
      const teamsWithPicks = teamsForDraft.map(team => ({
        id: team.id,
        name: team.name,
        picks: assignedPicks.filter((pick: any) => pick.team_id === team.id) as unknown as DraftPick[]
      }));

      // Determine current team based on snake direction
      let currentTeam;
      if (draftData.status === 'in_progress' && teamsForDraft.length > 0) {
        const sortedTeams = [...teamsForDraft].sort((a: any, b: any) => 
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );

        // team_count is the number of drafting teams; in champion mode this excludes
        // the pre-filled champion team which is intentionally created last.
        // Filter out teams that already have a full roster (6 players)
        const draftOrderTeams = sortedTeams
          .slice(0, Number(draftData.team_count) || sortedTeams.length)
          .filter((team: any) => {
            const teamPickCount = assignedPicks.filter((p: any) => p.team_id === team.id).length;
            return teamPickCount < 6; // Only include teams that need more players
          });

        if (draftOrderTeams.length === 0) {
          return { success: false, error: 'No draft-order teams found for current draft' };
        }

        if (draftData.snake_direction === 'forward') {
          currentTeam = draftOrderTeams[draftData.current_pick_index];
        } else {
          currentTeam = [...draftOrderTeams].reverse()[draftData.current_pick_index];
        }
      }

      // Build available players from pool picks
      // Optionally filter by team needs if filterByTeamId is provided
      let availablePlayers: AvailableDraftPlayer[] = poolPicks.map((pick: any) => ({
        player_id: pick.player_id,
        player_name: pick.players?.name || 'Unknown',
        handicap_index: pick.players?.index ?? 0,
        position_bucket: pick.position_bucket,
        player_position: pick.position_bucket,
        discord_handle: pick.players?.discord_handle || null
      }));

      // If filtering by team, only show positions the team still needs
      if (filterByTeamId) {
        const teamPicks = assignedPicks.filter((pick: any) => pick.team_id === filterByTeamId);
        const filledPositions = new Set(teamPicks.map((pick: any) => pick.position_bucket));

        // Teams can draft from any bucket that is not yet filled for that team.
        // Players remain locked to their original bucket via position_bucket.
        availablePlayers = availablePlayers.filter((player) => !filledPositions.has(player.position_bucket));
      }

      // Sort by position then handicap
      availablePlayers.sort((a, b) => {
        if (a.position_bucket !== b.position_bucket) return a.position_bucket - b.position_bucket;
        return (a.handicap_index ?? 0) - (b.handicap_index ?? 0);
      });

      const draftState: DraftState = {
        draft: draftData as unknown as Draft,
        teams: teamsWithPicks,
        available_players: availablePlayers,
        current_team: currentTeam ? {
          id: currentTeam.id,
          name: currentTeam.name
        } : undefined
      };

      return { success: true, data: draftState };
    } catch (error: any) {
      console.error('Error fetching draft state:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Make a draft pick
   */
  async makeDraftPick(
    draftId: string,
    teamId: string,
    playerId: string,
    pickedBy: string
  ): Promise<{ success: boolean; draft_completed?: boolean; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('make_draft_pick' as any, {
        p_draft_id: draftId,
        p_team_id: teamId,
        p_player_id: playerId,
        p_picked_by: pickedBy
      });

      if (error) throw error;

      const result = data as { success: boolean; draft_completed?: boolean; error?: string };
      return result;
    } catch (error: any) {
      console.error('Error making draft pick:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get draft by ID
   */
  async getDraftById(draftId: string): Promise<{
    success: boolean;
    data?: Draft;
    error?: string;
  }> {
    try {
      const { data, error } = await this.supabase
        .from('drafts' as any)
        .select('*')
        .eq('id', draftId)
        .limit(1);

      if (error) throw error;

      const draft = data && data.length > 0 ? data[0] : undefined;
      return { success: true, data: draft as unknown as Draft | undefined };
    } catch (error: any) {
      console.error('Error fetching draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get draft by season ID
   */
  async getDraftBySeasonId(seasonId: string): Promise<{
    success: boolean;
    data?: Draft;
    error?: string;
  }> {
    try {
      // Use limit(1) instead of single() to avoid PGRST116 and 406 errors
      const { data, error } = await this.supabase
        .from('drafts' as any)
        .select('*')
        .eq('season_id', seasonId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1);

      if (error) throw error;

      // Return the first draft if any exist, otherwise undefined
      const draft = data && data.length > 0 ? data[0] : undefined;
      return { success: true, data: draft as unknown as Draft | undefined };
    } catch (error: any) {
      console.error('Error fetching draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get active season draft
   */
  async getActiveSeasonDraft(): Promise<{
    success: boolean;
    data?: {
      draft: any;
      season: any;
      playerInDraft: boolean;
      isPlayersTurn: boolean;
      playerTeamName?: string;
      playerPositionBucket?: number;
    };
    error?: string;
  }> {
    try {
      // Get active team-based season (only team-based seasons have drafts)
      // Fall back to most recent team-based season so completed drafts still show
      const { data: activeSeasons, error: seasonError } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .eq('season_type', 'team_based')
        .limit(1);

      if (seasonError) throw seasonError;

      let activeSeason = activeSeasons && activeSeasons.length > 0 ? activeSeasons[0] : null;

      if (!activeSeason) {
        const { data: recentSeasons } = await this.supabase
          .from('seasons')
          .select('*')
          .eq('season_type', 'team_based')
          .order('created_at', { ascending: false })
          .limit(1);
        activeSeason = recentSeasons && recentSeasons.length > 0 ? recentSeasons[0] : null;
      }

      if (!activeSeason) {
        return { success: true, data: undefined };
      }

      // Get draft for active season
      const draftResult = await this.getDraftBySeasonId(activeSeason.id);
      if (!draftResult.success || !draftResult.data) {
        return { success: true, data: undefined };
      }

      const draft = draftResult.data;

      // Get current user's player info
      const { data: { user } } = await this.supabase.auth.getUser();
      if (!user) {
        return {
          success: true,
          data: {
            draft: { ...draft, season_name: activeSeason.name },
            season: activeSeason,
            playerInDraft: false,
            isPlayersTurn: false
          }
        };
      }

      // Get player mapping
      const { data: mapping } = await this.supabase
        .from('player_auth_mappings')
        .select('player_id')
        .eq('auth_user_id', user.id)
        .limit(1);

      if (!mapping || mapping.length === 0) {
        return {
          success: true,
          data: {
            draft: { ...draft, season_name: activeSeason.name },
            season: activeSeason,
            playerInDraft: false,
            isPlayersTurn: false
          }
        };
      }

      const playerId = mapping[0].player_id;

      // Check if player is assigned to a draft team for this draft
      const { data: playerDraftAssignments } = await this.supabase
        .from('draft_picks' as any)
        .select(`
          team_id,
          position_bucket,
          teams (
            id,
            name
          )
        `)
        .eq('draft_id', draft.id)
        .eq('player_id', playerId)
        .not('team_id', 'is', null)
        .limit(1);

      const playerInDraft = Boolean(playerDraftAssignments && playerDraftAssignments.length > 0);
      let playerTeamName: string | undefined;
      let playerPositionBucket: number | undefined;
      let isPlayersTurn = false;

      if (playerInDraft) {
        const teamInfo = playerDraftAssignments![0] as any;
        playerTeamName = teamInfo.teams?.name;
        playerPositionBucket = teamInfo.position_bucket ?? undefined;

        if (draft.status === 'in_progress') {
          // Check if it's this team's turn (handle snake draft direction)
          const { data: teams } = await this.supabase
            .from('teams')
            .select('id, name, created_at')
            .eq('season_id', activeSeason.id)
            .order('created_at'); // Use creation order like draft board

          if (teams) {
            // Determine current team based on snake direction (same logic as draft board)
            let currentTeam;
            const sortedTeams = [...teams].sort((a, b) => 
              new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
            );

            if (draft.snake_direction === 'forward') {
              currentTeam = sortedTeams[draft.current_pick_index];
            } else {
              currentTeam = sortedTeams.reverse()[draft.current_pick_index];
            }

            isPlayersTurn = currentTeam?.id === teamInfo.team_id;
          }
        }
      }

      return {
        success: true,
        data: {
          draft: { ...draft, season_name: activeSeason.name },
          season: activeSeason,
          playerInDraft,
          isPlayersTurn,
          playerTeamName,
          playerPositionBucket
        }
      };
    } catch (error: any) {
      console.error('Error fetching active season draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel a draft
   */
  async cancelDraft(draftId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('drafts' as any)
        .update({ status: 'cancelled' } as any)
        .eq('id', draftId);

      if (error) throw error;

      return { success: true };
    } catch (error: any) {
      console.error('Error cancelling draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Close/complete a draft manually (admin only)
   * Sets status to 'completed' regardless of remaining pool players
   */
  async closeDraft(draftId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('close_draft' as any, {
        p_draft_id: draftId
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string };
      if (!result.success) {
        return { success: false, error: result.error || 'Failed to close draft' };
      }
      return { success: true };
    } catch (error: any) {
      console.error('Error closing draft:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Undo the last pick in a draft
   * Removes the most recently picked player from their team and returns them to the pool
   */
  async undoLastPick(draftId: string): Promise<{ 
    success: boolean; 
    error?: string;
    undone_pick?: { player_name: string; team_name: string };
  }> {
    try {
      // Get current draft state
      const { data: draftArray, error: draftError } = await this.supabase
        .from('drafts' as any)
        .select('*')
        .eq('id', draftId)
        .limit(1);

      if (draftError) throw draftError;
      const draft = draftArray && draftArray.length > 0 ? draftArray[0] : null;
      if (!draft) throw new Error('Draft not found');

      const draftData = draft as any;

      // Can only undo during in_progress drafts
      if (draftData.status !== 'in_progress') {
        return { success: false, error: 'Can only undo picks during an in-progress draft' };
      }

      // Find the most recently picked player
      const { data: recentPicks, error: picksError } = await this.supabase
        .from('draft_picks' as any)
        .select(`
          *,
          players (name),
          teams (name)
        `)
        .eq('draft_id', draftId)
        .not('team_id', 'is', null)
        .not('picked_at', 'is', null)
        .order('picked_at', { ascending: false })
        .limit(1);

      if (picksError) throw picksError;
      if (!recentPicks || recentPicks.length === 0) {
        return { success: false, error: 'No picks to undo' };
      }

      const lastPick = recentPicks[0] as any;

      // Return player to pool (set team_id to null, clear picked_at)
      const { error: updatePickError } = await this.supabase
        .from('draft_picks' as any)
        .update({
          team_id: null,
          picked_at: null,
          picked_by: null,
        } as any)
        .eq('id', lastPick.id);

      if (updatePickError) throw updatePickError;

      // Calculate new draft state (reverse the pick)
      let newRound = draftData.current_round;
      let newPickIndex = draftData.current_pick_index;
      let newDirection = draftData.snake_direction;

      // Move back one pick
      if (newDirection === 'forward') {
        if (newPickIndex > 0) {
          newPickIndex--;
        } else {
          // We're at the start of a round - go back to previous round
          if (newRound > 1) {
            newRound--;
            newPickIndex = draftData.team_count - 1;
            newDirection = 'reverse'; // Previous round ended in reverse
          }
        }
      } else {
        // reverse direction
        if (newPickIndex > 0) {
          newPickIndex--;
        } else {
          // We're at the start of a reverse round - go back to previous round
          if (newRound > 1) {
            newRound--;
            newPickIndex = draftData.team_count - 1;
            newDirection = 'forward'; // Previous round ended in forward
          }
        }
      }

      // Update draft state
      const { error: updateDraftError } = await this.supabase
        .from('drafts' as any)
        .update({
          current_round: newRound,
          current_pick_index: newPickIndex,
          snake_direction: newDirection,
          status: 'in_progress', // Ensure it's not marked as completed
        } as any)
        .eq('id', draftId);

      if (updateDraftError) throw updateDraftError;

      return {
        success: true,
        undone_pick: {
          player_name: lastPick.players?.name || 'Unknown',
          team_name: lastPick.teams?.name || 'Unknown',
        },
      };
    } catch (error: any) {
      console.error('Error undoing last pick:', error);
      return { success: false, error: error.message };
    }
  }
}
