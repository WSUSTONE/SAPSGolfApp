import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  Paper,
  Switch,
  Tooltip,
  Chip,
  Alert,
  FormControlLabel,
  Popover,
  Divider,
  Avatar,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  Add as AddIcon,
  People as PeopleIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Timeline as TimelineIcon,
  GolfCourse as GolfCourseIcon,
  MergeType as MergeIcon,
  AttachMoney as DuesIcon,
  MoneyOff as UnpaidIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import type { TableColumn } from '../../common/ResponsiveTable';
import TableActions, { createEditAction, createDeleteAction } from '../../common/TableActions';
import ResponsiveDialog from '../../common/ResponsiveDialog';
import { ResponsiveTextField, ResponsiveFormGrid, FormActions } from '../../common/ResponsiveForm';
import {
  adminPanelPaperSx,
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import { getAdminButtonStyles } from '../../common/adminThemeColors';
import { Player } from '@saps-golf/core';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import PlayerRoundsManagement from './PlayerRoundsManagement';
import { RookieChip } from '../../../../components/RookieChip';
import { PlayerTeePreferences } from '../../../player/PlayerTeePreferences';

// Helper function to calculate age from date of birth
const calculateAge = (dateOfBirth: string | null): number | null => {
  if (!dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  const age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    return age - 1;
  }
  return age;
};

// Helper function to get tee eligibility text
const getTeeEligibilityText = (age: number | null): string => {
  if (age === null) return '';
  if (age >= 70) return '(Eligible: Grey tees 70+)';
  if (age >= 60) return '(Eligible: Light Blue tees 60+)';
  const yearsToLightBlue = 60 - age;
  return `(${yearsToLightBlue} years to Light Blue tees)`;
};

type SideGamesState = {
  playerId: string;
  inPotGame: boolean;
  inKpGame: boolean;
  hasPaid: boolean;
  amountPaid: number;
};

const defaultSideGamesState: SideGamesState = {
  playerId: '',
  inPotGame: false,
  inKpGame: false,
  hasPaid: false,
  amountPaid: 0,
};

type SignupRecord = { id: string; player_id: string; paid_in_full: boolean; amount_paid: number };
type TeePrefRecord = { player_id: string; preferred_tee_name: string; preferred_position_group?: number | null; use_age_adjusted_tee: boolean };
type PlayerWithYearJoined = Player & {
  year_joined?: number | null;
  skipped_years?: number[] | null;
  first_name?: string | null;
  last_name?: string | null;
};

const TEE_COLORS: Record<string, string> = {
  Blue: '#1565c0',
  White: '#9e9e9e',
  Yellow: '#f9a825',
  'Light Blue': '#4fc3f7',
  'Grey': '#616161',
  'Gray': '#616161',
};

const getInitials = (name: string): string => {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
};

const statCardSx = (theme: any) => ({
  p: 2.25,
  borderRadius: 3,
  border: '1px solid',
  borderColor: theme.palette.mode === 'dark' ? alpha('#475569', 0.2) : alpha('#1f2937', 0.08),
  display: 'flex',
  alignItems: 'center',
  gap: 2,
  background: theme.palette.mode === 'dark'
    ? `linear-gradient(155deg, ${alpha('#1e293b', 0.96)} 10%, ${alpha('#0f172a', 0.92)} 100%)`
    : `linear-gradient(155deg, ${alpha('#ffffff', 0.96)} 10%, ${alpha('#f8fafc', 0.92)} 100%)`,
  boxShadow: `0 8px 24px ${alpha('#0f172a', 0.08)}`,
});

const PlayerManagement: React.FC = () => {
  const { adminService, players, seasons, playerSideGames, fetchData, showNotification, showConfirmDialog, handleDeleteItem } = useAdmin();
  const supabase = useSupabase();
  const navigate = useNavigate();
  const theme = useTheme();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentPlayer, setCurrentPlayer] = useState<Partial<PlayerWithYearJoined>>({});
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortField, setSortField] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [currentSideGames, setCurrentSideGames] = useState<SideGamesState>(defaultSideGamesState);
  
  // Rounds management state
  const [roundsDialogOpen, setRoundsDialogOpen] = useState(false);
  const [selectedPlayerForRounds, setSelectedPlayerForRounds] = useState<Player | null>(null);
  
  // Tee preferences management state
  const [teePrefsDialogOpen, setTeePrefsDialogOpen] = useState(false);
  const [selectedPlayerForTeePrefs, setSelectedPlayerForTeePrefs] = useState<Player | null>(null);

  // Get active season for tee preferences
  const activeSeason = seasons.find(season => season.is_active);
  const activeSeasonId = activeSeason?.id;

  // Season signups (dues) state — keyed by player_id
  const [signups, setSignups] = useState<Record<string, SignupRecord>>({});
  const [currentDues, setCurrentDues] = useState<{ paidInFull: boolean; amountPaid: number }>({ paidInFull: false, amountPaid: 0 });

  // Dues popover state for inline editing
  const [duesAnchorEl, setDuesAnchorEl] = useState<HTMLElement | null>(null);
  const [duesPopoverPlayer, setDuesPopoverPlayer] = useState<PlayerWithYearJoined | null>(null);
  const [duesPopoverAmount, setDuesPopoverAmount] = useState<string>('');
  const [duesPopoverPaid, setDuesPopoverPaid] = useState<boolean>(false);
  const [duesSaving, setDuesSaving] = useState(false);
  const [joinYearAnchorEl, setJoinYearAnchorEl] = useState<HTMLElement | null>(null);
  const [joinYearPopoverPlayer, setJoinYearPopoverPlayer] = useState<PlayerWithYearJoined | null>(null);
  const [joinYearInput, setJoinYearInput] = useState<string>('');
  const [joinYearSkippedInput, setJoinYearSkippedInput] = useState<string>('');
  const [joinYearSaving, setJoinYearSaving] = useState(false);

  // Side games popover state for inline editing
  const [sgAnchorEl, setSgAnchorEl] = useState<HTMLElement | null>(null);
  const [sgPopoverPlayer, setSgPopoverPlayer] = useState<PlayerWithYearJoined | null>(null);
  const [sgInPot, setSgInPot] = useState(false);
  const [sgInKp, setSgInKp] = useState(false);
  const [sgHasPaid, setSgHasPaid] = useState(false);
  const [sgAmountPaid, setSgAmountPaid] = useState('');
  const [sgSaving, setSgSaving] = useState(false);

  const handleOpenSgPopover = (e: React.MouseEvent<HTMLElement>, player: PlayerWithYearJoined) => {
    e.stopPropagation();
    const sg = playerSideGames.find(item => item.player_id === player.id);
    setSgPopoverPlayer(player);
    setSgInPot(sg?.in_pot_game ?? false);
    setSgInKp(sg?.in_kp_game ?? false);
    setSgHasPaid(sg?.has_paid ?? false);
    setSgAmountPaid(sg?.amount_paid ? sg.amount_paid.toString() : '');
    setSgAnchorEl(e.currentTarget);
  };

  const handleCloseSgPopover = () => {
    setSgAnchorEl(null);
    setSgPopoverPlayer(null);
    setSgSaving(false);
  };

  const handleSaveSgPopover = async () => {
    if (!adminService || !sgPopoverPlayer) return;
    setSgSaving(true);
    const amount = parseFloat(sgAmountPaid) || 0;
    try {
      const result = await adminService.setPlayerSideGames({
        playerId: sgPopoverPlayer.id,
        inPotGame: sgInPot,
        inKpGame: sgInKp,
        hasPaid: sgHasPaid,
        amountPaid: amount,
      });
      if (!result.success) throw new Error(result.error?.message ?? 'Failed to save side games');
      await fetchData();
      showNotification('Side games updated', 'success');
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Failed to save side games', 'error');
    }
    handleCloseSgPopover();
  };

  const handleOpenDuesPopover = (e: React.MouseEvent<HTMLElement>, player: PlayerWithYearJoined) => {
    e.stopPropagation();
    const signup = signups[player.id];
    setDuesPopoverPlayer(player);
    setDuesPopoverAmount(signup?.amount_paid?.toString() ?? '0');
    setDuesPopoverPaid(signup?.paid_in_full ?? false);
    setDuesAnchorEl(e.currentTarget);
  };

  const handleCloseDuesPopover = () => {
    setDuesAnchorEl(null);
    setDuesPopoverPlayer(null);
    setDuesSaving(false);
  };

  const handleSaveDuesPopover = async () => {
    if (!supabase || !activeSeasonId || !duesPopoverPlayer) return;
    setDuesSaving(true);
    const amount = parseFloat(duesPopoverAmount) || 0;
    console.log('[Dues] Calling admin_update_player_dues RPC:', {
      p_player_id: duesPopoverPlayer.id,
      p_season_id: activeSeasonId,
      p_paid_in_full: duesPopoverPaid,
      p_amount_paid: amount,
    });
    const { data, error } = await supabase.rpc('admin_update_player_dues' as any, {
      p_player_id: duesPopoverPlayer.id,
      p_season_id: activeSeasonId,
      p_paid_in_full: duesPopoverPaid,
      p_amount_paid: amount,
    });
    console.log('[Dues] RPC response:', { data, error });
    const result = data as any;
    if (!error && result?.success) {
      setSignups(prev => ({
        ...prev,
        [duesPopoverPlayer.id]: {
          id: result.signup_id,
          player_id: duesPopoverPlayer.id,
          paid_in_full: duesPopoverPaid,
          amount_paid: amount,
        },
      }));
    } else {
      showNotification(result?.message || error?.message || 'Failed to save dues', 'error');
    }
    handleCloseDuesPopover();
  };

  const handleOpenJoinYearPopover = (e: React.MouseEvent<HTMLElement>, player: PlayerWithYearJoined) => {
    e.stopPropagation();
    setJoinYearPopoverPlayer(player);
    setJoinYearInput(player.year_joined != null ? String(player.year_joined) : '');
    setJoinYearSkippedInput(
      Array.isArray(player.skipped_years)
        ? [...player.skipped_years].sort((a, b) => a - b).join(', ')
        : ''
    );
    setJoinYearAnchorEl(e.currentTarget);
  };

  const handleCloseJoinYearPopover = () => {
    setJoinYearAnchorEl(null);
    setJoinYearPopoverPlayer(null);
    setJoinYearInput('');
    setJoinYearSkippedInput('');
    setJoinYearSaving(false);
  };

  const handleSaveJoinYearPopover = async () => {
    if (!supabase || !joinYearPopoverPlayer) return;
    setJoinYearSaving(true);
    const trimmed = joinYearInput.trim();
    const parsedYear = trimmed === '' ? null : parseInt(trimmed, 10);
    const parsedSkippedYears = Array.from(
      new Set(
        joinYearSkippedInput
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean)
          .map((value) => parseInt(value, 10))
      )
    ).sort((a, b) => a - b);
    const currentYear = new Date().getFullYear();

    if (parsedYear != null && (Number.isNaN(parsedYear) || parsedYear < 1900 || parsedYear > currentYear + 1)) {
      showNotification(`Year joined must be between 1900 and ${currentYear + 1}`, 'error');
      setJoinYearSaving(false);
      return;
    }

    if (parsedSkippedYears.some((year) => Number.isNaN(year) || year < 1900 || year > currentYear + 1)) {
      showNotification(`Skipped years must be between 1900 and ${currentYear + 1}`, 'error');
      setJoinYearSaving(false);
      return;
    }

    if (parsedYear != null && parsedSkippedYears.some((year) => year < parsedYear)) {
      showNotification('Skipped years cannot be earlier than year joined', 'error');
      setJoinYearSaving(false);
      return;
    }

    const { data, error } = await supabase.rpc('admin_update_player' as any, {
      p_player_id: joinYearPopoverPlayer.id,
      p_year_joined: parsedYear,
      p_skipped_years: parsedSkippedYears,
    });

    if (error) {
      showNotification(error.message || 'Failed to save year joined', 'error');
      setJoinYearSaving(false);
      return;
    }

    const updatedPlayer = Array.isArray(data) ? data[0] : data;
    if (!updatedPlayer) {
      showNotification('No player was updated', 'error');
      setJoinYearSaving(false);
      return;
    }

    await fetchData();
    showNotification(`${joinYearPopoverPlayer.name} tenure years updated`, 'success');
    handleCloseJoinYearPopover();
  };

  // Tee preferences state — keyed by player_id
  const [teePrefs, setTeePrefs] = useState<Record<string, TeePrefRecord>>({});

  const loadSignupsAndTeePrefs = React.useCallback(async () => {
    if (!supabase || !activeSeasonId) return;
    // Load signups
    const { data: signupData, error: signupErr } = await supabase
      .from('season_signups')
      .select('id, player_id, paid_in_full, amount_paid')
      .eq('season_id', activeSeasonId);
    if (!signupErr && signupData) {
      const map: Record<string, SignupRecord> = {};
      for (const row of signupData as SignupRecord[]) map[row.player_id] = row;
      setSignups(map);
    }
    // Load tee preferences via admin RPC (bypasses RLS) — same source as
    // HandicapManagement. Only show a tee when the player opted in to
    // age-adjusted tees; otherwise show Default.
    const { data: prefData, error: prefErr } = await (supabase as any)
      .rpc('get_season_tee_prefs_admin', { p_season_id: activeSeasonId });
    if (!prefErr && prefData) {
      const map: Record<string, TeePrefRecord> = {};
      for (const row of prefData as any[]) {
        if (!row.use_age_adjusted_tee) continue;
        // Resolve display name: stored name or derive from position group
        let teeName = row.preferred_tee_name;
        if (!teeName && row.preferred_position_group) {
          teeName = row.preferred_position_group === 3 ? 'Grey' : 'Light Blue';
        }
        if (teeName) {
          map[row.player_id] = {
            player_id: row.player_id,
            preferred_tee_name: teeName,
            preferred_position_group: row.preferred_position_group,
            use_age_adjusted_tee: true
          };
        }
      }
      setTeePrefs(map);
    } else if (prefErr) {
      console.error('[Tee Prefs] Error loading:', prefErr);
    }
  }, [supabase, activeSeasonId]);

  React.useEffect(() => { loadSignupsAndTeePrefs(); }, [loadSignupsAndTeePrefs]);

  const handleSaveDues = async (playerId: string) => {
    if (!supabase || !activeSeasonId) return;
    if (!currentDues.paidInFull && currentDues.amountPaid === 0 && !signups[playerId]) return;
    const { data, error } = await supabase.rpc('admin_update_player_dues' as any, {
      p_player_id: playerId,
      p_season_id: activeSeasonId,
      p_paid_in_full: currentDues.paidInFull,
      p_amount_paid: currentDues.amountPaid,
    });
    const result = data as any;
    if (!error && result?.success) {
      setSignups(prev => ({
        ...prev,
        [playerId]: {
          id: result.signup_id,
          player_id: playerId,
          paid_in_full: currentDues.paidInFull,
          amount_paid: currentDues.amountPaid,
        },
      }));
    }
  };

  const handleSort = (field: string) => {
    setSortDirection(prev => sortField === field ? (prev === 'asc' ? 'desc' : 'asc') : 'asc');
    setSortField(field);
  };

  // Define table columns
  const playerColumns: TableColumn<PlayerWithYearJoined>[] = [
    {
      id: 'name',
      label: 'Name',
      priority: 'high',
      minWidth: 150,
      sortable: true,
      format: (value, player) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ bgcolor: 'primary.main', width: 32, height: 32, fontSize: '0.75rem' }}>
            {getInitials(player?.name ?? '')}
          </Avatar>
          <Typography variant="body2" fontWeight={500}>{value as string}</Typography>
          {player?.year_joined === new Date().getFullYear() && <RookieChip />}
        </Box>
      ),
    },
    {
      id: 'email',
      label: 'Email',
      priority: 'high',
      minWidth: 200,
      sortable: true,
    },
    {
      id: 'index',
      label: 'Handicap',
      priority: 'medium',
      minWidth: 100,
      sortable: true,
      format: (value) => value || '-',
    },
    {
      id: 'age',
      label: 'Age / Tee',
      priority: 'low',
      minWidth: 180,
      format: (_, player) => {
        const age = calculateAge(player.date_of_birth);
        const pref = teePrefs[player.id];
        const teeName = pref?.preferred_tee_name || null;
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box>
              {age !== null ? (
                <Typography variant="body2" component="div">
                  {age} yrs
                </Typography>
              ) : (
                <Typography variant="body2" color="text.secondary" component="div">—</Typography>
              )}
            </Box>
            <Tooltip title={pref?.preferred_position_group ? `Group ${pref.preferred_position_group}` : 'Position default'}>
              <Chip
                label={teeName || 'Default'}
                size="small"
                sx={{
                  fontWeight: 'bold',
                  color: teeName ? '#fff' : 'text.secondary',
                  bgcolor: teeName ? TEE_COLORS[teeName] || 'grey.500' : 'action.hover',
                  border: teeName ? 'none' : '1px dashed',
                  borderColor: 'divider',
                  minWidth: 64,
                  cursor: 'help',
                }}
              />
            </Tooltip>
          </Box>
        );
      },
    },
    {
      id: 'tee_time_preference',
      label: 'Tee Pref',
      priority: 'low',
      align: 'center',
      minWidth: 130,
      format: (_, player) => {
        const pref = player.tee_time_preference;
        if (!pref) return <Typography variant="body2" color="text.secondary">—</Typography>;
        const config: Record<string, { label: string; color: string; bg: string }> = {
          dont_care:  { label: "Don't Care", color: '#fff', bg: '#9e9e9e' },
          before_4pm: { label: 'Before 4 PM', color: '#fff', bg: '#e65100' },
          after_4pm:  { label: 'After 4 PM',  color: '#fff', bg: '#1565c0' },
          other:      { label: 'Other',        color: '#fff', bg: '#6a1b9a' },
        };
        const c = config[pref];
        if (!c) return null;
        const chip = (
          <Chip
            label={c.label}
            size="small"
            sx={{ bgcolor: c.bg, color: c.color, fontWeight: 500 }}
          />
        );
        if (pref === 'other' && player.tee_time_preference_note) {
          return <Tooltip title={player.tee_time_preference_note} arrow>{chip}</Tooltip>;
        }
        return chip;
      },
    },
    {
      id: 'year_joined',
      label: 'Tenure',
      priority: 'medium',
      align: 'center',
      minWidth: 120,
      sortable: true,
      format: (_, player) => (
        <Tooltip
          title={
            Array.isArray(player.skipped_years) && player.skipped_years.length > 0
              ? `Year joined: ${player.year_joined ?? '—'} • Skipped: ${player.skipped_years.join(', ')}`
              : 'Click to edit year joined/skipped years'
          }
        >
          <Chip
            label={
              Array.isArray(player.skipped_years) && player.skipped_years.length > 0
                ? `${player.year_joined ?? '—'} (-${player.skipped_years.length})`
                : (player.year_joined ?? '—')
            }
            size="small"
            onClick={(e) => handleOpenJoinYearPopover(e, player)}
            variant={player.year_joined ? 'filled' : 'outlined'}
            color={player.year_joined ? 'primary' : 'default'}
          />
        </Tooltip>
      ),
    },
    {
      id: 'is_active',
      label: 'Status',
      priority: 'high',
      align: 'center',
      minWidth: 120,
      sortable: true,
      format: (_, player) => (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
          <Tooltip title={player.is_active ? 'Click to deactivate (exclude from draft)' : 'Click to activate (include in draft)'}>
            <Switch
              checked={player.is_active}
              onChange={() => handleToggleActive(player)}
              color="success"
              size="small"
            />
          </Tooltip>
          <Chip 
            label={player.is_active ? 'Active' : 'Inactive'} 
            color={player.is_active ? 'success' : 'default'}
            size="small"
          />
        </Box>
      ),
      mobileLabel: 'Status',
    },
    {
      id: 'id',
      label: activeSeason ? `Dues (${activeSeason.name})` : 'Dues',
      priority: 'medium',
      align: 'center',
      minWidth: 130,
      format: (_, player) => {
        const signup = signups[player.id];
        const paid = signup?.paid_in_full ?? false;
        const amount = signup?.amount_paid ?? 0;
        const hasSignup = !!signup;
        return (
          <Tooltip title="Click to edit dues">
            <Box
              onClick={(e) => handleOpenDuesPopover(e, player)}
              sx={{ cursor: 'pointer', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}
            >
              <Chip
                label={paid ? 'Paid in Full' : hasSignup && amount > 0 ? 'Partial' : 'Unpaid'}
                color={paid ? 'success' : hasSignup && amount > 0 ? 'info' : 'warning'}
                size="small"
                icon={paid ? <DuesIcon /> : <UnpaidIcon />}
              />
              {hasSignup && amount > 0 && (
                <Typography variant="caption" color="text.secondary">${amount.toFixed(2)}</Typography>
              )}
            </Box>
          </Tooltip>
        );
      },
    },
    {
      id: 'side_games' as any,
      label: activeSeason ? `Side Games (${activeSeason.name})` : 'Side Games',
      priority: 'medium',
      align: 'center',
      minWidth: 140,
      format: (_, player) => {
        const sg = playerSideGames.find(item => item.player_id === player.id);
        const inPot = sg?.in_pot_game ?? false;
        const inKp = sg?.in_kp_game ?? false;
        if (!inPot && !inKp) {
          return (
            <Tooltip title="Click to manage side games">
              <Chip
                label="None"
                size="small"
                variant="outlined"
                onClick={(e) => handleOpenSgPopover(e, player)}
                sx={{ cursor: 'pointer' }}
              />
            </Tooltip>
          );
        }
        return (
          <Tooltip title="Click to manage side games">
            <Box
              onClick={(e) => handleOpenSgPopover(e, player)}
              sx={{ cursor: 'pointer', display: 'inline-flex', gap: 0.5, flexWrap: 'wrap', justifyContent: 'center' }}
            >
              {inPot && <Chip label="Pot" size="small" color="primary" />}
              {inKp && <Chip label="KP" size="small" color="secondary" />}
              {sg?.has_paid && <Chip label="Paid" size="small" color="success" />}
            </Box>
          </Tooltip>
        );
      },
    },
  ];

  // Calculate counts
  const totalPlayers = players.length;
  const activePlayers = players.filter(p => p.is_active).length;
  const inactivePlayers = totalPlayers - activePlayers;

  // Filter players based on active status (text search handled by SearchableTable)
  const filteredPlayers = (players as PlayerWithYearJoined[])
    .filter(player => {
      return activeFilter === 'all' ? true :
        activeFilter === 'active' ? player.is_active :
        !player.is_active;
    })
    .sort((a, b) => {
      const dir = sortDirection === 'asc' ? 1 : -1;
      const aVal = a[sortField as keyof Player];
      const bVal = b[sortField as keyof Player];
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return aVal.localeCompare(bVal) * dir;
      }
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return (aVal - bVal) * dir;
      }
      if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
        return (Number(bVal) - Number(aVal)) * dir;
      }
      return 0;
    });

  // Open dialog for adding or editing a player
  const handleOpenDialog = (player?: PlayerWithYearJoined) => {
    if (player) {
      setCurrentPlayer({ ...player });
      setEditMode(true);
      const sideGames = playerSideGames.find(item => item.player_id === player.id);
      setCurrentSideGames({
        playerId: player.id,
        inPotGame: sideGames?.in_pot_game ?? false,
        inKpGame: sideGames?.in_kp_game ?? false,
        hasPaid: sideGames?.has_paid ?? false,
        amountPaid: sideGames?.amount_paid ?? 0,
      });
      const signup = signups[player.id];
      setCurrentDues({
        paidInFull: signup?.paid_in_full ?? false,
        amountPaid: signup?.amount_paid ?? 0,
      });
    } else {
      setCurrentPlayer({ name: '', first_name: '', last_name: '', email: '', index: 0, year_joined: null });
      setEditMode(false);
      setCurrentSideGames(defaultSideGamesState);
      setCurrentDues({ paidInFull: false, amountPaid: 0 });
    }
    setOpenDialog(true);
  };

  // Close the dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setCurrentPlayer({});
    setCurrentSideGames(defaultSideGamesState);
  };

  // Save the player (create or update)
  const handleSavePlayer = async () => {
    if (!adminService) {
      showNotification('Admin service is not available', 'error');
      return;
    }

    // Validate required fields
    if ((!currentPlayer.first_name && !currentPlayer.name) || !currentPlayer.email) {
      showNotification('First name and email are required', 'error');
      return;
    }

    try {
      let result;
      
      let savedPlayerId: string | undefined = undefined;
      if (editMode && currentPlayer.id) {
        // Prepare update data
        const derivedName = currentPlayer.first_name && currentPlayer.last_name
          ? `${currentPlayer.first_name} ${currentPlayer.last_name}`.trim()
          : currentPlayer.first_name || currentPlayer.name || '';
        const updateData = {
          name: derivedName,
          email: currentPlayer.email,
          phone: currentPlayer.phone || undefined,
          index: currentPlayer.index || 0,
          date_of_birth: currentPlayer.date_of_birth || undefined,
          year_joined: currentPlayer.year_joined ?? null,
          skipped_years: currentPlayer.skipped_years ?? undefined,
          discord_handle: currentPlayer.discord_handle || null,
          updated_at: new Date().toISOString()
        };
        
        // Try using RPC function for admin update (bypasses RLS)
        if (supabase) {
          const { data: rpcResult, error: rpcError } = await supabase
            .rpc('admin_update_player' as any, {
              p_player_id: currentPlayer.id,
              p_name: updateData.name,
              p_first_name: currentPlayer.first_name || undefined,
              p_last_name: currentPlayer.last_name || undefined,
              p_email: updateData.email,
              p_phone: updateData.phone,
              p_index: updateData.index,
              p_date_of_birth: updateData.date_of_birth,
              p_year_joined: updateData.year_joined,
              p_skipped_years: updateData.skipped_years
            });

          if (rpcError) {
            // If RPC doesn't exist, fall back to direct update
            if (rpcError.code === '42883') { // function does not exist
              const { data: directResult, error: directError } = await supabase
                .from('players')
                .update(updateData)
                .eq('id', currentPlayer.id)
                .select();

              if (directError) {
                result = { success: false, error: directError };
              } else if (!directResult || directResult.length === 0) {
                result = { 
                  success: false, 
                  error: new Error(`No player found with ID ${currentPlayer.id} or update blocked by RLS policy`) 
                };
              } else {
                result = { success: true, data: directResult[0] };
              }
            } else {
              result = { success: false, error: rpcError };
            }
          } else {
            result = { success: true, data: rpcResult };
          }
          if (result.success) {
            savedPlayerId = currentPlayer.id;
          }
        } else {
          // Fallback to admin service
          result = await adminService.updatePlayer(currentPlayer.id, updateData as any);
          if (result.success) {
            savedPlayerId = currentPlayer.id;
          }
        }
      } else {
        // Create new player
        const newName = currentPlayer.first_name && currentPlayer.last_name
          ? `${currentPlayer.first_name} ${currentPlayer.last_name}`.trim()
          : currentPlayer.first_name || currentPlayer.name || '';
        result = await adminService.createPlayer({
          name: newName,
          first_name: currentPlayer.first_name || undefined,
          last_name: currentPlayer.last_name || undefined,
          email: currentPlayer.email,
          index: currentPlayer.index || 0,
          phone: currentPlayer.phone || null,
          date_of_birth: currentPlayer.date_of_birth || null,
          year_joined: currentPlayer.year_joined ?? null,
          is_active: true
        } as any);
      }

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to save player');
      }

      if (!savedPlayerId) {
        const savedPlayer = result.data as Player | null;
        savedPlayerId = savedPlayer?.id;
      }

      if (savedPlayerId) {
        await handleSaveDues(savedPlayerId);
        const hasSgData = currentSideGames.inPotGame || currentSideGames.inKpGame
          || currentSideGames.hasPaid || currentSideGames.amountPaid > 0;
        if (hasSgData) {
          const sgResult = await adminService.setPlayerSideGames({
            playerId: savedPlayerId,
            inPotGame: currentSideGames.inPotGame,
            inKpGame: currentSideGames.inKpGame,
            hasPaid: currentSideGames.hasPaid,
            amountPaid: currentSideGames.amountPaid,
          });
          if (!sgResult.success) {
            showNotification(sgResult.error?.message || 'Side games save failed', 'warning');
          }
        }
      }

      await fetchData();
      await loadSignupsAndTeePrefs();
      showNotification(
        `Player ${editMode ? 'updated' : 'created'} successfully`, 
        'success'
      );
      handleCloseDialog();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save player';
      showNotification(errorMessage, 'error');
    }
  };

  // Handle delete confirmation
  const handleDeletePlayer = async (id: string, name: string) => {
    const confirmed = await showConfirmDialog(
      'Delete Player',
      `Are you sure you want to delete "${name}"? This action cannot be undone.`
    );

    if (!confirmed) return;
    await handleDeleteItem(id, 'player');
  };

  // Handle rounds management
  const handleOpenRoundsDialog = (player: Player) => {
    setSelectedPlayerForRounds(player);
    setRoundsDialogOpen(true);
  };

  const handleCloseRoundsDialog = () => {
    setRoundsDialogOpen(false);
    setSelectedPlayerForRounds(null);
  };

  const handleOpenTeePrefsDialog = (player: Player) => {
    setSelectedPlayerForTeePrefs(player);
    setTeePrefsDialogOpen(true);
  };

  const handleCloseTeePrefsDialog = () => {
    setTeePrefsDialogOpen(false);
    setSelectedPlayerForTeePrefs(null);
  };

  // Toggle player active status using RPC
  const handleToggleActive = async (player: Player) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    try {
      const { data, error } = await supabase.rpc('update_player_active_status' as any, {
        p_player_id: player.id,
        p_is_active: !player.is_active
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string };
      if (!result.success) {
        throw new Error(result.error || 'Failed to update player status');
      }

      await fetchData();
      showNotification(
        `${player.name} ${!player.is_active ? 'activated' : 'deactivated'} successfully`,
        'success'
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to toggle player status';
      showNotification(errorMessage, 'error');
    }
  };

  return (
    <>
      <AdminHero
        title="Player Management"
        subtitle="Manage roster health, profiles, dues, and side games from one place"
        actions={
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<MergeIcon />}
              onClick={() => navigate('/admin/players/merge')}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Merge Players
            </Button>
            <Button
              variant="contained"
              color="inherit"
              startIcon={<AddIcon />}
              onClick={() => handleOpenDialog()}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              Add Player
            </Button>
          </Box>
        }
      />

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <Paper sx={statCardSx(theme)}>
            <PeopleIcon sx={{ fontSize: 38, color: 'primary.main' }} />
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }}>{totalPlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Total Players</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper sx={statCardSx(theme)}>
            <CheckCircleIcon sx={{ fontSize: 38, color: 'success.main' }} />
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }} color="success.main">{activePlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Active Players</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper sx={statCardSx(theme)}>
            <CancelIcon sx={{ fontSize: 38, color: 'text.disabled' }} />
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }} color="text.secondary">{inactivePlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Inactive Players</Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      <Paper
        elevation={0}
        sx={adminPanelPaperSx}
      >
        {/* Filter Buttons */}
        <Box sx={{ mb: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Chip
            label="All Players"
            icon={<PeopleIcon />}
            onClick={() => setActiveFilter('all')}
            color={activeFilter === 'all' ? 'primary' : 'default'}
            variant={activeFilter === 'all' ? 'filled' : 'outlined'}
            sx={{ borderRadius: 2 }}
          />
          <Chip
            label={`Active (${activePlayers})`}
            icon={<CheckCircleIcon />}
            onClick={() => setActiveFilter('active')}
            color={activeFilter === 'active' ? 'success' : 'default'}
            variant={activeFilter === 'active' ? 'filled' : 'outlined'}
            sx={{ borderRadius: 2 }}
          />
          <Chip
            label={`Inactive (${inactivePlayers})`}
            icon={<CancelIcon />}
            onClick={() => setActiveFilter('inactive')}
            color={activeFilter === 'inactive' ? 'default' : 'default'}
            variant={activeFilter === 'inactive' ? 'filled' : 'outlined'}
            sx={{ borderRadius: 2 }}
          />
        </Box>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          Showing {filteredPlayers.length} of {totalPlayers} players
        </Typography>
      </Paper>

      {/* Players Table */}
      <Paper
        elevation={0}
        sx={(theme) => ({
          ...adminTableSurfaceSx(theme),
          p: { xs: 1, md: 1.5 },
        })}
      >
        <SearchableTable
          columns={playerColumns}
          data={filteredPlayers}
          keyField="id"
          searchFields={['name', 'email', 'phone']}
          searchPlaceholder="Search by name, email, or phone..."
          maxHeight={560}
          emptyMessage="No players found"
          mobileCardTitle={(player: any) => player.name}
          mobileCardSubtitle={(player: any) => player.email}
          sortField={sortField}
          sortDirection={sortDirection}
          onSort={handleSort}
          renderActions={(player: any) => (
            <TableActions
              actions={[
                createEditAction(() => handleOpenDialog(player)),
                {
                  icon: <GolfCourseIcon />,
                  label: 'Tee Preferences',
                  onClick: () => handleOpenTeePrefsDialog(player),
                  color: 'secondary',
                },
                {
                  icon: <TimelineIcon />,
                  label: 'Manage Rounds',
                  onClick: () => handleOpenRoundsDialog(player),
                  color: 'primary',
                },
                createDeleteAction(() => handleDeletePlayer(player.id, player.name)),
              ]}
            />
          )}
        />
      </Paper>

      {/* Player Dialog */}
      <ResponsiveDialog
        open={openDialog}
        onClose={handleCloseDialog}
        title={editMode ? 'Edit Player' : 'Add Player'}
        actions={
          <FormActions
            onCancel={handleCloseDialog}
            onSubmit={handleSavePlayer}
            submitLabel="Save Player"
          />
        }
      >
        <ResponsiveFormGrid spacing={2}>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="First Name"
              value={currentPlayer.first_name || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, first_name: value })}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Last Name"
              value={currentPlayer.last_name || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, last_name: value })}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Email"
              type="email"
              value={currentPlayer.email || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, email: value })}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Phone"
              type="tel"
              value={currentPlayer.phone || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, phone: value })}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Handicap Index"
              type="number"
              value={currentPlayer.index?.toString() || ''}
              onChange={(value) => setCurrentPlayer({ 
                ...currentPlayer, 
                index: parseFloat(value) || 0 
              })}
              placeholder="e.g., 12.5"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Year Joined"
              type="number"
              value={currentPlayer.year_joined?.toString() || ''}
              onChange={(value) => setCurrentPlayer({
                ...currentPlayer,
                year_joined: value ? parseInt(value, 10) : null
              })}
              placeholder="e.g., 2018"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Discord Handle"
              value={currentPlayer.discord_handle || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, discord_handle: value })}
              placeholder="e.g., johnsmith"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Box>
              <TextField
                fullWidth
                label="Date of Birth"
                type="date"
                value={currentPlayer.date_of_birth || ''}
                onChange={(e) => setCurrentPlayer({ ...currentPlayer, date_of_birth: e.target.value })}
                InputLabelProps={{ shrink: true }}
                variant="outlined"
              />
              {currentPlayer.date_of_birth && (
                <Box sx={{ mt: 0.5 }}>
                  <Typography variant="caption" color="text.secondary">
                    Age: {calculateAge(currentPlayer.date_of_birth)} years old
                  </Typography>
                  {'  '}
                  <Typography variant="caption" color="primary">
                    {getTeeEligibilityText(calculateAge(currentPlayer.date_of_birth))}
                  </Typography>
                </Box>
              )}
            </Box>
          </Grid>
          <Grid item xs={12}>
            <Divider sx={{ mt: 1, mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Side Games{activeSeason ? ` — ${activeSeason.name}` : ''}
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Tooltip
                title={currentSideGames.inPotGame ? 'Already enrolled — enrollment cannot be undone' : ''}
                placement="right"
                arrow
              >
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentSideGames.inPotGame}
                      onChange={(_, checked) =>
                        setCurrentSideGames(prev => ({ ...prev, inPotGame: checked }))
                      }
                      color="primary"
                      disabled={currentSideGames.inPotGame}
                    />
                  }
                  label="Pot Game"
                />
              </Tooltip>
              <Tooltip
                title={currentSideGames.inKpGame ? 'Already enrolled — enrollment cannot be undone' : ''}
                placement="right"
                arrow
              >
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentSideGames.inKpGame}
                      onChange={(_, checked) =>
                        setCurrentSideGames(prev => ({ ...prev, inKpGame: checked }))
                      }
                      color="secondary"
                      disabled={currentSideGames.inKpGame}
                    />
                  }
                  label="KP Game"
                />
              </Tooltip>
              <FormControlLabel
                control={
                  <Switch
                    checked={currentSideGames.hasPaid}
                    onChange={(_, checked) =>
                      setCurrentSideGames(prev => ({
                        ...prev,
                        hasPaid: checked,
                        amountPaid: checked ? prev.amountPaid : 0,
                      }))
                    }
                    color="success"
                  />
                }
                label="Paid"
              />
              <ResponsiveTextField
                label="Amount Paid"
                type="number"
                value={currentSideGames.amountPaid ? currentSideGames.amountPaid.toString() : ''}
                onChange={(value) =>
                  setCurrentSideGames(prev => {
                    const parsed = parseFloat(value || '0');
                    const safeValue = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
                    return { ...prev, amountPaid: safeValue };
                  })
                }
                placeholder="0.00"
                disabled={!currentSideGames.hasPaid}
              />
            </Box>
          </Grid>
          {activeSeasonId && (
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Dues — {activeSeason?.name}
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentDues.paidInFull}
                      onChange={(_, checked) => setCurrentDues(prev => ({ ...prev, paidInFull: checked }))}
                      color="success"
                    />
                  }
                  label="Paid in Full"
                />
                <ResponsiveTextField
                  label="Amount Paid ($)"
                  type="number"
                  value={currentDues.amountPaid ? currentDues.amountPaid.toString() : ''}
                  onChange={(value) => setCurrentDues(prev => ({ ...prev, amountPaid: parseFloat(value) || 0 }))}
                  placeholder="0.00"
                />
              </Box>
            </Grid>
          )}

          {/* Tee Preferences Section - Only show for existing players */}
          {editMode && currentPlayer.id && (
            <Grid item xs={12}>
              <Box sx={{ mt: 2, mb: 1 }}>
                <Typography variant="h6" gutterBottom>
                  Tee Preferences
                </Typography>
                {activeSeasonId ? (
                  <PlayerTeePreferences
                    playerId={currentPlayer.id}
                    seasonId={activeSeasonId}
                    isAdminView={true}
                    onPreferenceUpdated={() => {
                      showNotification('Tee preference updated successfully', 'success');
                    }}
                  />
                ) : (
                  <Alert severity="warning">
                    No active season found. Tee preferences require an active season to be set.
                  </Alert>
                )}
              </Box>
            </Grid>
          )}
        </ResponsiveFormGrid>
      </ResponsiveDialog>

      {/* Player Rounds Management Dialog */}
      {selectedPlayerForRounds && (
        <PlayerRoundsManagement
          player={selectedPlayerForRounds}
          open={roundsDialogOpen}
          onClose={handleCloseRoundsDialog}
        />
      )}

      {/* Player Tee Preferences Dialog */}
      {selectedPlayerForTeePrefs && (
        <ResponsiveDialog
          open={teePrefsDialogOpen}
          onClose={handleCloseTeePrefsDialog}
          title={`Tee Preferences - ${selectedPlayerForTeePrefs.name}`}
          maxWidth="md"
          fullWidth
        >
          {activeSeasonId ? (
            <PlayerTeePreferences
              playerId={selectedPlayerForTeePrefs.id}
              seasonId={activeSeasonId}
              isAdminView={true}
              onPreferenceUpdated={() => {
                showNotification('Tee preference updated successfully', 'success');
              }}
            />
          ) : (
            <Alert severity="warning">
              No active season found. Tee preferences require an active season to be set.
            </Alert>
          )}
        </ResponsiveDialog>
      )}
      {/* Dues Popover — inline amount editor */}
      <Popover
        open={Boolean(duesAnchorEl)}
        anchorEl={duesAnchorEl}
        onClose={handleCloseDuesPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, width: 220 }}>
          <Typography variant="subtitle2" gutterBottom>
            {duesPopoverPlayer?.name}
          </Typography>
          <Divider sx={{ mb: 1.5 }} />
          <FormControlLabel
            control={
              <Switch
                checked={duesPopoverPaid}
                onChange={(_, checked) => setDuesPopoverPaid(checked)}
                color="success"
                size="small"
              />
            }
            label="Paid in Full"
            sx={{ mb: 1, display: 'flex' }}
          />
          <TextField
            label="Amount Paid ($)"
            type="number"
            fullWidth
            size="small"
            value={duesPopoverAmount}
            onChange={(e) => setDuesPopoverAmount(e.target.value)}
            inputProps={{ min: 0, step: '0.01' }}
            sx={{ mb: 1.5 }}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" onClick={handleCloseDuesPopover} fullWidth>
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={handleSaveDuesPopover}
              disabled={duesSaving}
              fullWidth
            >
              {duesSaving ? 'Saving...' : 'Save'}
            </Button>
          </Box>
        </Box>
      </Popover>

      {/* Side Games Popover — inline enrollment and payment editor */}
      <Popover
        open={Boolean(sgAnchorEl)}
        anchorEl={sgAnchorEl}
        onClose={handleCloseSgPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, width: 240 }}>
          <Typography variant="subtitle2" gutterBottom>{sgPopoverPlayer?.name}</Typography>
          <Divider sx={{ mb: 1.5 }} />
          <Tooltip title={sgInPot ? 'Already enrolled — cannot be undone' : ''} placement="right" arrow>
            <FormControlLabel
              control={
                <Switch
                  checked={sgInPot}
                  onChange={(_, c) => setSgInPot(c)}
                  disabled={sgInPot}
                  color="primary"
                  size="small"
                />
              }
              label="Pot Game"
              sx={{ mb: 0.5, display: 'flex' }}
            />
          </Tooltip>
          <Tooltip title={sgInKp ? 'Already enrolled — cannot be undone' : ''} placement="right" arrow>
            <FormControlLabel
              control={
                <Switch
                  checked={sgInKp}
                  onChange={(_, c) => setSgInKp(c)}
                  disabled={sgInKp}
                  color="secondary"
                  size="small"
                />
              }
              label="KP Game"
              sx={{ mb: 1, display: 'flex' }}
            />
          </Tooltip>
          <Divider sx={{ mb: 1 }} />
          <FormControlLabel
            control={
              <Switch
                checked={sgHasPaid}
                onChange={(_, c) => setSgHasPaid(c)}
                color="success"
                size="small"
              />
            }
            label="Paid"
            sx={{ mb: 1, display: 'flex' }}
          />
          <TextField
            label="Amount Paid ($)"
            type="number"
            fullWidth
            size="small"
            value={sgAmountPaid}
            onChange={(e) => setSgAmountPaid(e.target.value)}
            inputProps={{ min: 0, step: '0.01' }}
            disabled={!sgHasPaid}
            sx={{ mb: 1.5 }}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" onClick={handleCloseSgPopover} fullWidth>Cancel</Button>
            <Button
              size="small"
              variant="contained"
              onClick={handleSaveSgPopover}
              disabled={sgSaving}
              fullWidth
            >
              {sgSaving ? 'Saving...' : 'Save'}
            </Button>
          </Box>
        </Box>
      </Popover>

      {/* Year Joined Popover — inline year editor */}
      <Popover
        open={Boolean(joinYearAnchorEl)}
        anchorEl={joinYearAnchorEl}
        onClose={handleCloseJoinYearPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, width: 220 }}>
          <Typography variant="subtitle2" gutterBottom>
            {joinYearPopoverPlayer?.name}
          </Typography>
          <Divider sx={{ mb: 1.5 }} />
          <TextField
            label="Year Joined"
            type="number"
            fullWidth
            size="small"
            value={joinYearInput}
            onChange={(e) => setJoinYearInput(e.target.value)}
            inputProps={{ min: 1900, max: new Date().getFullYear() + 1 }}
            sx={{ mb: 1.5 }}
          />
          <TextField
            label="Skipped Years"
            fullWidth
            size="small"
            value={joinYearSkippedInput}
            onChange={(e) => setJoinYearSkippedInput(e.target.value)}
            placeholder="e.g. 2020, 2024"
            helperText="Comma-separated years to exclude from tenure"
            sx={{ mb: 1.5 }}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" onClick={handleCloseJoinYearPopover} fullWidth>
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={handleSaveJoinYearPopover}
              disabled={joinYearSaving}
              fullWidth
            >
              {joinYearSaving ? 'Saving...' : 'Save'}
            </Button>
          </Box>
        </Box>
      </Popover>
    </>
  );
};

export default PlayerManagement;
