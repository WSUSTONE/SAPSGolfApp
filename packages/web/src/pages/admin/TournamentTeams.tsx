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
import { buildTeeColorMap, hexToRgb } from '../../utils/comboTeeColors';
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

// Format a SQL `time` value ("09:27:00") as a friendly tee time ("9:27 AM").
const fmtTeeTime = (t: string | null | undefined): string => {
  if (!t) return '';
  const [hStr, mStr] = t.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return '';
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${period}`;
};

const TournamentTeams: React.FC<AdminTournamentTeamsProps> = ({}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { adminService, showNotification } = useAdmin();
  const supabase = useSupabase();
  
  // State
  const [loading, setLoading] = useState<boolean>(true);
  const [tournament, setTournament] = useState<LoadedTournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [playerTeeTimes, setPlayerTeeTimes] = useState<Record<string, string>>({}); // playerId -> tee_time (earliest round)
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
  const [ageTeeAssignUnknownDob, setAgeTeeAssignUnknownDob] = useState(true);

  // Auto-build teams state
  const [autoBuildDialogOpen, setAutoBuildDialogOpen] = useState(false);
  const [autoBuildMethod, setAutoBuildMethod] = useState<'zipper' | 'bucket_random'>('zipper');
  const [autoBuildLoading, setAutoBuildLoading] = useState(false);
  // Fun-week seed (roster active-season league + Calcutta teams + snake the rest)
  const [seedDialogOpen, setSeedDialogOpen] = useState(false);
  const [seedLoading, setSeedLoading] = useState(false);
  const [seedYearEndId, setSeedYearEndId] = useState<string>('');
  const [seedTournaments, setSeedTournaments] = useState<{ id: string; name: string }[]>([]);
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
    gender: 'men' | 'women' | null;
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

      // get_course_tees omits gender, but men's/women's tees share a name with
      // different slope/rating — merge gender in by tee id so the UI can label them.
      let genderById = new Map<string, 'men' | 'women'>();
      try {
        const { data: genderRows } = await (supabase as any)
          .rpc('get_tees_for_hcp_preview', { p_course_id: courseId });
        if (Array.isArray(genderRows)) {
          genderById = new Map(
            genderRows
              .filter((t: any) => t.gender === 'men' || t.gender === 'women')
              .map((t: any) => [t.id as string, t.gender as 'men' | 'women'])
          );
        }
      } catch (_) { /* RPC unavailable — tees stay unlabelled */ }

      const teesWithGender = allCourseTees.map((t: any) => ({
        ...t,
        gender: genderById.get(t.id) ?? null,
      }));

      // Try to filter to only tees assigned to rounds of this tournament
      let roundsData: any[] | null = null;
      try {
        const { data: rtData } = await (supabase as any)
          .rpc('get_round_tees_for_tournament', { p_tournament_id: id });
        roundsData = rtData;
      } catch (_) { /* RPC not deployed yet — use all course tees */ }

      if (Array.isArray(roundsData) && roundsData.length > 0) {
        const assignedIds = new Set(roundsData.map((r: any) => r.id as string));
        const filtered = teesWithGender.filter((t: any) => assignedIds.has(t.id));
        setCourseTees(filtered.length > 0 ? filtered : teesWithGender);
      } else {
        setCourseTees(teesWithGender);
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

        // Load per-PLAYER tee times for the earliest round (shown on the roster PDF).
        // Split teams play at different tee times, so tee time is keyed by player:
        // prefer the actual playing-group tee time, falling back to the per-team
        // tee time set in Edit Round.
        try {
          const { data: roundsData } = await (supabase as any)
            .from('tournament_rounds')
            .select('id, round_number')
            .eq('tournament_id', id)
            .order('round_number', { ascending: true })
            .limit(1);
          const firstRoundId = roundsData?.[0]?.id;
          if (firstRoundId) {
            const teeMap: Record<string, string> = {}; // playerId -> tee_time
            const { data: groups } = await (supabase as any)
              .from('tournament_playing_groups')
              .select('tee_time, tournament_playing_group_players(player_id)')
              .eq('round_id', firstRoundId)
              .not('tee_time', 'is', null);
            (groups ?? []).forEach((g: any) => {
              (g.tournament_playing_group_players ?? []).forEach((gp: any) => {
                if (gp.player_id && g.tee_time) teeMap[gp.player_id] = g.tee_time;
              });
            });
            // Fallback: the per-team tee time set in Edit Round applies to that team's players
            const { data: roundTeams } = await (supabase as any)
              .from('tournament_round_teams')
              .select('team_id, tee_time')
              .eq('round_id', firstRoundId)
              .not('tee_time', 'is', null);
            const teamTime: Record<string, string> = {};
            (roundTeams ?? []).forEach((rt: any) => {
              if (rt.team_id && rt.tee_time) teamTime[rt.team_id] = rt.tee_time;
            });
            const loadedPlayers = (playersResult.success && playersResult.data)
              ? (playersResult.data as TournamentPlayerWithTee[])
              : [];
            loadedPlayers.forEach((p: any) => {
              if (!teeMap[p.player_id] && p.team_id && teamTime[p.team_id]) {
                teeMap[p.player_id] = teamTime[p.team_id];
              }
            });
            setPlayerTeeTimes(teeMap);
          }
        } catch (teeErr) {
          console.error('Failed to load player tee times:', teeErr); // non-fatal — PDF just omits tee times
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

  const calcAgeFromDob = (dob: string | null | undefined): number | null => {
    if (!dob) return null;
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (
      today.getMonth() < birth.getMonth() ||
      (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
    ) age--;
    return age;
  };

  const playersMissingDob = tournamentPlayers.filter(
    tp => calcAgeFromDob(allPlayers.find(p => p.id === tp.player_id)?.date_of_birth) === null
  ).length;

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
    let assumedYoungest = 0;
    try {
      for (const tp of tournamentPlayers) {
        const player = allPlayers.find(p => p.id === tp.player_id);
        const knownAge = calcAgeFromDob(player?.date_of_birth);
        if (knownAge === null && !ageTeeAssignUnknownDob) { skipped++; continue; }
        // An unknown age is treated as 0, which matches every "< age" rule and
        // no ">= age" rule, so the last-match-wins pass below lands it in the
        // youngest bracket without a special case.
        const age = knownAge ?? 0;
        if (knownAge === null) assumedYoungest++;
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
      const assumedNote = assumedYoungest > 0
        ? `, ${assumedYoungest} had no date of birth and were treated as the youngest rule`
        : '';
      showNotification?.(`Tees assigned: ${updated} updated, ${skipped} skipped${assumedNote}`, 'success');
      setAgeTeeDialogOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to assign tees', 'error');
    } finally {
      setAgeTeeApplying(false);
    }
  };

  const teeGenderMark = (gender: 'men' | 'women' | null | undefined): string =>
    gender === 'men' ? 'M' : gender === 'women' ? 'W' : '';

  const teeDisplayName = (tee: { name: string; gender?: 'men' | 'women' | null }): string => {
    const mark = teeGenderMark(tee.gender);
    return mark ? `${tee.name} (${mark})` : tee.name;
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

  // Open the fun-week seed dialog and load candidate year-end (draft) tournaments.
  const openSeedDialog = async () => {
    setSeedDialogOpen(true);
    try {
      const { data } = await (supabase as any)
        .from('tournaments')
        .select('id, name, uses_draft, start_date')
        .order('start_date', { ascending: false });
      const rows = (Array.isArray(data) ? data : [])
        .filter((t: any) => t.id !== id) // don't seed from itself
        .map((t: any) => ({ id: t.id, name: `${t.name}${t.uses_draft ? ' (draft)' : ''}` }));
      setSeedTournaments(rows);
    } catch {
      setSeedTournaments([]);
    }
  };

  const handleSeedFromLeague = async () => {
    if (!id) return;
    setSeedLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_seed_scramble_from_league', {
        p_tournament_id: id,
        p_year_end_tournament_id: seedYearEndId || null,
      });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      showNotification?.(
        `Seeded ${r?.rostered ?? 0} players into ${r?.total_teams ?? 0} teams ` +
        `(${r?.year_end_teams ?? 0} year-end + ${r?.snake_teams ?? 0} snake).`,
        'success'
      );
      setSeedDialogOpen(false);
      await Promise.all([refreshTeams(), refreshTournamentPlayers()]);
    } catch (err: any) {
      showToast(err.message || 'Failed to seed teams', 'error');
    } finally {
      setSeedLoading(false);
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

  const handleExportTeamsPdf = async () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 36;

    // Per-hole tee-box sources for any combo tees in use (name contains '/').
    type ComboRow = { hole: number; name: string | null; status: string };
    const comboSources = new Map<string, ComboRow[]>();
    const usedComboTeeIds = Array.from(new Set(
      tournamentPlayers.filter(p => p.is_active && p.tee_id).map(p => p.tee_id as string),
    )).filter(id => (courseTees.find(t => t.id === id)?.name ?? '').includes('/'));
    try {
      await Promise.all(usedComboTeeIds.map(async (id) => {
        const { data } = await (supabase as any).rpc('get_combo_tee_hole_sources', { p_tee_id: id });
        const rows: ComboRow[] = (Array.isArray(data) ? data : [])
          .map((r: any) => ({ hole: Number(r.hole_number), name: r.source_tee_name ?? null, status: r.match_status }))
          .sort((a: ComboRow, b: ComboRow) => a.hole - b.hole);
        comboSources.set(id, rows);
      }));
    } catch {
      /* combo guide is best-effort; skip if the fetch fails */
    }

    const contentLeft = margin;
    const contentRight = pageW - margin;
    const pad = 10;
    const headerBarH = 22;
    const rowH = 16;
    const sectionGap = 14;

    // Column x positions (Player + Team left-aligned; Tee / Idx / HCP right-aligned)
    const nameX = contentLeft + pad;
    const teamX = contentLeft + pad + 170;
    const hcpX = contentRight - pad;
    const idxX = hcpX - 44;
    const teeX = idxX - 48;
    const nameMaxW = teamX - nameX - 8;

    // Build one row per active player, tagged with their individual tee time.
    // Split teams play at different tee times, so tee time is keyed by player.
    const activeRows = tournamentPlayers
      .filter(p => p.is_active)
      .map(tp => {
        const rawIndex = tp.index_override != null
          ? tp.index_override
          : (tp.player?.index != null ? tp.player.index : null);
        const tee = courseTees.find(t => t.id === tp.tee_id);
        const adjHcp = tee && rawIndex != null
          ? Math.min(Math.round(Number(rawIndex) * 2 * (tee.slope / 113) + (tee.rating - tee.par_total)), 40)
          : null;
        return {
          name: tp.player?.name ?? 'Unknown',
          teamName: teams.find(t => t.id === tp.team_id)?.name ?? 'No team',
          teeStr: tee ? teeDisplayName(tee) : '—',
          idxStr: rawIndex != null ? (Number(rawIndex) * 2).toFixed(1) : '—',
          hcpStr: adjHcp != null ? String(adjHcp) : '—',
          teeTime: playerTeeTimes[tp.player_id] ?? '',
        };
      });

    // Group players by tee time; players without a tee time sort last.
    const groupMap = new Map<string, typeof activeRows>();
    activeRows.forEach(r => {
      const key = r.teeTime || '';
      if (!groupMap.has(key)) groupMap.set(key, []);
      groupMap.get(key)!.push(r);
    });
    const sortedKeys = Array.from(groupMap.keys()).sort((a, b) => {
      if (a === b) return 0;
      if (!a) return 1;
      if (!b) return -1;
      return a.localeCompare(b);
    });
    sortedKeys.forEach(k => groupMap.get(k)!.sort(
      (a, b) => a.teamName.localeCompare(b.teamName) || a.name.localeCompare(b.name)
    ));

    // Page title
    let y = margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(tournament!.name, pageW / 2, y, { align: 'center' });
    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    const teeTimeCount = sortedKeys.filter(k => k).length;
    doc.text(`${activeRows.length} Players  ·  ${teeTimeCount} Tee Time${teeTimeCount !== 1 ? 's' : ''}`, pageW / 2, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    y += 20;

    // Draw a section header bar + column labels at the given y; returns first row y.
    const drawSectionHeader = (label: string, count: number, atY: number): number => {
      doc.setFillColor(34, 85, 34);
      doc.roundedRect(contentLeft, atY, contentRight - contentLeft, headerBarH, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text(label, nameX, atY + 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`${count} player${count !== 1 ? 's' : ''}`, hcpX, atY + 15, { align: 'right' });

      const subY = atY + headerBarH + 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 120);
      doc.text('Player', nameX, subY + 9);
      doc.text('Team', teamX, subY + 9);
      doc.text('18h HCP', hcpX, subY + 9, { align: 'right' });
      doc.text('18h Idx', idxX, subY + 9, { align: 'right' });
      doc.text('Tee', teeX, subY + 9, { align: 'right' });
      doc.setDrawColor(200, 200, 200);
      doc.line(nameX, subY + 11, hcpX, subY + 11);
      doc.setTextColor(0, 0, 0);
      return subY + rowH;
    };

    sortedKeys.forEach(key => {
      const groupRows = groupMap.get(key)!;
      const label = key ? `Tee ${fmtTeeTime(key)}` : 'No Tee Time Assigned';

      // Ensure room for the header + at least one row before starting a section
      if (y + headerBarH + rowH * 2 > pageH - margin) {
        doc.addPage();
        y = margin;
      }
      y = drawSectionHeader(label, groupRows.length, y);

      groupRows.forEach(r => {
        if (y + rowH > pageH - margin) {
          doc.addPage();
          y = margin;
          y = drawSectionHeader(`${label} (cont.)`, groupRows.length, y);
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        const nameLine = doc.splitTextToSize(r.name, nameMaxW)[0] ?? r.name;
        doc.text(nameLine, nameX, y + 11);
        doc.setFontSize(8);
        doc.setTextColor(60, 60, 60);
        doc.text(r.teamName, teamX, y + 11);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        doc.text(r.hcpStr, hcpX, y + 11, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(60, 60, 60);
        doc.text(r.idxStr, idxX, y + 11, { align: 'right' });
        doc.text(r.teeStr, teeX, y + 11, { align: 'right' });
        y += rowH;
      });

      y += sectionGap;
    });

    // ── Combo Tee Guide — which tee box each hole plays from ──────────────────
    const combosWithData = usedComboTeeIds.filter(id => (comboSources.get(id)?.length ?? 0) > 0);
    if (combosWithData.length > 0) {
      const dotR = 3;
      const stripLeft = nameX;
      const stripRight = hcpX;
      const guideRowH = 34;

      if (y + headerBarH + 12 + combosWithData.length * guideRowH > pageH - margin) {
        doc.addPage();
        y = margin;
      }

      doc.setFillColor(34, 85, 34);
      doc.roundedRect(contentLeft, y, contentRight - contentLeft, headerBarH, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text('Combo Tee Guide — tee box played on each hole', nameX, y + 15);
      doc.setTextColor(0, 0, 0);
      y += headerBarH + 10;

      combosWithData.forEach(id => {
        if (y + guideRowH > pageH - margin) { doc.addPage(); y = margin; }
        const tee = courseTees.find(t => t.id === id);
        const rows = comboSources.get(id) ?? [];
        const colorByName = buildTeeColorMap(rows.map(r => r.name));

        // Combo name + color legend.
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        doc.text(tee?.name ?? 'Combo', nameX, y + 7);
        let lx = nameX + 96;
        colorByName.forEach((color, nm) => {
          const [r, g, b] = hexToRgb(color);
          doc.setFillColor(r, g, b);
          doc.circle(lx, y + 4, dotR, 'F');
          doc.setDrawColor(150, 150, 150);
          doc.circle(lx, y + 4, dotR, 'S');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(60, 60, 60);
          doc.text(nm, lx + 6, y + 7);
          lx += 6 + doc.getTextWidth(nm) + 14;
        });
        y += 13;

        // 18 (or 9) dots with hole numbers under them.
        const dotGap = (stripRight - stripLeft) / Math.max(rows.length, 1);
        rows.forEach((row, i) => {
          const cx = stripLeft + i * dotGap + dotGap / 2;
          const color = row.name ? (colorByName.get(row.name) ?? '#9ca3af') : '#9ca3af';
          const [r, g, b] = hexToRgb(color);
          doc.setFillColor(r, g, b);
          doc.circle(cx, y + 4, dotR, 'F');
          if (row.status !== 'ok') { doc.setDrawColor(210, 40, 40); } else { doc.setDrawColor(150, 150, 150); }
          doc.circle(cx, y + 4, dotR, 'S');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6);
          doc.setTextColor(120, 120, 120);
          doc.text(String(row.hole), cx, y + 14, { align: 'center' });
        });
        y += guideRowH;
      });
    }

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
        {!tournament.uses_draft && (
          <Button
            variant="outlined"
            startIcon={<AutoBuildIcon />}
            onClick={() => setAutoBuildDialogOpen(true)}
            disabled={tournamentPlayers.length === 0}
            sx={{ mr: 1 }}
          >
            Auto-Build Teams
          </Button>
        )}
        <Button
          variant="outlined"
          startIcon={<AutoBuildIcon />}
          onClick={openSeedDialog}
          disabled={!!(tournament as any)?.uses_draft}
          title={(tournament as any)?.uses_draft ? 'Disabled on draft tournaments — seeding would delete drafted teams' : undefined}
          sx={{ mr: 1 }}
        >
          Seed Fun Week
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
                          ? <Chip size="small" label={teeDisplayName(tee)} sx={{ fontWeight: 600, fontSize: '0.7rem' }} />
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

      {/* Seed Fun Week Dialog */}
      <Dialog open={seedDialogOpen} onClose={() => setSeedDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AutoBuildIcon color="primary" />
          Seed Fun Week from League
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning" icon={<WarningIcon />} sx={{ mb: 2 }}>
            Rosters <strong>every active-season team player</strong> into this tournament, then <strong>rebuilds all teams</strong>:
            year-end (Calcutta) teams are recreated for their members, and everyone else is snake-drafted by index into
            balanced 4-person teams. Deletes existing teams here first — cannot be undone.
          </Alert>
          <Typography variant="subtitle2" gutterBottom>Year-end team source (optional)</Typography>
          <TextField
            select
            fullWidth
            value={seedYearEndId}
            onChange={(e) => setSeedYearEndId(e.target.value)}
            helperText="Players on one of this tournament's teams keep that 4-some. Leave blank to snake everyone by index."
          >
            <MenuItem value=""><em>None — snake everyone by index</em></MenuItem>
            {seedTournaments.map((t) => (
              <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSeedDialogOpen(false)} disabled={seedLoading}>Cancel</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleSeedFromLeague}
            disabled={seedLoading}
            startIcon={seedLoading ? <CircularProgress size={16} /> : <AutoBuildIcon />}
          >
            Seed Teams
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
                return `Age suggestion: ${tee ? teeDisplayName(tee) : 'forward tee'} (65+)`;
              })()}
            >
              <MenuItem value="">Not assigned</MenuItem>
              {courseTees.map((tee) => (
                <MenuItem key={tee.id} value={tee.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <span>{tee.name}</span>
                    {tee.gender && (
                      <Typography
                        variant="caption"
                        fontWeight={700}
                        color={tee.gender === 'men' ? 'primary' : 'secondary'}
                      >
                        {teeGenderMark(tee.gender)}
                      </Typography>
                    )}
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
            Rules are evaluated top-to-bottom. The last matching rule wins.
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
                  <MenuItem key={t.id} value={t.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <span>{t.name}</span>
                      {t.gender && (
                        <Typography
                          variant="caption"
                          fontWeight={700}
                          color={t.gender === 'men' ? 'primary' : 'secondary'}
                        >
                          {teeGenderMark(t.gender)}
                        </Typography>
                      )}
                      <Typography variant="caption" color="text.secondary">
                        {`${t.slope}/${t.rating}`}
                      </Typography>
                    </Box>
                  </MenuItem>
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

          {playersMissingDob > 0 && (
            <Alert severity={ageTeeAssignUnknownDob ? 'warning' : 'info'} sx={{ mt: 2 }}>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <strong>{playersMissingDob}</strong> of {tournamentPlayers.length} players have no date of birth.
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={ageTeeAssignUnknownDob}
                    onChange={(event) => setAgeTeeAssignUnknownDob(event.target.checked)}
                  />
                }
                label={
                  <Typography variant="body2">
                    {ageTeeAssignUnknownDob
                      ? 'Treat them as the youngest rule'
                      : 'Skip them (assign their tees by hand)'}
                  </Typography>
                }
              />
            </Alert>
          )}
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