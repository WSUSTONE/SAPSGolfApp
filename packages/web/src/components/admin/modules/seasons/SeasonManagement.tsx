import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  IconButton,
  FormControlLabel,
  Switch,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  Alert,
  Autocomplete,
  alpha,
  Chip,
  Tooltip,
  type Theme,
} from '@mui/material';
import { 
  Add as AddIcon, 
  Edit as EditIcon, 
  Delete as DeleteIcon,
  Gavel as DraftIcon,
  RestartAlt as ResetIcon,
  Warning as WarningIcon,
  PlayArrow as PlayArrowIcon,
  Shuffle as ShuffleIcon,
  Cancel as CancelIcon,
  EmojiEvents as TrophyIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { Season, DraftService, DiscordService } from '@saps-golf/core';
import { SeasonResetService } from '@saps-golf/core/services/testdatahelpers/seasonResetService';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import {
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import { getAdminButtonStyles } from '../../common/adminThemeColors';
import IndividualSeasonSetup from './IndividualSeasonSetup';
import SeasonTeeMappings from './SeasonTeeMappings';

interface SeasonFormData {
  id?: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  season_type?: 'team_based' | 'individual' | 'tournament';
  split_week_number?: number | null;
  scoring_version?: 'classic' | 'nine_and_nine';
}
const SeasonManagement: React.FC = () => {
  const { adminService, seasons, players, fetchData, showNotification } = useAdmin();
  const supabase = useSupabase();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  // Component for showing Start Draft button when time has arrived
  const ScheduledDraftStartButton: React.FC<{ season: Season }> = ({ season }) => {
    const [draft, setDraft] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    React.useEffect(() => {
      const fetchDraft = async () => {
        if (!supabase) return;
        
        try {
          const draftService = new DraftService(supabase);
          const result = await draftService.getDraftBySeasonId(season.id);
          if (result.success && result.data) {
            setDraft(result.data);
          }
        } catch (error) {
          console.warn('Failed to fetch draft:', error);
        } finally {
          setLoading(false);
        }
      };

      fetchDraft();
    }, [season.id, supabase]);

    if (loading) return null;
    if (!draft?.draft_date) return null;
    if (new Date(draft.draft_date) > new Date()) return null;

    return (
      <Button
        variant="contained"
        color="success"
        size="small"
        startIcon={<PlayArrowIcon />}
        onClick={() => handleStartDraft(season)}
      >
        Start Draft
      </Button>
    );
  };
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentSeason, setCurrentSeason] = useState<SeasonFormData>({
    name: '',
    start_date: '',
    end_date: '',
    is_active: false,
    season_type: 'team_based',
    split_week_number: null,
  });
  
  // Draft initialization state
  const [openDraftDialog, setOpenDraftDialog] = useState(false);
  const [selectedSeasonForDraft, setSelectedSeasonForDraft] = useState<Season | null>(null);
  const [teamCount, setTeamCount] = useState<8 | 12 | 16 | 18>(12);
  const [activePlayers, setActivePlayers] = useState<number>(0);
  const [draftDate, setDraftDate] = useState<string>('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, string>>({});

  // Defending champion state
  const [draftStep, setDraftStep] = useState<1 | 2>(1);
  const [useChampion, setUseChampion] = useState(false);
  type ChampionSlot = { position_bucket: number; player_id: string; label: string };
  const defaultChampionSlots: ChampionSlot[] = [
    { position_bucket: 1, player_id: '', label: 'Position 1 – Captain' },
    { position_bucket: 2, player_id: '', label: 'Position 2' },
    { position_bucket: 3, player_id: '', label: 'Position 3' },
    { position_bucket: 4, player_id: '', label: 'Position 4' },
    { position_bucket: 5, player_id: '', label: 'Position 5' },
    { position_bucket: 6, player_id: '', label: 'Position 6' },
  ];
  const [championSlots, setChampionSlots] = useState<ChampionSlot[]>(defaultChampionSlots);

  // Season reset state
  const [openResetDialog, setOpenResetDialog] = useState(false);
  const [selectedSeasonForReset, setSelectedSeasonForReset] = useState<Season | null>(null);
  const [resetPreviewData, setResetPreviewData] = useState<any>(null);
  const [isResetting, setIsResetting] = useState(false);

  // Season delete state
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedSeasonForDelete, setSelectedSeasonForDelete] = useState<Season | null>(null);
  const [deletePreviewData, setDeletePreviewData] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');

  // Individual season setup state
  const [openIndividualSetup, setOpenIndividualSetup] = useState(false);
  const [selectedSeasonForIndividual, setSelectedSeasonForIndividual] = useState<Season | null>(null);

  // Finalize season state
  const [openFinalizeDialog, setOpenFinalizeDialog] = useState(false);
  const [selectedSeasonForFinalize, setSelectedSeasonForFinalize] = useState<Season | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [finalizeOverwrite, setFinalizeOverwrite] = useState(true);
  const [finalizeResult, setFinalizeResult] = useState<{ players: number; teams: number } | null>(null);

  // Finalize season — snapshots team + player recaps
  const handleOpenFinalizeDialog = (season: Season) => {
    setSelectedSeasonForFinalize(season);
    setFinalizeOverwrite(true);
    setFinalizeResult(null);
    setOpenFinalizeDialog(true);
  };

  const handleCloseFinalizeDialog = () => {
    setOpenFinalizeDialog(false);
    setSelectedSeasonForFinalize(null);
    setFinalizeResult(null);
  };

  const handleExecuteFinalize = async () => {
    if (!supabase || !selectedSeasonForFinalize) return;
    setIsFinalizing(true);
    setFinalizeResult(null);
    try {
      // Recomputes every player's index, then snapshots recaps, then stamps
      // finalized_at — one correctly-ordered transaction (not just the recap).
      const { error } = await (supabase as any).rpc('finalize_season_complete', {
        p_season_id: selectedSeasonForFinalize.id,
        p_overwrite: finalizeOverwrite,
      });
      if (error) throw error;

      // Fetch counts for confirmation display
      const [{ count: playerCount }, { count: teamCount }] = await Promise.all([
        supabase.from('player_season_recap').select('*', { count: 'exact', head: true }).eq('season_id', selectedSeasonForFinalize.id),
        supabase.from('team_season_recap').select('*', { count: 'exact', head: true }).eq('season_id', selectedSeasonForFinalize.id),
      ]);
      setFinalizeResult({ players: playerCount ?? 0, teams: teamCount ?? 0 });
      showNotification(`Season finalized: ${playerCount ?? 0} player recaps, ${teamCount ?? 0} team recaps`, 'success');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to finalize season';
      showNotification(errorMessage, 'error');
    } finally {
      setIsFinalizing(false);
    }
  };

  // Open the dialog for creating or editing a season
  const handleOpenDialog = (season?: Season) => {
    if (season) {
      setCurrentSeason({ ...season, scoring_version: season.scoring_version ?? 'classic' });
      setEditMode(true);
    } else {
      setCurrentSeason({ name: '', start_date: '', end_date: '', is_active: false, season_type: 'team_based', split_week_number: null });
      setEditMode(false);
    }
    setOpenDialog(true);
  };

  // Close the dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setCurrentSeason({
      name: '',
      start_date: '',
      end_date: '',
      is_active: false,
      season_type: 'team_based',
      split_week_number: null,
    });
  };

  // Save the season (create or update)
  const handleSaveSeason = async () => {
    if (!adminService) {
      showNotification('Admin service is not available', 'error');
      return;
    }

    if (!currentSeason.name || !currentSeason.start_date) {
      showNotification('Name and start date are required', 'error');
      return;
    }

    try {
      // Prepare the season data with required fields
      const seasonData = {
        name: currentSeason.name,
        start_date: currentSeason.start_date,
        // If end_date is empty, default to 1 year after start_date
        end_date: currentSeason.end_date || (() => {
          const endDate = new Date(currentSeason.start_date);
          endDate.setFullYear(endDate.getFullYear() + 1);
          return endDate.toISOString().split('T')[0]; // Format as YYYY-MM-DD
        })(),
        is_active: currentSeason.is_active || false,
        season_type: currentSeason.season_type || 'team_based',
        split_week_number: currentSeason.split_week_number || null,
      };
      
      let result;
      const previousScoring = editMode
        ? (seasons.find((s) => s.id === currentSeason.id)?.scoring_version ?? 'classic')
        : 'classic';
      
      if (editMode && currentSeason.id) {
        // Update existing season
        result = await adminService.updateSeason(
          currentSeason.id,
          seasonData
        );
      } else {
        // Create new season
        result = await adminService.createSeason(seasonData);
      }

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to save season');
      }

      // update_season doesn't take the scoring format; save it on its own.
      const scoring = currentSeason.scoring_version ?? 'classic';
      const savedId = currentSeason.id ?? (result.data as Season | null)?.id;
      if (savedId && scoring !== previousScoring) {
        const { error: scoringError } = await supabase
          .from('seasons')
          .update({ scoring_version: scoring })
          .eq('id', savedId);
        if (scoringError) throw new Error(`Season saved, but scoring format was not: ${scoringError.message}`);
      }

      await fetchData();
      showNotification(
        `Season ${editMode ? 'updated' : 'created'} successfully`, 
        'success'
      );
      handleCloseDialog();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save season';
      showNotification(errorMessage, 'error');
    }
  };

  // Open delete dialog and load preview
  const handleDeleteSeason = async (season: Season) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }
    setSelectedSeasonForDelete(season);
    setDeletePreviewData(null);
    setDeleteConfirmName('');
    setIsDeleting(false);
    try {
      const resetService = new SeasonResetService(supabase) as any;
      const previewResult = await resetService.previewSeasonDelete(season.id);
      if (previewResult.success) {
        setDeletePreviewData(previewResult.data);
      } else {
        showNotification(`Failed to load preview: ${previewResult.message}`, 'error');
      }
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Failed to load preview', 'error');
    }
    setOpenDeleteDialog(true);
  };

  const handleCloseDeleteDialog = () => {
    setOpenDeleteDialog(false);
    setSelectedSeasonForDelete(null);
    setDeletePreviewData(null);
    setDeleteConfirmName('');
    setIsDeleting(false);
  };

  const handleExecuteDelete = async () => {
    if (!supabase || !selectedSeasonForDelete) return;
    if (deleteConfirmName.trim() !== selectedSeasonForDelete.name) {
      showNotification('Season name does not match', 'error');
      return;
    }
    setIsDeleting(true);
    try {
      const resetService = new SeasonResetService(supabase) as any;
      const result = await resetService.deleteSeason(selectedSeasonForDelete.id);
      if (result.success) {
        showNotification(
          `Season "${selectedSeasonForDelete.name}" deleted. ${result.data?.totalRecordsDeleted || 0} records removed.`,
          'success'
        );
        handleCloseDeleteDialog();
        await fetchData();
      } else {
        showNotification(`Failed to delete season: ${result.message}`, 'error');
      }
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Failed to delete season', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Fetch draft statuses for all seasons
  React.useEffect(() => {
    const fetchDraftStatuses = async () => {
      if (!supabase || seasons.length === 0) return;
      
      const draftService = new DraftService(supabase);
      const statuses: Record<string, string> = {};
      
      for (const season of seasons) {
        try {
          const result = await draftService.getDraftBySeasonId(season.id);
          if (result.success && result.data && result.data.status !== 'cancelled') {
            statuses[season.id] = result.data.status;
          }
        } catch (error) {
          // Silently fail for individual seasons - RLS may not be configured yet
          console.warn(`Failed to fetch draft status for season ${season.id}:`, error);
        }
      }
      
      setDraftStatuses(statuses);
    };
    
    fetchDraftStatuses();
  }, [seasons, supabase]);

  // Open draft setup dialog
  const handleOpenDraftDialog = async (season: Season) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    // Check if draft already exists
    const draftService = new DraftService(supabase);
    const existingDraft = await draftService.getDraftBySeasonId(season.id);
    
    if (existingDraft.success && existingDraft.data && existingDraft.data.status !== 'cancelled') {
      showNotification(
        `A draft already exists for this season (Status: ${existingDraft.data.status})`,
        'warning'
      );
      return;
    }

    // Count active players from AdminContext (already loaded with proper permissions)
    const activePlayerCount = players.filter(p => p.is_active).length;
    setActivePlayers(activePlayerCount);

    setSelectedSeasonForDraft(season);
    setOpenDraftDialog(true);
  };

  // Close draft dialog
  const handleCloseDraftDialog = () => {
    setOpenDraftDialog(false);
    setSelectedSeasonForDraft(null);
    setTeamCount(12);
    setDraftDate('');
    setDraftStep(1);
    setUseChampion(false);
    setChampionSlots(defaultChampionSlots);
  };

  // Cancel a scheduled draft
  const handleCancelDraft = async (season: Season) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    if (!window.confirm('Are you sure you want to cancel this draft? You can re-schedule it later.')) return;

    try {
      const draftService = new DraftService(supabase);
      const draftResult = await draftService.getDraftBySeasonId(season.id);

      if (!draftResult.success || !draftResult.data) {
        throw new Error('No draft found for this season');
      }

      const result = await draftService.cancelDraft(draftResult.data.id);

      if (!result.success) {
        throw new Error(result.error || 'Failed to cancel draft');
      }

      showNotification('Draft cancelled successfully', 'success');
      
      const statuses = { ...draftStatuses };
      delete statuses[season.id];
      setDraftStatuses(statuses);
      await fetchData();
    } catch (error: any) {
      console.error('Error cancelling draft:', error);
      showNotification(error.message || 'Failed to cancel draft', 'error');
    }
  };

  // Randomize team order for a season
  const handleRandomizeTeamOrder = async (season: Season) => {
    if (!supabase) {
      showNotification('Missing required data', 'error');
      return;
    }

    try {
      const draftService = new DraftService(supabase);
      
      const result = await draftService.randomizeTeamOrder(season.id);

      if (!result.success) {
        throw new Error(result.error || 'Failed to randomize team order');
      }

      showNotification(
        `Team order randomized successfully! ${result.team_count || 0} teams shuffled.`,
        'success'
      );
      await fetchData(); // Refresh data to show new team names
    } catch (error: any) {
      console.error('Error randomizing team order:', error);
      showNotification(error.message || 'Failed to randomize team order', 'error');
    }
  };

  // Start a scheduled draft
  const handleStartDraft = async (season: Season) => {
    if (!supabase) {
      showNotification('Missing required data', 'error');
      return;
    }

    try {
      const draftService = new DraftService(supabase);
      
      // Get the draft for this season
      const draftResult = await draftService.getDraftBySeasonId(season.id);
      
      if (!draftResult.success || !draftResult.data) {
        throw new Error('No draft found for this season');
      }

      // Initialize the draft (changes status from scheduled to in_progress)
      const result = await draftService.initializeDraft(
        season.id,
        12 // team count (not used in updated function but required)
      );

      if (!result.success) {
        throw new Error(result.error || 'Failed to start draft');
      }

      showNotification('Draft started successfully!', 'success');
      await fetchData(); // Refresh data to update status
    } catch (error: any) {
      console.error('Error starting draft:', error);
      showNotification(error.message || 'Failed to start draft', 'error');
    }
  };

  // Initialize or schedule draft
  const handleInitializeDraft = async () => {
    if (!supabase || !selectedSeasonForDraft) {
      showNotification('Missing required data', 'error');
      return;
    }

    // Validate champion slots if enabled
    if (useChampion) {
      // Empty slots 2-6 are drafted by the champion team; position 1 is required
      // (position 1 players are captains and never in the pool).
      if (!championSlots.find(s => s.position_bucket === 1)?.player_id) {
        showNotification('The champion team needs its position 1 player.', 'error');
        return;
      }
      const ids = championSlots.map(s => s.player_id).filter(Boolean);
      if (new Set(ids).size !== ids.length) {
        showNotification('Each champion position must have a different player.', 'error');
        return;
      }
    }

    // Validate player count (champion players count toward total)
    if (activePlayers < teamCount * 6) {
      showNotification(
        `Not enough active players. Need at least ${teamCount * 6} players (${teamCount} teams × 6 players), but only ${activePlayers} are active.`,
        'error'
      );
      return;
    }

    try {
      const draftService = new DraftService(supabase);
      const scheduledDate = draftDate ? new Date(draftDate) : new Date();

      if (useChampion) {
        // Schedule with defending champion pre-built team
        const result = await draftService.scheduleDraftWithChampion(
          selectedSeasonForDraft.id,
          teamCount,
          scheduledDate,
          championSlots
            .filter(s => s.player_id)
            .map(s => ({ position_bucket: s.position_bucket, player_id: s.player_id }))
        );

        if (!result.success) {
          throw new Error(result.error || 'Failed to schedule draft with champion');
        }

        const open = championSlots.filter(s => !s.player_id).length;
        showNotification(
          open > 0
            ? `Draft scheduled. Defending Champions will draft ${open} open position${open === 1 ? '' : 's'} (in the random draw, round 1${open > 1 ? ` to ${open}` : ''}).`
            : `Draft scheduled with Defending Champions team! ${teamCount - 1} teams will draft.`,
          'success'
        );

        try {
          const discord = new DiscordService(supabase as any);
          await discord.notifyDraftReminder({
            draftDate: scheduledDate.toLocaleString(),
            seasonName: selectedSeasonForDraft.name,
          });
        } catch (discordErr) {
          console.warn('[SeasonManagement] Discord notification failed (non-blocking):', discordErr);
        }

        handleCloseDraftDialog();
        await fetchData();
        return;
      }

      if (draftDate) {
        // Schedule draft for future date
        const result = await draftService.scheduleDraft(
          selectedSeasonForDraft.id, 
          teamCount,
          scheduledDate
        );

        if (!result.success) {
          throw new Error(result.error || 'Failed to schedule draft');
        }

        showNotification(
          `Draft scheduled successfully for ${scheduledDate.toLocaleString()} with ${teamCount} teams!`,
          'success'
        );

        // Notify Discord about draft scheduled
        try {
          const discord = new DiscordService(supabase as any);
          await discord.notifyDraftReminder({
            draftDate: scheduledDate.toLocaleString(),
            seasonName: selectedSeasonForDraft.name,
          });
        } catch (discordErr) {
          console.warn('[SeasonManagement] Discord notification failed (non-blocking):', discordErr);
        }
        
        // Refresh draft statuses
        const statuses = { ...draftStatuses };
        statuses[selectedSeasonForDraft.id] = 'in_progress';
        setDraftStatuses(statuses);
      } else {
        // Schedule draft for immediate start (now)
        const result = await draftService.scheduleDraft(
          selectedSeasonForDraft.id, 
          teamCount,
          new Date() // Schedule for now
        );

        if (!result.success) {
          throw new Error(result.error || 'Failed to schedule draft');
        }

        showNotification(
          `Draft scheduled immediately with ${teamCount} teams!`,
          'success'
        );

        // Notify Discord about draft starting now
        try {
          const discord = new DiscordService(supabase as any);
          await discord.notifyDraftReminder({
            draftDate: 'NOW',
            seasonName: selectedSeasonForDraft.name,
          });
        } catch (discordErr) {
          console.warn('[SeasonManagement] Discord notification failed (non-blocking):', discordErr);
        }
      }

      handleCloseDraftDialog();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to initialize draft';
      showNotification(errorMessage, 'error');
    }
  };

  // Helper function to check if season name contains "test"
  const isTestSeason = (seasonName: string): boolean => {
    return seasonName.toLowerCase().includes('test');
  };

  // Open reset dialog and preview what would be deleted
  const handleOpenResetDialog = async (season: Season) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    if (!isTestSeason(season.name)) {
      showNotification('Only test seasons can be reset', 'error');
      return;
    }

    setSelectedSeasonForReset(season);
    setIsResetting(false);
    
    try {
      const resetService = new SeasonResetService(supabase);
      const previewResult = await resetService.previewSeasonReset(season.id);
      
      if (previewResult.success) {
        setResetPreviewData(previewResult.data);
        setOpenResetDialog(true);
      } else {
        showNotification(`Failed to preview reset: ${previewResult.message}`, 'error');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to preview reset';
      showNotification(errorMessage, 'error');
    }
  };

  // Close reset dialog
  const handleCloseResetDialog = () => {
    setOpenResetDialog(false);
    setSelectedSeasonForReset(null);
    setResetPreviewData(null);
    setIsResetting(false);
  };

  // Execute the season reset
  const handleExecuteReset = async () => {
    if (!supabase || !selectedSeasonForReset) {
      showNotification('Missing required data', 'error');
      return;
    }

    setIsResetting(true);
    
    try {
      const resetService = new SeasonResetService(supabase);
      const resetResult = await resetService.resetTestSeason(selectedSeasonForReset.id);
      
      if (resetResult.success) {
        showNotification(
          `Successfully reset "${selectedSeasonForReset.name}". Deleted ${resetResult.data?.totalRecordsDeleted || 0} records.`,
          'success'
        );
        handleCloseResetDialog();
        // Refresh data to reflect changes
        await fetchData();
      } else {
        showNotification(`Failed to reset season: ${resetResult.message}`, 'error');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to reset season';
      showNotification(errorMessage, 'error');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <AdminHero
        title="Season Management"
        subtitle="Create and manage golf seasons, configure drafts, and handle season-specific settings"
        actions={
          <Button
            variant="contained"
            color="inherit"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
          >
            Add Season
          </Button>
        }
      />

      {/* Seasons Table */}
      <SearchableTable
        data={seasons || []}
        keyField="id"
        searchFields={['name', 'season_type']}
        searchPlaceholder="Search by season name or type..."
        columns={[
          {
            id: 'name',
            label: 'Season Name',
            minWidth: 200,
            format: (_value: any, row: any) => (
              <Box>
                <Typography variant="body1" fontWeight={600}>{row.name}</Typography>
                <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                  {row.season_type && (
                    <Chip
                      label={row.season_type === 'team_based' ? 'Team Based' : row.season_type === 'individual' ? 'Individual' : 'Tournament'}
                      size="small"
                      color={row.season_type === 'individual' ? 'primary' : row.season_type === 'tournament' ? 'secondary' : 'default'}
                    />
                  )}
                  {draftStatuses[row.id] && (
                    <Chip
                      label={`Draft: ${draftStatuses[row.id].toUpperCase()}`}
                      size="small"
                      color={draftStatuses[row.id] === 'completed' ? 'success' : draftStatuses[row.id] === 'scheduled' ? 'info' : 'warning'}
                    />
                  )}
                  {row.is_active && (
                    <Chip
                      label="Active"
                      size="small"
                      color="success"
                    />
                  )}
                  {row.finalized_at && (
                    <Chip
                      label={`Finalized ${new Date(row.finalized_at).toLocaleDateString()}`}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                  )}
                </Box>
              </Box>
            ),
          },
          {
            id: 'start_date',
            label: 'Start Date',
            minWidth: 120,
            format: (value: any) => new Date(value).toLocaleDateString(),
          },
          {
            id: 'end_date',
            label: 'End Date',
            minWidth: 120,
            format: (value: any) => new Date(value).toLocaleDateString(),
          },
          {
            id: 'status',
            label: 'Status',
            minWidth: 100,
            format: (_value: any, row: any) => (
              <FormControlLabel
                control={
                  <Switch
                    checked={row.is_active}
                    onChange={async (e) => {
                      if (!adminService) return;
                      
                      try {
                        const result = await adminService.updateSeason(
                          row.id,
                          { is_active: e.target.checked }
                        );
                        
                        if (!result.success) {
                          throw new Error(result.error?.message || 'Failed to update season status');
                        }
                        
                        await fetchData();
                        showNotification('Season status updated', 'success');
                      } catch (error) {
                        const errorMessage = error instanceof Error 
                          ? error.message 
                          : 'Failed to update season status';
                        showNotification(errorMessage, 'error');
                      }
                    }}
                  />
                }
                label="Active"
              />
            ),
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 300,
            align: 'right',
            format: (_value: any, row: any) => (
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {row.is_active && !draftStatuses[row.id] && row.season_type !== 'individual' && (
                  <Button
                    variant="outlined"
                    color="primary"
                    size="small"
                    startIcon={<DraftIcon />}
                    onClick={() => handleOpenDraftDialog(row)}
                  >
                    Schedule Draft
                  </Button>
                )}
                {draftStatuses[row.id] === 'scheduled' && (
                  <>
                    <Button
                      variant="outlined"
                      color="info"
                      size="small"
                      startIcon={<ShuffleIcon />}
                      onClick={() => handleRandomizeTeamOrder(row)}
                    >
                      Shuffle
                    </Button>
                    <ScheduledDraftStartButton season={row} />
                    <Button
                      variant="outlined"
                      color="error"
                      size="small"
                      startIcon={<CancelIcon />}
                      onClick={() => handleCancelDraft(row)}
                    >
                      Cancel
                    </Button>
                  </>
                )}
                {row.season_type === 'individual' && (
                  <Button
                    variant="outlined"
                    color="info"
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => {
                      setSelectedSeasonForIndividual(row);
                      setOpenIndividualSetup(true);
                    }}
                  >
                    Setup Players
                  </Button>
                )}
                {(() => {
                  const seasonEnded = !row.end_date || new Date(row.end_date) <= new Date();
                  const alreadyFinalized = !!(row as any).finalized_at;
                  const label = alreadyFinalized ? 'Re-finalize' : 'Finalize';
                  const tooltipMsg = seasonEnded
                    ? (alreadyFinalized ? 'Rebuild the season recap snapshot' : 'Snapshot final standings and stats')
                    : `Season ends ${new Date(row.end_date!).toLocaleDateString()} — unavailable until then`;
                  return (
                    <Tooltip title={tooltipMsg}>
                      <span>
                        <Button
                          variant="outlined"
                          color="secondary"
                          size="small"
                          startIcon={<TrophyIcon />}
                          disabled={!seasonEnded}
                          onClick={() => handleOpenFinalizeDialog(row)}
                        >
                          {label}
                        </Button>
                      </span>
                    </Tooltip>
                  );
                })()}
                {isTestSeason(row.name) && (
                  <Button
                    variant="outlined"
                    color="warning"
                    size="small"
                    startIcon={<ResetIcon />}
                    onClick={() => handleOpenResetDialog(row)}
                  >
                    Reset
                  </Button>
                )}
                <IconButton
                  size="small"
                  onClick={() => handleOpenDialog(row)}
                  sx={{
                    color: 'text.secondary',
                    '&:hover': {
                      color: 'primary.main',
                      backgroundColor: (theme) => alpha(theme.palette.primary.main, 0.04)
                    }
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  onClick={() => handleDeleteSeason(row)}
                  sx={{
                    color: 'text.secondary',
                    '&:hover': {
                      color: 'error.main',
                      backgroundColor: (theme) => alpha(theme.palette.error.main, 0.04)
                    }
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ),
          },
        ]}
        emptyMessage="No seasons found"
        sx={(theme: Theme) => adminTableSurfaceSx(theme)}
      />

      {/* Season Tee Mappings */}
      <SeasonTeeMappings />

      {/* Season Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog}>
        <DialogTitle>
          {editMode ? 'Edit Season' : 'Add Season'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                label="Season Name"
                fullWidth
                value={currentSeason.name || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                select
                label="Season Type"
                fullWidth
                value={currentSeason.season_type || 'team_based'}
                onChange={(e) => setCurrentSeason({ ...currentSeason, season_type: e.target.value as 'team_based' | 'individual' | 'tournament' })}
                SelectProps={{
                  native: true,
                }}
                helperText="Choose the competition format for this season"
              >
                <option value="team_based">Team Based (6-player teams)</option>
                <option value="individual">Individual (Head-to-head matches)</option>
                <option value="tournament">Tournament (Special events)</option>
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Start Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={currentSeason.start_date || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, start_date: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="End Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={currentSeason.end_date || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, end_date: e.target.value })}
                helperText="If not specified, will default to one year after start date"
              />
            </Grid>
            {currentSeason.season_type === 'team_based' && (
              <Grid item xs={12}>
                <TextField
                  label="Split Week Number"
                  type="number"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ min: 1 }}
                  value={currentSeason.split_week_number ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCurrentSeason({
                      ...currentSeason,
                      split_week_number: val === '' ? null : parseInt(val, 10),
                    });
                  }}
                  helperText="First week of the second half (e.g. enter 9 if weeks 1–8 are the first half and weeks 9+ are the second). Leave blank for no split. Team scores reset at this week; individual points always accumulate."
                />
              </Grid>
            )}
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={!!currentSeason.is_active}
                    onChange={(e) => setCurrentSeason({ ...currentSeason, is_active: e.target.checked })}
                  />
                }
                label="Active Season"
              />
            </Grid>
            {currentSeason.season_type !== 'tournament' && (
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentSeason.scoring_version === 'nine_and_nine'}
                      onChange={(e) => setCurrentSeason({
                        ...currentSeason,
                        scoring_version: e.target.checked ? 'nine_and_nine' : 'classic',
                      })}
                    />
                  }
                  label="9 and 9 scoring (2027 format)"
                />
                <Typography variant="caption" color="text.secondary" display="block">
                  Weekly score = match points + division points, finalized from the Weekly Results tab. Leave off for classic match play.
                </Typography>
              </Grid>
            )}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button onClick={handleSaveSeason} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Draft Setup Dialog — 2-step */}
      <Dialog
        open={openDraftDialog}
        onClose={handleCloseDraftDialog}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Schedule Draft for {selectedSeasonForDraft?.name}
          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
            (Step {draftStep} of {useChampion ? 2 : 1})
          </Typography>
        </DialogTitle>

        <DialogContent>
          {/* ─── Step 1: Team count, date, champion toggle ─── */}
          {draftStep === 1 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="textSecondary" gutterBottom>
                Active Players: <strong>{activePlayers}</strong> &nbsp;|&nbsp;
                Each team needs 6 players
              </Typography>

              <TextField
                select
                fullWidth
                label="Number of Teams"
                value={teamCount}
                onChange={(e) => setTeamCount(Number(e.target.value) as 8 | 12 | 16 | 18)}
                sx={{ mt: 2 }}
                SelectProps={{ native: true }}
              >
                <option value={8}>8 Teams (48 players required)</option>
                <option value={12}>12 Teams (72 players required)</option>
                <option value={16}>16 Teams (96 players required)</option>
                <option value={18}>18 Teams (108 players required)</option>
              </TextField>

              <TextField
                fullWidth
                label="Draft Date & Time"
                type="datetime-local"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                sx={{ mt: 2 }}
                InputLabelProps={{ shrink: true }}
                helperText="Leave empty to start immediately."
              />

              <Box sx={{ mt: 2, p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
                <Typography variant="body2">
                  <strong>Required:</strong> {teamCount * 6} active players&nbsp;&nbsp;
                  <strong>Available:</strong> {activePlayers} players&nbsp;&nbsp;
                  {activePlayers >= teamCount * 6
                    ? <Box component="span" sx={{ color: 'success.main', fontWeight: 'bold' }}>✓ Ready</Box>
                    : <Box component="span" sx={{ color: 'error.main', fontWeight: 'bold' }}>✗ Need {teamCount * 6 - activePlayers} more</Box>
                  }
                </Typography>
              </Box>

              <Divider sx={{ my: 2 }} />

              <FormControlLabel
                control={
                  <Switch
                    checked={useChampion}
                    onChange={(_, v) => {
                      setUseChampion(v);
                      if (!v) setChampionSlots(defaultChampionSlots);
                    }}
                    color="warning"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body1" fontWeight="bold">
                      Include Defending Champions
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      The winning team from last season keeps all 6 players.
                      They are pre-built and skip the draft.
                    </Typography>
                  </Box>
                }
              />

              {useChampion && (
                <Alert severity="info" sx={{ mt: 1 }}>
                  Click <strong>Next</strong> to assign the 6 champion players.
                  The remaining {teamCount - 1} teams will draft normally.
                </Alert>
              )}
            </Box>
          )}

          {/* ─── Step 2: Champion player selection ─── */}
          {draftStep === 2 && (() => {
            const activePlayerList = players
              .filter(p => p.is_active)
              .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

            return (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                  Defending Champions — Assign Players
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Assign one active player to each position slot. If a champion has left,
                  leave that slot empty (positions 2-6 only): the champion team joins the
                  random draw and drafts that position in round 1, then sits out.
                  Positions can be freely assigned regardless of handicap — place players
                  in whichever slot fits this season's team balance.
                  Once confirmed, these 6 players are removed from the regular pool and
                  the remaining active players are re-sorted into equal position groups
                  for the other {teamCount - 1} teams.
                </Typography>

                {championSlots.map((slot, idx) => {
                  const otherSelected = new Set(
                    championSlots
                      .filter((_, i) => i !== idx)
                      .map(s => s.player_id)
                      .filter(Boolean)
                  );
                  const availablePlayers = activePlayerList.filter(p => !otherSelected.has(p.id));
                  const selectedPlayer = activePlayerList.find(p => p.id === slot.player_id) || null;

                  return (
                    <Autocomplete
                      key={slot.position_bucket}
                      options={availablePlayers}
                      value={selectedPlayer}
                      onChange={(_, newValue) => {
                        const updated = championSlots.map((s, i) =>
                          i === idx ? { ...s, player_id: newValue?.id || '' } : s
                        );
                        setChampionSlots(updated);
                      }}
                      getOptionLabel={(p) => `${p.name} (Hdcp ${p.index?.toFixed(1) ?? 'N/A'})`}
                      isOptionEqualToValue={(option, value) => option.id === value.id}
                      renderInput={(params) => (
                        <TextField {...params} label={slot.label} />
                      )}
                      renderOption={(props, p) => (
                        <li {...props} key={p.id}>
                          {p.name}
                          <Typography
                            component="span"
                            variant="caption"
                            color="text.secondary"
                            sx={{ ml: 1 }}
                          >
                            (Hdcp {p.index?.toFixed(1) ?? 'N/A'})
                          </Typography>
                        </li>
                      )}
                      sx={{ mb: 2 }}
                      fullWidth
                    />
                  );
                })}

                {(() => {
                  const filled = championSlots.filter(s => s.player_id).length;
                  const hasCaptain = Boolean(championSlots.find(s => s.position_bucket === 1)?.player_id);
                  return (
                    <Box sx={{ p: 1.5, bgcolor: hasCaptain ? 'success.light' : 'action.hover', borderRadius: 1 }}>
                      <Typography variant="body2">
                        {filled} / 6 positions filled
                        {!hasCaptain && ' · position 1 is required'}
                        {hasCaptain && filled === 6 && ' ✓ Ready to schedule'}
                        {hasCaptain && filled < 6 && ` ✓ Ready: the champions will draft ${6 - filled} position${6 - filled === 1 ? '' : 's'}`}
                      </Typography>
                    </Box>
                  );
                })()}
              </Box>
            );
          })()}
        </DialogContent>

        <DialogActions>
          <Button onClick={handleCloseDraftDialog}>Cancel</Button>
          {draftStep === 2 && (
            <Button onClick={() => setDraftStep(1)}>Back</Button>
          )}
          {draftStep === 1 && useChampion ? (
            <Button
              variant="contained"
              onClick={() => setDraftStep(2)}
              disabled={activePlayers < teamCount * 6}
            >
              Next: Pick Champions
            </Button>
          ) : (
            <Button
              onClick={handleInitializeDraft}
              variant="contained"
              color="primary"
              disabled={
                activePlayers < teamCount * 6 ||
                (draftStep === 2 && !championSlots.find(s => s.position_bucket === 1)?.player_id)
              }
            >
              {draftDate ? 'Schedule Draft' : 'Schedule Draft Now'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Season Reset Dialog */}
      <Dialog open={openResetDialog} onClose={handleCloseResetDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', color: 'warning.main' }}>
            <WarningIcon sx={{ mr: 1 }} />
            Reset Test Season: {selectedSeasonForReset?.name}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom color="error">
              ⚠️ DANGER: This action cannot be undone!
            </Typography>
            
            <Typography variant="body1" gutterBottom>
              This will permanently delete ALL data associated with this test season, including:
            </Typography>
            
            {resetPreviewData && (
              <Box sx={{ mt: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <strong>Total records to be deleted: {resetPreviewData.totalRecords.toLocaleString()}</strong>
                </Typography>
                
                <Box sx={{ maxHeight: 300, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
                  {Object.entries(resetPreviewData.recordCounts)
                    .filter(([_, count]) => (count as number) > 0)
                    .sort(([_, a], [__, b]) => (b as number) - (a as number))
                    .map(([table, count]) => (
                      <Box key={table} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                        <Typography variant="body2">{table}</Typography>
                        <Typography variant="body2" fontWeight="bold">
                          {(count as number).toLocaleString()} records
                        </Typography>
                      </Box>
                    ))}
                </Box>
              </Box>
            )}
            
            <Box sx={{ 
              mt: 2, 
              p: 2, 
              bgcolor: 'error.light', 
              borderRadius: 1,
              border: 1,
              borderColor: 'error.main'
            }}>
              <Typography variant="body2" color="error.contrastText">
                <strong>Confirmation Required:</strong> Only seasons with "test" in the name can be reset. 
                This safety measure prevents accidental deletion of production data.
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseResetDialog}>Cancel</Button>
          <Button 
            onClick={handleExecuteReset} 
            variant="contained" 
            color="error"
            disabled={isResetting}
            startIcon={isResetting ? undefined : <ResetIcon />}
          >
            {isResetting ? 'Resetting...' : 'Yes, Reset Season'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Season Dialog */}
      <Dialog open={openDeleteDialog} onClose={handleCloseDeleteDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', color: 'error.main' }}>
            <WarningIcon sx={{ mr: 1 }} />
            Delete Season: {selectedSeasonForDelete?.name}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom color="error">
              ⚠️ DANGER: This permanently deletes the season and ALL related data!
            </Typography>

            {deletePreviewData ? (
              <Box sx={{ mt: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <strong>Records that will be deleted: {deletePreviewData.totalRecords.toLocaleString()}</strong>
                  {' '}(plus the season record itself)
                </Typography>
                <Box sx={{ maxHeight: 240, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
                  {Object.entries(deletePreviewData.recordCounts)
                    .filter(([_, count]) => (count as number) > 0)
                    .sort(([_, a], [__, b]) => (b as number) - (a as number))
                    .map(([table, count]) => (
                      <Box key={table} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                        <Typography variant="body2">{table}</Typography>
                        <Typography variant="body2" fontWeight="bold">{(count as number).toLocaleString()} records</Typography>
                      </Box>
                    ))}
                </Box>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Loading preview...</Typography>
            )}

            <Box sx={{ mt: 2, p: 2, bgcolor: 'error.light', borderRadius: 1, border: 1, borderColor: 'error.main' }}>
              <Typography variant="body2" color="error.contrastText" gutterBottom>
                <strong>To confirm, type the season name exactly:</strong>
              </Typography>
              <Typography variant="body2" color="error.contrastText" sx={{ fontFamily: 'monospace', mb: 1 }}>
                {selectedSeasonForDelete?.name}
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Type season name to confirm"
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDeleteDialog}>Cancel</Button>
          <Button
            onClick={handleExecuteDelete}
            variant="contained"
            color="error"
            disabled={isDeleting || deleteConfirmName.trim() !== selectedSeasonForDelete?.name}
            startIcon={isDeleting ? undefined : <DeleteIcon />}
          >
            {isDeleting ? 'Deleting...' : 'Delete Season Permanently'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Finalize Season Dialog */}
      <Dialog open={openFinalizeDialog} onClose={handleCloseFinalizeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <TrophyIcon sx={{ mr: 1, color: 'secondary.main' }} />
            Finalize Season: {selectedSeasonForFinalize?.name}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            {finalizeResult ? (
              <Alert severity="success" icon={<CheckCircleIcon />} sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Season finalized successfully!</strong>
                  <br />
                  {finalizeResult.players} player recaps and {finalizeResult.teams} team recaps saved.
                </Typography>
              </Alert>
            ) : (
              <>
                <Typography variant="body1" gutterBottom>
                  This recomputes every player's index, snapshots all team and player results into the
                  season recap tables, and stamps the season as finalized — in one step.
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
                  Includes: team standings, player stats (wins/losses/ties/points), starting &amp; ending indexes,
                  tournament rounds, forfeits, last-20 scores, and final rankings (overall &amp; by position).
                </Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={finalizeOverwrite}
                      onChange={(e) => setFinalizeOverwrite(e.target.checked)}
                      color="primary"
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2" fontWeight="bold">
                        Overwrite existing recap data
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Deletes and rebuilds all recap rows for this season. Recommended for season-end finalization.
                      </Typography>
                    </Box>
                  }
                />
                <Alert severity="info" sx={{ mt: 2 }}>
                  <Typography variant="body2">
                    After finalizing, remember to:
                    <br />
                    1. <strong>Deactivate</strong> this season (toggle the Active switch)
                    <br />
                    2. <strong>Create</strong> the new season and set it Active
                    <br />
                    3. Run the <strong>draft</strong> for the new season
                  </Typography>
                </Alert>
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseFinalizeDialog}>
            {finalizeResult ? 'Close' : 'Cancel'}
          </Button>
          {!finalizeResult && (
            <Button
              onClick={handleExecuteFinalize}
              variant="contained"
              color="secondary"
              disabled={isFinalizing}
              startIcon={isFinalizing ? undefined : <TrophyIcon />}
            >
              {isFinalizing ? 'Finalizing...' : 'Finalize Season'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Individual Season Setup Dialog */}
      <Dialog 
        open={openIndividualSetup} 
        onClose={() => setOpenIndividualSetup(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Individual Season Setup</DialogTitle>
        <DialogContent sx={{ p: 0 }}>
          {selectedSeasonForIndividual && (
            <IndividualSeasonSetup
              season={selectedSeasonForIndividual}
              onClose={() => setOpenIndividualSetup(false)}
              onComplete={() => {
                setOpenIndividualSetup(false);
                fetchData(); // Refresh data after setup
              }}
            />
          )}
        </DialogContent>
      </Dialog>

    </>
  );
};

export default SeasonManagement;
