import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Chip,
  IconButton,
  Snackbar,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Checkbox,
  Divider,
  Autocomplete,
  FormControlLabel,
  Switch,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PersonAdd as PersonAddIcon,
  AutoAwesome as AutoBuildIcon,
  Warning as WarningIcon,
  PictureAsPdf as PdfIcon,
} from '@mui/icons-material';
import jsPDF from 'jspdf';
import { useAdmin } from '../../contexts/AdminContext';
import { useSupabase } from '../../contexts/SupabaseContext';
import { normalizeTeamName } from '@saps-golf/core';
import type {
  Tournament,
  TournamentTeam,
  TournamentPlayer,
  TournamentDaySchedule,
} from '@saps-golf/core';
import type { Player } from '@saps-golf/core';

type LoadedTournament = Tournament & { schedule?: TournamentDaySchedule[] };
type TournamentPlayerWithTee = TournamentPlayer & { tee_id?: string | null };

interface AdminTournamentTeamsProps {
  tournaments?: any[];
  seasons?: any[];
  courses?: any[];
  onTournamentUpdated?: () => Promise<void>;
  onDeleteConfirm?: (type: string, id: string, name: string) => void;
  setNotification?: (params: { message: string, severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TournamentTeams: React.FC<AdminTournamentTeamsProps> = ({}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { adminService, showNotification } = useAdmin();
  const supabase = useSupabase();
  
  // State
  const [loading, setLoading] = useState<boolean>(true);
  const [tournament, setTournament] = useState<LoadedTournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayerWithTee[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [playerSortMode, setPlayerSortMode] = useState<'default' | 'team'>('default');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toastState, setToastState] = useState<{ 
    open: boolean; 
    message: string; 
    severity: 'success' | 'error' | 'info' | 'warning' 
  }>({ 
    open: false, 
    message: '', 
    severity: 'info' 
  });

  // Toast notification handlers
  const showToast = (message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setToastState({ open: true, message, severity });
  };

  const handleCloseToast = () => {
    setToastState(prev => ({ ...prev, open: false }));
  };

  // Form state
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [teamPointsToWin, setTeamPointsToWin] = useState<string>('');
  const [teamIsDefendingChampion, setTeamIsDefendingChampion] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<TournamentTeam | null>(null);
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [openPlayerDialog, setOpenPlayerDialog] = useState(false);
  const [playerDialogTeam, setPlayerDialogTeam] = useState<TournamentTeam | null>(null);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [deleteTeamDialogOpen, setDeleteTeamDialogOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<TournamentTeam | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);
  const [deletingTeam, setDeletingTeam] = useState(false);
  const [playerActionLoading, setPlayerActionLoading] = useState(false);
  const [rosterDialogOpen, setRosterDialogOpen] = useState(false);
  const [rosterDialogMode, setRosterDialogMode] = useState<'add' | 'edit'>('add');
  const [rosterSaving, setRosterSaving] = useState(false);

  // Age-based tee assignment state
  const [ageTeeDialogOpen, setAgeTeeDialogOpen] = useState(false);
  const [ageTeeRules, setAgeTeeRules] = useState<Array<{
    teeId: string;
    operator: '<' | '>=' ;
    age: string;
  }>>([{ teeId: '', operator: '<', age: '60' }]);
  const [ageTeeApplying, setAgeTeeApplying] = useState(false);

  // Auto-build teams state
  const [autoBuildDialogOpen, setAutoBuildDialogOpen] = useState(false);
  const [autoBuildMethod, setAutoBuildMethod] = useState<'zipper' | 'bucket_random'>('zipper');
  const [autoBuildLoading, setAutoBuildLoading] = useState(false);
  const [rosterForm, setRosterForm] = useState<{
    tournamentPlayerId?: string;
    playerId: string;
    teamId: string | null;
    indexOverride: number | null;
    isActive: boolean;
    teeId: string | null;
    ghostForTeamId: string | null;
  }>({ playerId: '', teamId: null, indexOverride: null, isActive: true, teeId: null, ghostForTeamId: null });

  // Course tees for this tournament
  const [courseTees, setCourseTees] = useState<Array<{
    id: string; name: string; slope: number; rating: number; par_total: number;
  }>>([]);

  // Signups state
  const [signups, setSignups] = useState<Array<{
    signup_id: string;
    player_id: string;
    player_name: string;
    player_handicap: number | null;
    signed_up_at: string;
    paid_in_full: boolean;
    amount_paid: number;
    payment_method: string | null;
    notes: string | null;
  }>>([]);
  const [selectedSignupIds, setSelectedSignupIds] = useState<string[]>([]);
  const [signupsLoading, setSignupsLoading] = useState(false);
  const [importingSignups, setImportingSignups] = useState(false);

  const refreshTeams = useCallback(async () => {
    if (!adminService || !id) {
      return;
    }

    const teamsResult = await adminService.getTournamentTeams(id);
    if (teamsResult.success && teamsResult.data) {
      setTeams(teamsResult.data as TournamentTeam[]);
    } else if (teamsResult.error) {
      throw teamsResult.error;
    }
  }, [adminService, id]);

  const loadAllPlayers = useCallback(async () => {
    if (!adminService) return;
    try {
      const result = await adminService.getPlayers();
      if (result.success && result.data) {
        setAllPlayers(result.data);
      }
    } catch (error) {
      console.error('Failed to load players:', error);
    }
  }, [adminService]);

  const handleOpenPlayerDialog = (team: TournamentTeam) => {
    setPlayerDialogTeam(team);
    setSelectedPlayerIds([]);
    setOpenPlayerDialog(true);
  };

  const handleClosePlayerDialog = () => {
    setOpenPlayerDialog(false);
    setPlayerDialogTeam(null);
    setSelectedPlayerIds([]);
  };

  const handleTogglePlayerSelection = (playerId: string) => {
    setSelectedPlayerIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
    );
  };

  const handleAssignPlayers = async () => {
    if (!adminService || !id || !playerDialogTeam) {
      showToast('Selection invalid', 'error');
      return;
    }

    const assignable = selectedPlayerIds.filter((playerId) => {
      const player = tournamentPlayers.find((tp) => tp.id === playerId);
      return player && !player.team_id;
    });

    if (!assignable.length) {
      showToast('Select unassigned players to add', 'info');
      return;
    }

    setPlayerActionLoading(true);
    try {
      const result = await adminService.assignPlayersToTournamentTeam(id, playerDialogTeam.id, assignable);
      if (!result.success) {
        throw result.error ?? new Error('Failed to assign players');
      }

      await Promise.all([refreshTeams(), refreshTournamentPlayers()]);
      setSelectedPlayerIds([]);
      showNotification?.('Players assigned successfully', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to assign players';
      showToast(message, 'error');
    } finally {
      setPlayerActionLoading(false);
    }
  };

  const handleRemovePlayers = async () => {
    if (!adminService || !id || !playerDialogTeam) {
      showToast('Selection invalid', 'error');
      return;
    }

    const removable = selectedPlayerIds.filter((playerId) => {
      const player = tournamentPlayers.find((tp) => tp.id === playerId);
      return player && player.team_id === playerDialogTeam.id;
    });

    if (!removable.length) {
      showToast('Select team players to remove', 'info');
      return;
    }

    setPlayerActionLoading(true);
    try {
      const result = await adminService.removePlayersFromTournamentTeam(id, removable);
      if (!result.success) {
        throw result.error ?? new Error('Failed to remove players');
      }

      await Promise.all([refreshTeams(), refreshTournamentPlayers()]);
      setSelectedPlayerIds([]);
      showNotification?.('Players removed successfully', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to remove players';
      showToast(message, 'error');
    } finally {
      setPlayerActionLoading(false);
    }
  };

  const renderPlayerList = (
    players: TournamentPlayerWithTee[],
    emptyLabel: string,
    checkboxColor: 'primary' | 'default' = 'primary'
  ) => (
    <List
      dense
      sx={{ maxHeight: 240, overflowY: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
    >
      {players.length ? (
        players.map((player) => (
          <ListItem key={player.id} disablePadding>
            <ListItemIcon>
              <Checkbox
                edge="start"
                tabIndex={-1}
                disableRipple
                color={checkboxColor}
                checked={selectedPlayerIds.includes(player.id)}
                onChange={() => handleTogglePlayerSelection(player.id)}
              />
            </ListItemIcon>
            <ListItemText
              primary={player.player?.name || 'Unknown Player'}
              secondary={player.player?.email || player.player?.index?.toFixed(1)}
            />
          </ListItem>
        ))
      ) : (
        <ListItem>
          <ListItemText primary={emptyLabel} />
        </ListItem>
      )}
    </List>
  );

  const unassignedPlayers = tournamentPlayers.filter((player) => !player.team_id);
  const dialogTeamPlayers = playerDialogTeam
    ? tournamentPlayers.filter((player) => player.team_id === playerDialogTeam.id)
    : [];
  const selectedAssignableCount = selectedPlayerIds.filter((id) =>
    unassignedPlayers.some((player) => player.id === id)
  ).length;

  const selectedRemovableCount = playerDialogTeam
    ? selectedPlayerIds.filter((id) => {
        const player = tournamentPlayers.find((tp) => tp.id === id);
        return player && player.team_id === playerDialogTeam.id;
      }).length
    : 0;

  const loadCourseTees = useCallback(async (courseId: string) => {
    if (!id || !courseId) return;
    try {
      const { data: allCourseTees, error } = await (supabase as any)
        .rpc('get_course_tees', { p_course_id: courseId });
      console.log('[TournamentTeams] loadCourseTees', { courseId, allCourseTees, error });
      if (error || !Array.isArray(allCourseTees)) return;

      // Try to filter to only tees assigned to rounds of this tournament
      let roundsData: any[] | null = null;
      try {
        const { data: rtData } = await (supabase as any)
          .rpc('get_round_tees_for_tournament', { p_tournament_id: id });
        roundsData = rtData;
      } catch (_) { /* RPC not deployed yet — use all course tees */ }

      if (Array.isArray(roundsData) && roundsData.length > 0) {
        const assignedIds = new Set(roundsData.map((r: any) => r.id as string));
        const filtered = allCourseTees.filter((t: any) => assignedIds.has(t.id));
        setCourseTees(filtered.length > 0 ? filtered : allCourseTees);
      } else {
        setCourseTees(allCourseTees);
      }
    } catch (err) {
      console.error('Failed to load course tees:', err);
    }
  }, [id, supabase]);

  const loadSignups = useCallback(async () => {
    if (!adminService || !id) return;
    setSignupsLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_get_tournament_signups_for_teams', {
        p_tournament_id: id
      });
      if (error) throw error;
      setSignups(data || []);
    } catch (error) {
      console.error('Failed to load signups:', error);
    } finally {
      setSignupsLoading(false);
    }
  }, [adminService, id, supabase]);

  const handleToggleSignupSelection = (signupId: string) => {
    setSelectedSignupIds((prev) =>
      prev.includes(signupId) ? prev.filter((id) => id !== signupId) : [...prev, signupId]
    );
  };

  const handleImportSignups = async () => {
    if (!adminService || !id || selectedSignupIds.length === 0) return;
    setImportingSignups(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_import_signups_to_tournament', {
        p_tournament_id: id,
        p_signup_ids: selectedSignupIds
      });
      if (error) throw error;
      
      showNotification?.(`Imported ${data.imported_count} players from signups`, 'success');
      setSelectedSignupIds([]);
      await Promise.all([refreshTournamentPlayers(), loadSignups()]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to import signups';
      showToast(message, 'error');
    } finally {
      setImportingSignups(false);
    }
  };

  const refreshTournamentPlayers = useCallback(async () => {
    if (!adminService || !id) return;
    try {
      const playersResult = await adminService.getTournamentPlayers(id);
      if (playersResult.success && playersResult.data) {
        setTournamentPlayers(playersResult.data as TournamentPlayerWithTee[]);
      } else if (playersResult.error) {
        throw playersResult.error;
      }
    } catch (error) {
      console.error('Failed to load tournament players:', error);
    }
  }, [adminService, id]);

  // Load tournament data
  useEffect(() => {
    const loadTournament = async () => {
      if (!id || !adminService) {
        return;
      }

      setLoading(true);
      try {
        const [tournamentResult, teamsResult, playersResult] = await Promise.all([
          adminService.getTournamentById(id),
          adminService.getTournamentTeams(id),
          adminService.getTournamentPlayers(id),
        ]);

        if (!tournamentResult.success || !tournamentResult.data) {
          throw tournamentResult.error ?? new Error('Failed to load tournament');
        }

        const loadedTournament = tournamentResult.data as LoadedTournament;
        setTournament(loadedTournament);

        // Load course tees — use tournament.course_id or fall back to first round's course
        const courseId = (loadedTournament as any)?.course_id;
        if (courseId) {
          loadCourseTees(courseId);
        } else {
          // Tournament has no course_id — try to get it from rounds
          const { data: roundsData } = await (supabase as any)
            .from('tournament_rounds')
            .select('course_id')
            .eq('tournament_id', id)
            .not('course_id', 'is', null)
            .limit(1);
          const roundCourseId = roundsData?.[0]?.course_id;
          if (roundCourseId) loadCourseTees(roundCourseId);
        }

        if (teamsResult.success && teamsResult.data) {
          setTeams(teamsResult.data as TournamentTeam[]);
        } else if (teamsResult.error) {
          console.error('Failed to load teams:', teamsResult.error);
        }

        if (playersResult.success && playersResult.data) {
          setTournamentPlayers(playersResult.data as TournamentPlayerWithTee[]);
        } else if (playersResult.error) {
          console.error('Failed to load tournament players:', playersResult.error);
        }

      } catch (error) {
        console.error('Error loading tournament:', error);
        const message = error instanceof Error ? error.message : 'Failed to load tournament';
        showToast(message, 'error');
        showNotification?.(message, 'error');
      } finally {
        setLoading(false);
      }
    };

    loadTournament();
    loadAllPlayers();
    loadSignups();
  }, [adminService, id, showNotification, loadAllPlayers, loadSignups, loadCourseTees]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpenAgeTeeDialog = () => {
    if (courseTees.length > 0 && ageTeeRules.every(r => !r.teeId)) {
      setAgeTeeRules([
        { teeId: courseTees[0]?.id ?? '', operator: '<', age: '60' },
        { teeId: courseTees[Math.min(1, courseTees.length - 1)]?.id ?? '', operator: '>=', age: '60' },
      ]);
    }
    setAgeTeeDialogOpen(true);
  };

  const handleApplyAgeTees = async () => {
    if (!adminService || !id) return;
    const validRules = ageTeeRules.filter(r => r.teeId && r.age.trim() !== '');
    if (validRules.length === 0) {
      showToast('Add at least one valid rule', 'error');
      return;
    }
    setAgeTeeApplying(true);
    let updated = 0;
    let skipped = 0;
    try {
      for (const tp of tournamentPlayers) {
        const player = allPlayers.find(p => p.id === tp.player_id);
        if (!player?.date_of_birth) { skipped++; continue; }
        const dob = new Date(player.date_of_birth);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        if (
          today.getMonth() < dob.getMonth() ||
          (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())
        ) age--;
        // Find the LAST matching rule (lower rules override earlier ones)
        let matchedTeeId: string | null = null;
        for (const rule of validRules) {
          const ruleAge = parseInt(rule.age, 10);
          if (isNaN(ruleAge)) continue;
          const matches = rule.operator === '<' ? age < ruleAge : age >= ruleAge;
          if (matches) matchedTeeId = rule.teeId;
        }
        if (!matchedTeeId) { skipped++; continue; }
        const result = await adminService.updateTournamentPlayer(tp.id, id, { teeId: matchedTeeId } as any);
        if (result.success) updated++; else skipped++;
      }
      await refreshTournamentPlayers();
      showNotification?.(`Tees assigned: ${updated} updated, ${skipped} skipped (no DOB or no rule match)`, 'success');
      setAgeTeeDialogOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to assign tees', 'error');
    } finally {
      setAgeTeeApplying(false);
    }
  };

  const calcAdjHcp = (player: TournamentPlayerWithTee): number | null => {
    const tee = courseTees.find(t => t.id === player.tee_id);
    if (!tee) return null;
    const index = player.index_override ?? player.player?.index;
    if (index == null) return null;
    // players.index is a 9-hole index — double it for 18-hole course handicap, cap at 40
    const raw = Math.round(Number(index) * 2 * (tee.slope / 113) + (tee.rating - tee.par_total));
    return Math.min(raw, 40);
  };

  const suggestTeeForPlayer = (playerId: string): string | null => {
    if (courseTees.length === 0) return null;
    const player = allPlayers.find(p => p.id === playerId);
    if (!player?.date_of_birth) return null;
    const age = new Date().getFullYear() - new Date(player.date_of_birth).getFullYear();
    if (age >= 65) return courseTees[courseTees.length - 1]?.id ?? null; // shortest = forward
    return null;
  };

  const handleOpenRosterDialog = (mode: 'add' | 'edit', player?: TournamentPlayerWithTee) => {
    setRosterDialogMode(mode);
    if (mode === 'edit' && player) {
      setRosterForm({
        tournamentPlayerId: player.id,
        playerId: player.player_id,
        teamId: player.team_id ?? null,
        indexOverride: player.index_override ?? null,
        isActive: player.is_active,
        teeId: player.tee_id ?? null,
        ghostForTeamId: (player as any).ghost_for_team_id ?? null,
      });
    } else {
      setRosterForm({ playerId: '', teamId: null, indexOverride: null, isActive: true, teeId: null, ghostForTeamId: null });
    }
    setRosterDialogOpen(true);
  };

  const handleAutoBuild = async () => {
    if (!id) return;
    setAutoBuildLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_auto_build_teams', {
        p_tournament_id: id,
        p_method: autoBuildMethod,
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      showNotification?.(
        `Built ${result?.teams_created ?? 0} teams, paired ${result?.players_paired ?? 0} players`,
        'success'
      );
      setAutoBuildDialogOpen(false);
      await Promise.all([refreshTeams(), refreshTournamentPlayers()]);
    } catch (err: any) {
      showToast(err.message || 'Failed to auto-build teams', 'error');
    } finally {
      setAutoBuildLoading(false);
    }
  };

  const handleRosterDialogClose = () => {
    setRosterDialogOpen(false);
    setRosterForm({ playerId: '', teamId: null, indexOverride: null, isActive: true, teeId: null, ghostForTeamId: null });
  };

  const handleRosterSubmit = async () => {
    if (!adminService || !id) {
      showToast('Admin service unavailable', 'error');
      return;
    }

    if (!rosterForm.playerId && rosterDialogMode === 'add') {
      showToast('Select a player to add', 'error');
      return;
    }

    setRosterSaving(true);
    try {
      if (rosterDialogMode === 'add') {
        const result = await adminService.addPlayerToTournament(id, rosterForm.playerId, {
          teamId: rosterForm.teamId,
          indexOverride: rosterForm.indexOverride,
          isActive: rosterForm.isActive,
        });
        if (!result.success) throw result.error ?? new Error('Failed to add player');
        showNotification?.('Player added to tournament', 'success');
      } else if (rosterForm.tournamentPlayerId) {
        const result = await adminService.updateTournamentPlayer(
          rosterForm.tournamentPlayerId,
          id,
          {
            teamId: rosterForm.teamId,
            indexOverride: rosterForm.indexOverride,
            isActive: rosterForm.isActive,
            teeId: rosterForm.teeId,
            ghostForTeamId: rosterForm.ghostForTeamId,
          } as any
        );
        if (!result.success) throw result.error ?? new Error('Failed to update player');
        showNotification?.('Tournament player updated', 'success');
      }

      await Promise.all([refreshTournamentPlayers(), refreshTeams()]);
      handleRosterDialogClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save tournament player';
      showToast(message, 'error');
    } finally {
      setRosterSaving(false);
    }
  };

  const handleRemoveTournamentPlayer = async (tournamentPlayerId: string) => {
    if (!adminService || !id) return;
    try {
      const result = await adminService.removePlayersFromTournament(id, [tournamentPlayerId]);
      if (!result.success) {
        throw result.error ?? new Error('Failed to remove player');
      }
      showNotification?.('Player removed from tournament', 'success');
      await Promise.all([refreshTournamentPlayers(), refreshTeams()]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to remove player';
      showToast(message, 'error');
    }
  };

  // Handle team creation/update
  const handleSaveTeam = async () => {
    if (!adminService || !id) {
      showToast('Admin service not available', 'error');
      return;
    }

    const trimmedName = teamName.trim();
    if (!trimmedName) {
      setErrors((prev) => ({ ...prev, teamName: 'Team name is required' }));
      return;
    }

    // Automatically normalize team names with numbers for proper sorting
    const normalizedName = normalizeTeamName(trimmedName);
    
    setErrors((prev) => ({ ...prev, teamName: '' }));
    setSavingTeam(true);

    try {
      const pointsToWin = teamPointsToWin ? Number(teamPointsToWin) : null;
      
      const result = currentTeam
        ? await adminService.updateTournamentTeam(currentTeam.id, {
            name: normalizedName,
            position: currentTeam.position ?? null,
            points_to_win: pointsToWin,
            is_defending_champion: teamIsDefendingChampion,
          })
        : await adminService.createTournamentTeam(id, {
            name: normalizedName,
            points_to_win: pointsToWin,
            is_defending_champion: teamIsDefendingChampion,
          });

      if (!result.success || !result.data) {
        throw result.error ?? new Error('Failed to save team');
      }

      await refreshTeams();
      await refreshTournamentPlayers();
      setOpenTeamDialog(false);
      setTeamName('');
      setTeamDescription('');
      setTeamPointsToWin('');
      setTeamIsDefendingChampion(false);
      setCurrentTeam(null);
      showNotification?.(`Team ${currentTeam ? 'updated' : 'created'} successfully`, 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save team';
      showToast(message, 'error');
    } finally {
      setSavingTeam(false);
    }
  };

  // Handle team deletion
  const handleDeleteTeam = async () => {
    if (!adminService || !teamToDelete) {
      return;
    }

    setDeletingTeam(true);
    try {
      const result = await adminService.deleteTournamentTeam(teamToDelete.id);
      if (!result.success) {
        throw result.error ?? new Error('Failed to delete team');
      }

      await refreshTeams();
      await refreshTournamentPlayers();
      showNotification?.(`Team "${teamToDelete.name}" deleted`, 'success');
      setDeleteTeamDialogOpen(false);
      setTeamToDelete(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete team';
      showToast(message, 'error');
    } finally {
      setDeletingTeam(false);
    }
  };

  const teamNameById = (teamId?: string | null) => teams.find((team) => team.id === teamId)?.name ?? 'Unassigned';

  const displayedPlayers = useMemo(() => {
    if (playerSortMode !== 'team') {
      return tournamentPlayers;
    }

    const playersCopy = [...tournamentPlayers];
    return playersCopy.sort((a, b) => {
      const teamA = teamNameById(a.team_id).toLowerCase();
      const teamB = teamNameById(b.team_id).toLowerCase();

      if (teamA !== teamB) {
        return teamA.localeCompare(teamB);
      }

      const nameA = (a.player?.name ?? '').toLowerCase();
      const nameB = (b.player?.name ?? '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [playerSortMode, tournamentPlayers, teams]);

  const handleExportTeamsPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 36;
    const colW = (pageW - margin * 2) / 2;
    const cardPadding = 10;
    const cardHeaderH = 22;
    const rowH = 16;
    const cardGapY = 12;
    const cardGapX = 12;

    // Sort teams by position/name
    const sortedTeams = [...teams].sort((a, b) =>
      (a.position ?? 999) - (b.position ?? 999) || a.name.localeCompare(b.name)
    );

    // Page title
    let y = margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(tournament!.name, pageW / 2, y, { align: 'center' });
    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`${sortedTeams.length} Teams  ·  ${tournamentPlayers.filter(p => p.is_active).length} Players`, pageW / 2, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    y += 20;

    // Draw two-column card grid
    let col = 0; // 0 = left, 1 = right
    let rowStartY = y;

    // Column header labels
    const COL_LABEL_TEE = 'Tee';
    const COL_LABEL_IDX = '18h Idx';
    const COL_LABEL_HCP = '18h HCP';
    // Right-side column widths (from right edge of card)
    const hcpW = 28;
    const idxW = 28;
    const statsGap = 4;

    sortedTeams.forEach((team) => {
      const members = tournamentPlayers
        .filter(p => p.team_id === team.id && p.is_active)
        .sort((a, b) => (a.player?.name ?? '').localeCompare(b.player?.name ?? ''));

      const cardH = cardHeaderH + (members.length + 1) * rowH + cardPadding * 2;
      const x = margin + col * (colW + cardGapX);

      // Page break check
      if (rowStartY + cardH > pageH - margin) {
        doc.addPage();
        rowStartY = margin;
        y = margin;
        col = 0;
      }

      const cardY = rowStartY;

      // Card background
      doc.setFillColor(245, 245, 245);
      doc.roundedRect(x, cardY, colW, cardH, 4, 4, 'F');

      // Card header bar
      doc.setFillColor(34, 85, 34);
      doc.roundedRect(x, cardY, colW, cardHeaderH, 4, 4, 'F');
      // Re-cover bottom corners of header so it looks flat at bottom
      doc.setFillColor(34, 85, 34);
      doc.rect(x, cardY + cardHeaderH - 4, colW, 4, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(team.name, x + cardPadding, cardY + 14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`${members.length} player${members.length !== 1 ? 's' : ''}`, x + colW - cardPadding, cardY + 14, { align: 'right' });

      // Column sub-header row
      const subHdrY = cardY + cardHeaderH + cardPadding;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 120);
      doc.text('Player', x + cardPadding, subHdrY + 9);
      const hcpX = x + colW - cardPadding;
      const idxX = hcpX - hcpW - statsGap;
      const teeX = idxX - idxW - statsGap;
      doc.text(COL_LABEL_HCP, hcpX, subHdrY + 9, { align: 'right' });
      doc.text(COL_LABEL_IDX, idxX, subHdrY + 9, { align: 'right' });
      doc.text(COL_LABEL_TEE, teeX, subHdrY + 9, { align: 'right' });
      // Thin separator line
      doc.setDrawColor(200, 200, 200);
      doc.line(x + cardPadding, subHdrY + 11, x + colW - cardPadding, subHdrY + 11);

      // Player rows
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      members.forEach((tp, i) => {
        const ry = subHdrY + rowH + i * rowH;
        const name = tp.player?.name ?? 'Unknown';

        const rawIndex = tp.index_override != null
          ? tp.index_override
          : (tp.player?.index != null ? tp.player.index : null);
        const idxStr = rawIndex != null ? (Number(rawIndex) * 2).toFixed(1) : '—';

        const tee = courseTees.find(t => t.id === tp.tee_id);
        const teeStr = tee ? tee.name : '—';

        const adjHcp = tee && rawIndex != null
          ? Math.min(Math.round(Number(rawIndex) * 2 * (tee.slope / 113) + (tee.rating - tee.par_total)), 40)
          : null;
        const hcpStr = adjHcp != null ? String(adjHcp) : '—';

        doc.setFont('helvetica', 'normal');
        doc.text(name, x + cardPadding, ry + 11);
        doc.setFont('helvetica', 'bold');
        doc.text(hcpStr, hcpX, ry + 11, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(60, 60, 60);
        doc.text(idxStr, idxX, ry + 11, { align: 'right' });
        doc.text(teeStr, teeX, ry + 11, { align: 'right' });
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
      });

      if (col === 0) {
        col = 1;
      } else {
        col = 0;
        rowStartY += cardH + cardGapY;
      }
    });

    // Page numbers
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text(`Page ${i} of ${pageCount}`, pageW / 2, pageH - 18, { align: 'center' });
    }

    const safeName = (tournament!.name ?? 'teams').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    doc.save(`${safeName}_teams.pdf`);
  };

  // Render loading state
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  // Render error state if no tournament
  if (!tournament) {
    return (
      <Box p={3}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate(`/admin/tournaments/${id}`)}
          sx={{ mt: 2 }}
        >
          Back to Tournament
        </Button>
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" mb={3}>
        <IconButton onClick={() => navigate(`/admin/tournaments/${id}`)} sx={{ mr: 2 }}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h4">{tournament.name} - Teams</Typography>
        <Box flexGrow={1} />
        <Button
          variant="outlined"
          startIcon={<PdfIcon />}
          onClick={handleExportTeamsPdf}
          disabled={teams.length === 0}
          sx={{ mr: 1 }}
        >
          Export PDF
        </Button>
        <Button
          variant="outlined"
          startIcon={<AutoBuildIcon />}
          onClick={() => setAutoBuildDialogOpen(true)}
          disabled={tournamentPlayers.length === 0}
          sx={{ mr: 1 }}
        >
          Auto-Build Teams
        </Button>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => {
            setCurrentTeam(null);
            setTeamName('');
            setTeamDescription('');
            setTeamPointsToWin('');
            setTeamIsDefendingChampion(false);
            setOpenTeamDialog(true);
          }}
        >
          Add Team
        </Button>
      </Box>

      {/* Roster List */}
      <Paper sx={{ mb: 3 }}>
        <Box p={2} display="flex" alignItems="center" flexWrap="wrap" gap={2}>
          <Box display="flex" alignItems="baseline" gap={1}>
            <Typography variant="h6">Tournament Players</Typography>
            <Typography variant="body2" color="text.secondary">
              {tournamentPlayers.length} in pool
            </Typography>
          </Box>
          <ToggleButtonGroup
            size="small"
            value={playerSortMode}
            exclusive
            onChange={(_event, value) => value && setPlayerSortMode(value)}
          >
            <ToggleButton value="default">Default Order</ToggleButton>
            <ToggleButton value="team">Sort by Team</ToggleButton>
          </ToggleButtonGroup>
          <Box flexGrow={1} />
          {courseTees.length > 0 && (
            <Button variant="outlined" startIcon={<AutoBuildIcon />} onClick={handleOpenAgeTeeDialog}>
              Assign Tees by Age
            </Button>
          )}
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleOpenRosterDialog('add')}>
            Add Tournament Player
          </Button>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Player</TableCell>
                <TableCell>Team</TableCell>
                <TableCell>Tee</TableCell>
                <TableCell>18h Index</TableCell>
                <TableCell>18h HCP</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {displayedPlayers.length ? (
                displayedPlayers.map((player) => (
                  <TableRow key={player.id} hover>
                    <TableCell>
                      <Box>
                        <Typography fontWeight={600}>{player.player?.name ?? 'Unknown Player'}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {player.player?.email}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      {teamNameById(player.team_id)}
                      {(player as any).ghost_for_team_id && (
                        <Chip
                          size="small"
                          label={`Ghost: ${teamNameById((player as any).ghost_for_team_id)}`}
                          color="warning"
                          sx={{ ml: 1, fontSize: '0.65rem' }}
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const tee = courseTees.find(t => t.id === player.tee_id);
                        return tee
                          ? <Chip size="small" label={tee.name} sx={{ fontWeight: 600, fontSize: '0.7rem' }} />
                          : <Typography variant="caption" color="text.secondary">—</Typography>;
                      })()}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const raw = player.index_override ?? player.player?.index;
                        if (raw == null) return '—';
                        const idx18 = (Number(raw) * 2).toFixed(1);
                        return player.index_override != null
                          ? <><Typography component="span" fontWeight={700}>{idx18}</Typography><Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>(ovr)</Typography></>
                          : idx18;
                      })()}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const adj = calcAdjHcp(player);
                        return adj != null
                          ? <Typography fontWeight={600}>{adj}</Typography>
                          : <Typography variant="caption" color="text.secondary">—</Typography>;
                      })()}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={player.is_active ? 'Active' : 'Inactive'}
                        color={player.is_active ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" onClick={() => handleOpenRosterDialog('edit', player)}>
                        Edit
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        onClick={() => handleRemoveTournamentPlayer(player.id)}
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    No tournament players yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Signups List - Players who signed up but not yet imported */}
      <Paper sx={{ mb: 3 }}>
        <Box p={2} display="flex" alignItems="center" flexWrap="wrap" gap={2}>
          <Box display="flex" alignItems="baseline" gap={1}>
            <Typography variant="h6">Tournament Signups</Typography>
            <Typography variant="body2" color="text.secondary">
              {signups.length} signed up
            </Typography>
          </Box>
          <Box flexGrow={1} />
          {selectedSignupIds.length > 0 && (
            <Button
              variant="contained"
              color="success"
              startIcon={<AddIcon />}
              onClick={handleImportSignups}
              disabled={importingSignups}
            >
              {importingSignups ? (
                <CircularProgress size={20} color="inherit" />
              ) : (
                `Import ${selectedSignupIds.length} to Tournament`
              )}
            </Button>
          )}
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">Select</TableCell>
                <TableCell>Player</TableCell>
                <TableCell>H. Index</TableCell>
                <TableCell>Signed Up</TableCell>
                <TableCell>Payment</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {signupsLoading ? (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    <CircularProgress size={24} />
                  </TableCell>
                </TableRow>
              ) : signups.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    <Typography variant="body2" color="text.secondary" py={2}>
                      No signups yet. Players can sign up from the tournament page.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                signups.map((signup) => (
                  <TableRow key={signup.signup_id} hover>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectedSignupIds.includes(signup.signup_id)}
                        onChange={() => handleToggleSignupSelection(signup.signup_id)}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography fontWeight={500}>{signup.player_name}</Typography>
                    </TableCell>
                    <TableCell>{signup.player_handicap?.toFixed(1) ?? '—'}</TableCell>
                    <TableCell>{new Date(signup.signed_up_at).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {signup.paid_in_full ? (
                        <Chip label="Paid" size="small" color="success" />
                      ) : (
                        <Chip 
                          label={`$${signup.amount_paid || 0}`} 
                          size="small" 
                          color={signup.amount_paid > 0 ? "warning" : "default"} 
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Teams List */}
      <Paper sx={{ mb: 3 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Team Name</TableCell>
                <TableCell>Players</TableCell>
                <TableCell>Total Score</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {teams.length > 0 ? (
                teams.map((team) => (
                  <TableRow key={team.id}>
                    <TableCell>{team.name}</TableCell>
                    <TableCell>{team.members?.length || 0} players</TableCell>
                    <TableCell>
                      <Chip label={team.total_score ?? 0} size="small" />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setCurrentTeam(team);
                          setTeamName(team.name);
                          setTeamDescription(team.description || '');
                          setTeamPointsToWin(team.points_to_win?.toString() || '');
                          setTeamIsDefendingChampion(team.is_defending_champion || false);
                          setOpenTeamDialog(true);
                        }}
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => handleOpenPlayerDialog(team)}
                        title="Manage Players"
                      >
                        <PersonAddIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => {
                          setTeamToDelete(team);
                          setDeleteTeamDialogOpen(true);
                        }}
                        sx={{ color: 'error.main' }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} align="center">
                    No teams found. Create your first team to get started.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Auto-Build Teams Dialog */}
      <Dialog open={autoBuildDialogOpen} onClose={() => setAutoBuildDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AutoBuildIcon color="primary" />
          Auto-Build Teams
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning" icon={<WarningIcon />} sx={{ mb: 2 }}>
            This will <strong>delete all existing teams</strong> and reassign every rostered player. This cannot be undone.
          </Alert>
          <Typography variant="subtitle2" gutterBottom>Pairing Method</Typography>
          <TextField
            select
            fullWidth
            value={autoBuildMethod}
            onChange={(e) => setAutoBuildMethod(e.target.value as 'zipper' | 'bucket_random')}
          >
            <MenuItem value="zipper">
              <Box>
                <Typography variant="body2" fontWeight={600}>Zipper</Typography>
                <Typography variant="caption" color="text.secondary">
                  Sort by index, split into low/high halves, pair lowest-low with lowest-high
                </Typography>
              </Box>
            </MenuItem>
            <MenuItem value="bucket_random">
              <Box>
                <Typography variant="body2" fontWeight={600}>Bucket Random</Typography>
                <Typography variant="caption" color="text.secondary">
                  Divide into 4 skill buckets, then randomly draw one player from two different buckets per team
                </Typography>
              </Box>
            </MenuItem>
          </TextField>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            {tournamentPlayers.length} rostered player{tournamentPlayers.length !== 1 ? 's' : ''} →
            {' '}{Math.ceil(tournamentPlayers.length / 2)} team{Math.ceil(tournamentPlayers.length / 2) !== 1 ? 's' : ''}
            {tournamentPlayers.length % 2 !== 0 ? ' (1 solo team — ghost player support coming soon)' : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAutoBuildDialogOpen(false)} disabled={autoBuildLoading}>Cancel</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleAutoBuild}
            disabled={autoBuildLoading}
            startIcon={autoBuildLoading ? <CircularProgress size={16} /> : <AutoBuildIcon />}
          >
            Build Teams
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add/Edit Team Dialog */}
      <Dialog open={openTeamDialog} onClose={() => setOpenTeamDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{currentTeam ? 'Edit Team' : 'Add New Team'}</DialogTitle>
        <DialogContent>
          <Box mt={2}>
            <TextField
              fullWidth
              label="Team Name"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              margin="normal"
              required
              error={!!errors.teamName}
              helperText={errors.teamName}
            />
            <TextField
              fullWidth
              label="Description"
              value={teamDescription}
              onChange={(e) => setTeamDescription(e.target.value)}
              margin="normal"
              multiline
              rows={3}
            />
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom>
              Points Configuration
            </Typography>
            <TextField
              fullWidth
              label="Points to Win"
              type="number"
              inputProps={{ min: 1, step: 0.5 }}
              value={teamPointsToWin}
              onChange={(e) => setTeamPointsToWin(e.target.value)}
              margin="normal"
              helperText="Points this team needs to win the tournament"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={teamIsDefendingChampion}
                  onChange={(e) => setTeamIsDefendingChampion(e.target.checked)}
                />
              }
              label="Defending Champion"
              sx={{ mt: 1 }}
            />
            <Typography variant="caption" color="text.secondary" display="block">
              Defending champions may need fewer points to retain the cup
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenTeamDialog(false)} disabled={savingTeam}>
            Cancel
          </Button>
          <Button onClick={handleSaveTeam} color="primary" variant="contained" disabled={savingTeam}>
            {currentTeam ? 'Update' : 'Create'} Team
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteTeamDialogOpen}
        onClose={() => setDeleteTeamDialogOpen(false)}
      >
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the team "{teamToDelete?.name}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTeamDialogOpen(false)} disabled={deletingTeam}>
            Cancel
          </Button>
          <Button 
            onClick={handleDeleteTeam} 
            color="error" 
            variant="contained"
            disabled={deletingTeam}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Player Assignment Dialog */}
      <Dialog
        open={openPlayerDialog}
        onClose={handleClosePlayerDialog}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Manage Players{playerDialogTeam ? ` – ${playerDialogTeam.name}` : ''}
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="subtitle1" gutterBottom>
            Unassigned Players
          </Typography>
          {renderPlayerList(unassignedPlayers, 'No unassigned players available')}

          <Divider sx={{ my: 3 }} />

          <Typography variant="subtitle1" gutterBottom>
            Team Players
          </Typography>
          {renderPlayerList(dialogTeamPlayers, 'No players currently on this team', 'default')}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClosePlayerDialog} disabled={playerActionLoading}>
            Close
          </Button>
          <Box sx={{ flexGrow: 1 }} />
          <Button
            color="warning"
            disabled={!selectedRemovableCount || playerActionLoading}
            onClick={handleRemovePlayers}
          >
            Remove Selected ({selectedRemovableCount})
          </Button>
          <Button
            variant="contained"
            color="primary"
            disabled={!selectedAssignableCount || playerActionLoading}
            onClick={handleAssignPlayers}
          >
            Assign Selected ({selectedAssignableCount})
          </Button>
        </DialogActions>
      </Dialog>

      {/* Roster Add/Edit Dialog */}
      <Dialog open={rosterDialogOpen} onClose={handleRosterDialogClose} maxWidth="sm" fullWidth>
        <DialogTitle>{rosterDialogMode === 'add' ? 'Add Tournament Player' : 'Edit Tournament Player'}</DialogTitle>
        <DialogContent dividers>
          {rosterDialogMode === 'add' ? (
            <Box mt={1}>
              <Autocomplete
                options={allPlayers}
                getOptionLabel={(option) => option.name ?? 'Unnamed Player'}
                value={allPlayers.find((p) => p.id === rosterForm.playerId) ?? null}
                onChange={(_event, value) =>
                  setRosterForm((prev) => ({ ...prev, playerId: value?.id ?? '' }))
                }
                renderInput={(params) => <TextField {...params} label="Player" placeholder="Select player" />}
              />
            </Box>
          ) : (
            <Box mt={1}>
              <Typography variant="subtitle2" color="text.secondary">
                Player
              </Typography>
              <Typography>{
                allPlayers.find((p) => p.id === rosterForm.playerId)?.name ?? 'Unknown Player'
              }</Typography>
            </Box>
          )}

          <TextField
            fullWidth
            margin="normal"
            label="Index Override"
            type="number"
            value={rosterForm.indexOverride ?? ''}
            onChange={(event) =>
              setRosterForm((prev) => ({
                ...prev,
                indexOverride: event.target.value === '' ? null : Number(event.target.value),
              }))
            }
            helperText="Leave blank to use the player's current index for the selected course/game"
          />

          <TextField
            select
            fullWidth
            margin="normal"
            label="Assigned Team"
            value={rosterForm.teamId ?? ''}
            onChange={(event) =>
              setRosterForm((prev) => ({ ...prev, teamId: event.target.value || null }))
            }
          >
            <MenuItem value="">Unassigned</MenuItem>
            {teams.map((team) => (
              <MenuItem key={team.id} value={team.id}>
                {team.name}
              </MenuItem>
            ))}
          </TextField>

          {courseTees.length > 0 && (
            <TextField
              select
              fullWidth
              margin="normal"
              label="Tee Box"
              value={rosterForm.teeId ?? ''}
              onChange={(event) =>
                setRosterForm((prev) => ({ ...prev, teeId: event.target.value || null }))
              }
              helperText={(() => {
                const suggested = suggestTeeForPlayer(rosterForm.playerId);
                if (!suggested || rosterForm.teeId === suggested) return 'Select which tee this player plays from';
                const tee = courseTees.find(t => t.id === suggested);
                return `Age suggestion: ${tee?.name ?? 'forward tee'} (65+)`;
              })()}
            >
              <MenuItem value="">Not assigned</MenuItem>
              {courseTees.map((tee) => (
                <MenuItem key={tee.id} value={tee.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <span>{tee.name}</span>
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                      {`Slope ${tee.slope} / Rating ${tee.rating}`}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </TextField>
          )}

          {rosterDialogMode === 'edit' && (
            <TextField
              select
              fullWidth
              margin="normal"
              label="Ghost For Team (optional)"
              value={rosterForm.ghostForTeamId ?? ''}
              onChange={(event) =>
                setRosterForm((prev) => ({ ...prev, ghostForTeamId: event.target.value || null }))
              }
              helperText="Ghost: this player's scores also count for this second team. Leave blank if not a ghost."
            >
              <MenuItem value="">Not a ghost</MenuItem>
              {teams
                .filter((t) => t.id !== rosterForm.teamId)
                .map((t) => (
                  <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                ))}
            </TextField>
          )}

          <FormControlLabel
            control={
              <Switch
                checked={rosterForm.isActive}
                onChange={(event) =>
                  setRosterForm((prev) => ({ ...prev, isActive: event.target.checked }))
                }
              />
            }
            label="Active in tournament"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleRosterDialogClose} disabled={rosterSaving}>
            Cancel
          </Button>
          <Button onClick={handleRosterSubmit} variant="contained" disabled={rosterSaving}>
            {rosterDialogMode === 'add' ? 'Add Player' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Age-based tee assignment dialog */}
      <Dialog open={ageTeeDialogOpen} onClose={() => setAgeTeeDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Assign Tees by Age</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Rules are evaluated top-to-bottom. The last matching rule wins. Players without a date of birth will be skipped.
          </Typography>
          {ageTeeRules.map((rule, idx) => (
            <Box key={idx} sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
              <TextField
                select
                label="Tee"
                size="small"
                sx={{ flex: 2 }}
                value={rule.teeId}
                onChange={e => setAgeTeeRules(prev => prev.map((r, i) => i === idx ? { ...r, teeId: e.target.value } : r))}
              >
                {courseTees.map(t => (
                  <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                ))}
              </TextField>
              <Typography sx={{ flexShrink: 0 }}>if age</Typography>
              <TextField
                select
                size="small"
                sx={{ width: 72 }}
                value={rule.operator}
                onChange={e => setAgeTeeRules(prev => prev.map((r, i) => i === idx ? { ...r, operator: e.target.value as '<' | '>=' } : r))}
              >
                <MenuItem value="<">&lt;</MenuItem>
                <MenuItem value=">=">&ge;</MenuItem>
              </TextField>
              <TextField
                size="small"
                label="Age"
                type="number"
                sx={{ width: 80 }}
                value={rule.age}
                onChange={e => setAgeTeeRules(prev => prev.map((r, i) => i === idx ? { ...r, age: e.target.value } : r))}
                inputProps={{ min: 0, max: 120 }}
              />
              <IconButton
                size="small"
                color="error"
                disabled={ageTeeRules.length === 1}
                onClick={() => setAgeTeeRules(prev => prev.filter((_, i) => i !== idx))}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => setAgeTeeRules(prev => [...prev, { teeId: courseTees[0]?.id ?? '', operator: '>=', age: '60' }])}
          >
            Add Rule
          </Button>
          <Alert severity="info" sx={{ mt: 2 }}>
            Example: <strong>Blue if age &lt; 60</strong> → <strong>White if age ≥ 60</strong> → <strong>Pink if age ≥ 70</strong>
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAgeTeeDialogOpen(false)} disabled={ageTeeApplying}>Cancel</Button>
          <Button onClick={handleApplyAgeTees} variant="contained" disabled={ageTeeApplying}>
            {ageTeeApplying ? 'Applying…' : `Apply to ${tournamentPlayers.length} Players`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast Notification */}
      <Snackbar
        open={toastState.open}
        autoHideDuration={6000}
        onClose={handleCloseToast}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert onClose={handleCloseToast} severity={toastState.severity}>
          {toastState.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TournamentTeams;