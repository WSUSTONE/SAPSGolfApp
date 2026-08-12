import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import SkinsPanel from '../../components/SkinsPanel';
import RandomDrawTeamsPanel from '../../components/RandomDrawTeamsPanel';
import {
  Box,
  Typography,
  Button,
  Paper,
  Chip,
  CircularProgress,
  Alert,
  Grid,
  Divider,
  TextField,
  IconButton,
  Tooltip,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Add as AddIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
  Warning as WarningIcon,
  AutoAwesome as AutoIcon,
  SwapHoriz as SwapIcon,
  OpenWith as MoveIcon,
  DeleteOutline as DeleteIcon,
  Shuffle as ShuffleIcon,
  Search as SearchIcon,
  GolfCourse as GolfCourseIcon,
  Cake as CakeIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

interface GroupPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  handicap_index: number | null;
}

interface PlayingGroup {
  group_id: string;
  tee_time: string | null;
  starting_hole: number;
  is_submitted: boolean;
  players: GroupPlayer[];
}

interface TournamentPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  handicap_index: number | null;
  preference?: string | null; // players.tee_time_preference
  date_of_birth?: string | null;
}

const TeeSheetBuilder: React.FC = () => {
  const { id: tournamentId, roundId } = useParams<{ id: string; roundId: string }>();
  const supabase = useSupabase();

  const [loading, setLoading] = useState(true);
  const [tournamentName, setTournamentName] = useState('');
  const [roundName, setRoundName] = useState('');
  const [scoringType, setScoringType] = useState<string | null>(null);
  const [usesDraft, setUsesDraft] = useState(false);
  const [groups, setGroups] = useState<PlayingGroup[]>([]);
  const [allPlayers, setAllPlayers] = useState<TournamentPlayer[]>([]);
  // Teams selected to play THIS round (empty = whole field plays this round).
  const [roundTeamIds, setRoundTeamIds] = useState<Set<string>>(new Set());
  // Admin toggle: overlay players' tee-time preferences (helps on Monday / match-week tournaments).
  const [showPreferences, setShowPreferences] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ msg: string; sev: 'success' | 'error' } | null>(null);

  // New group dialog
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newTeeTime, setNewTeeTime] = useState('');
  const [newStartingHole, setNewStartingHole] = useState('1');
  const [creatingGroup, setCreatingGroup] = useState(false);

  const [hasCompletedDraft, setHasCompletedDraft] = useState(false);

  // Auto-generate dialog
  const [autoGenOpen, setAutoGenOpen] = useState(false);
  const [autoGenMode, setAutoGenMode] = useState<'teams' | 'individual' | 'mixed' | 'bucket'>('teams');
  const [autoGenOverwrite, setAutoGenOverwrite] = useState(false);
  const [autoGenerating, setAutoGenerating] = useState(false);
  const [autoGenStartTime, setAutoGenStartTime] = useState('');
  const [autoGenInterval, setAutoGenInterval] = useState(10);
  const [autoGenTeamsPerGroup, setAutoGenTeamsPerGroup] = useState(1);
  const [bucketOffset, setBucketOffset] = useState(0);
  const [bucketScramble, setBucketScramble] = useState(false);
  const [bucketSeed, setBucketSeed] = useState(0);

  // Audit patterns dialog
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditRounds, setAuditRounds] = useState<{ id: string; name: string }[]>([]);
  const [auditRoundId, setAuditRoundId] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<any>(null);

  // Round Tees dialog — round-scoped tee overrides (multi-course tournaments)
  const [roundTeesOpen, setRoundTeesOpen] = useState(false);
  const [roundTeesLoading, setRoundTeesLoading] = useState(false);
  const [roundTeesSaving, setRoundTeesSaving] = useState(false);
  const [roundCourseTees, setRoundCourseTees] = useState<
    { id: string; name: string; slope: number | null; rating: number | null; par_total: number | null }[]
  >([]);
  const [roundPlayerTees, setRoundPlayerTees] = useState<
    { player_id: string; player_name: string; explicit_tee_id: string | null; resolved_tee_id: string | null }[]
  >([]);
  // Pending edits: player_id -> tee_id ('' means "use automatic resolution")
  const [pendingRoundTees, setPendingRoundTees] = useState<Record<string, string>>({});

  // Assign-by-age dialog — bulk-fills pendingRoundTees for review in Round Tees
  const [ageTeeDialogOpen, setAgeTeeDialogOpen] = useState(false);
  const [ageTeeRules, setAgeTeeRules] = useState<Array<{
    teeId: string;
    operator: '<' | '>=';
    age: string;
  }>>([{ teeId: '', operator: '<', age: '60' }]);
  const [ageTeeDefaultTeeId, setAgeTeeDefaultTeeId] = useState('');

  // Inline tee-time editing
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editTeeTime, setEditTeeTime] = useState('');
  const [editStartingHole, setEditStartingHole] = useState('1');
  const [savingGroupId, setSavingGroupId] = useState<string | null>(null);

  // Swap tee times mode
  const [swapSourceGroupId, setSwapSourceGroupId] = useState<string | null>(null);

  // Move team mode: { teamId, teamName, fromGroupId }
  const [movingTeam, setMovingTeam] = useState<{ teamId: string; teamName: string; fromGroupId: string } | null>(null);
  const [moveLoading, setMoveLoading] = useState(false);

  // Quick-add team dialog (for best_ball_2 where there's no left panel)
  const [quickAddGroupId, setQuickAddGroupId] = useState<string | null>(null);
  const [quickAddTeamId, setQuickAddTeamId] = useState<string>('');

  // Delete group
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!tournamentId || !roundId) return;
    setLoading(true);
    try {
      // Load tournament name
      const { data: t } = await (supabase as any)
        .from('tournaments')
        .select('name, scoring_type, uses_draft')
        .eq('id', tournamentId)
        .single();
      if (t) {
        setTournamentName(t.name);
        setScoringType(t.scoring_type ?? null);
        setUsesDraft(!!t.uses_draft);
      }

      // Load round name + per-round scoring override
      const { data: r } = await (supabase as any)
        .from('tournament_rounds')
        .select('name, round_number, scoring_type')
        .eq('id', roundId)
        .single();
      if (r) {
        setRoundName(r.name ?? `Round ${r.round_number}`);
        // Drive all tee-sheet logic off the round's effective scoring type so an
        // individual round inside a team tournament generates individual groups.
        setScoringType((r.scoring_type || t?.scoring_type) ?? null);
      }

      // Load enrolled players with their team info
      const { data: players } = await (supabase as any)
        .from('tournament_players')
        .select(`
          player_id,
          team_id,
          index_override,
          players!inner(name, handicap_index, tee_time_preference, date_of_birth),
          tournament_teams!team_id(name)
        `)
        .eq('tournament_id', tournamentId)
        .eq('is_active', true);

      const normalized: TournamentPlayer[] = (players ?? []).map((p: any) => ({
        player_id: p.player_id,
        player_name: p.players?.name ?? 'Unknown',
        preference: p.players?.tee_time_preference ?? null,
        team_id: p.team_id ?? null,
        team_name: p.tournament_teams?.name ?? null,
        handicap_index: p.index_override ?? p.players?.handicap_index ?? null,
        date_of_birth: p.players?.date_of_birth ?? null,
      }));
      setAllPlayers(normalized);

      // Teams selected for THIS round (via "Teams Playing This Round"). Empty
      // means no per-round selection — the whole field plays.
      const { data: rt } = await (supabase as any)
        .from('tournament_round_teams')
        .select('team_id')
        .eq('round_id', roundId);
      setRoundTeamIds(new Set((rt ?? []).map((x: any) => x.team_id)));

      // Check for a completed draft (enables "Build by Draft Bucket")
      const { data: draft } = await (supabase as any)
        .from('tournament_drafts')
        .select('id')
        .eq('tournament_id', tournamentId)
        .eq('status', 'complete')
        .limit(1)
        .maybeSingle();
      setHasCompletedDraft(!!draft);

      // Load playing groups
      const { data: groupData } = await (supabase as any).rpc('get_playing_groups', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
      });
      setGroups(groupData ?? []);
    } catch (err) {
      console.error('Error loading tee sheet data:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, supabase]);

  useEffect(() => { loadData(); }, [loadData]);

  // For best_ball_2: auto-generate groups on first load if none exist
  useEffect(() => {
    if (scoringType === 'best_ball_2' && !loading && groups.length === 0 && tournamentId && roundId) {
      (async () => {
        try {
          const { data, error } = await (supabase as any).rpc('admin_generate_playing_groups_from_teams', {
            p_tournament_id: tournamentId,
            p_round_id: roundId,
            p_overwrite: false,
          });
          if (!error && data?.success && data.groups_created > 0) {
            await loadData();
          }
        } catch { /* silent — user can always click Build from Teams manually */ }
      })();
    }
  }, [scoringType, loading, groups.length, tournamentId, roundId, supabase, loadData]);

  const assignedPlayerIds = useMemo(() => {
    const ids = new Set<string>();
    groups.forEach(g => g.players.forEach(p => ids.add(p.player_id)));
    return ids;
  }, [groups]);

  // The field for THIS round: restrict to selected teams when a selection
  // exists, otherwise the whole roster.
  const roundPlayers = useMemo(
    () => roundTeamIds.size === 0
      ? allPlayers
      : allPlayers.filter(p => p.team_id != null && roundTeamIds.has(p.team_id)),
    [allPlayers, roundTeamIds]
  );

  const unassignedPlayers = useMemo(
    () => roundPlayers.filter(p => !assignedPlayerIds.has(p.player_id))
      .sort((a, b) => a.player_name.localeCompare(b.player_name)),
    [roundPlayers, assignedPlayerIds]
  );

  // player_id -> tee-time preference, for the preference overlay.
  const prefByPlayerId = useMemo(() => {
    const m = new Map<string, string | null>();
    allPlayers.forEach(p => m.set(p.player_id, p.preference ?? null));
    return m;
  }, [allPlayers]);

  const prefLabel = (pref: string | null | undefined): string | null => {
    if (pref === 'before_4pm') return 'Before 4 PM';
    if (pref === 'after_4pm') return 'After 4 PM';
    return null; // null / dont_care -> no preference
  };
  // True when the player's preference is violated by a given tee time.
  const teeConflict = (pref: string | null | undefined, teeTime: string | null | undefined): boolean => {
    if (!pref || !teeTime) return false;
    const hhmm = teeTime.slice(0, 5);
    if (pref === 'before_4pm') return hhmm >= '16:00';
    if (pref === 'after_4pm') return hhmm < '16:00';
    return false;
  };

  const hasTeammate = (group: PlayingGroup, player: TournamentPlayer) => {
    if (!player.team_id) return false;
    return group.players.some(p => p.team_id === player.team_id);
  };

  const isIndividualFormat = scoringType === 'net' || scoringType === 'gross' || scoringType === 'horse_race';
  const hasTeams = useMemo(() => allPlayers.some(p => p.team_id), [allPlayers]);

  const handleAutoGenerate = async () => {
    if (!tournamentId || !roundId) return;
    setAutoGenerating(true);
    try {
      let rpcName: string;
      let rpcArgs: Record<string, any>;

      if (autoGenMode === 'bucket') {
        rpcName = 'admin_generate_playing_groups_by_bucket';
        rpcArgs = {
          p_tournament_id: tournamentId,
          p_round_id: roundId,
          p_overwrite: autoGenOverwrite,
          p_offset: bucketOffset,
          p_scramble: bucketScramble,
          p_seed: bucketSeed,
          ...(autoGenStartTime ? { p_start_time: autoGenStartTime, p_interval_minutes: autoGenInterval } : {}),
        };
      } else if (autoGenMode === 'mixed') {
        rpcName = 'admin_generate_playing_groups_mixed_teams';
        rpcArgs = {
          p_tournament_id: tournamentId,
          p_round_id: roundId,
          p_group_size: 4,
          p_overwrite: autoGenOverwrite,
          ...(autoGenStartTime ? { p_start_time: autoGenStartTime, p_interval_minutes: autoGenInterval } : {}),
        };
      } else if (autoGenMode === 'individual') {
        rpcName = 'admin_generate_playing_groups_individual';
        rpcArgs = {
          p_tournament_id: tournamentId,
          p_round_id: roundId,
          p_group_size: 4,
          p_overwrite: autoGenOverwrite,
          ...(autoGenStartTime ? { p_start_time: autoGenStartTime, p_interval_minutes: autoGenInterval } : {}),
        };
      } else {
        rpcName = 'admin_generate_playing_groups_from_teams';
        rpcArgs = {
          p_tournament_id: tournamentId,
          p_round_id: roundId,
          p_overwrite: autoGenOverwrite,
          p_teams_per_group: autoGenTeamsPerGroup,
          ...(autoGenStartTime ? { p_start_time: autoGenStartTime, p_interval_minutes: autoGenInterval } : {}),
        };
      }

      const { data, error } = await (supabase as any).rpc(rpcName, rpcArgs);
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to generate groups');
      setSnack({ msg: `Created ${data.groups_created} groups, assigned ${data.players_assigned} players`, sev: 'success' });
      if (autoGenMode === 'bucket') {
        if (bucketScramble) {
          setBucketSeed(Math.floor(Math.random() * 100000));
        } else {
          setBucketOffset((prev) => (prev + 1) % 12);
        }
      } else {
        setAutoGenOpen(false);
      }
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error generating groups', sev: 'error' });
    } finally {
      setAutoGenerating(false);
    }
  };

  const openAudit = async () => {
    if (!tournamentId) return;
    setAuditOpen(true);
    setAuditResult(null);
    try {
      const { data } = await (supabase as any)
        .from('tournament_rounds')
        .select('id, name, round_number')
        .eq('tournament_id', tournamentId)
        .order('round_number', { ascending: true });
      const list = (data ?? []).map((r: any) => ({
        id: r.id,
        name: r.name ?? `Round ${r.round_number}`,
      }));
      setAuditRounds(list.filter((r: any) => r.id !== roundId));
      if (list.length > 0 && list[0].id !== roundId) {
        setAuditRoundId(list[0].id);
      } else if (list.length > 1) {
        setAuditRoundId(list[1].id);
      }
    } catch (err) {
      console.error('Failed to load rounds for audit:', err);
    }
  };

  const handleAudit = async () => {
    if (!tournamentId || !roundId || !auditRoundId) return;
    setAuditLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('audit_playing_group_patterns', {
        p_tournament_id: tournamentId,
        p_round_a_id: roundId,
        p_round_b_id: auditRoundId,
      });
      if (error) throw new Error(error.message);
      setAuditResult(data);
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error running audit', sev: 'error' });
    } finally {
      setAuditLoading(false);
    }
  };

  const loadRoundTeeData = async (): Promise<{
    tees: typeof roundCourseTees;
    playerTees: typeof roundPlayerTees;
  }> => {
    if (!roundId) return { tees: [], playerTees: [] };
    setRoundTeesLoading(true);
    try {
      // Round's actual course (falls back to tournament course for single-course tournaments)
      const { data: r } = await (supabase as any)
        .from('tournament_rounds')
        .select('course_id, tournaments!inner(course_id)')
        .eq('id', roundId)
        .single();
      const courseId = r?.course_id ?? r?.tournaments?.course_id ?? null;

      const [teesRes, playerTeesRes] = await Promise.all([
        courseId
          ? (supabase as any)
              .from('tees')
              .select('id, name, slope, rating, par_total')
              .eq('course_id', courseId)
              .order('rating', { ascending: false })
          : Promise.resolve({ data: [] }),
        (supabase as any).rpc('get_round_player_tees', { p_round_id: roundId }),
      ]);

      const tees = teesRes.data ?? [];
      const playerTees = Array.isArray(playerTeesRes.data) ? playerTeesRes.data : [];
      setRoundCourseTees(tees);
      setRoundPlayerTees(playerTees);
      return { tees, playerTees };
    } catch (err) {
      console.error('Error loading round tees:', err);
      setSnack({ msg: 'Failed to load round tee assignments', sev: 'error' });
      return { tees: [], playerTees: [] };
    } finally {
      setRoundTeesLoading(false);
    }
  };

  const openRoundTees = async () => {
    setRoundTeesOpen(true);
    setPendingRoundTees({});
    await loadRoundTeeData();
  };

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

  const roundPlayersMissingDob = useMemo(
    () => roundPlayers.filter(p => calcAgeFromDob(p.date_of_birth) === null).length,
    [roundPlayers]
  );

  const handleOpenAgeTeeDialog = async () => {
    setPendingRoundTees({});
    const { tees } = await loadRoundTeeData();
    if (tees.length > 0 && ageTeeRules.every(r => !r.teeId)) {
      setAgeTeeRules([
        { teeId: tees[0]?.id ?? '', operator: '<', age: '60' },
        { teeId: tees[Math.min(1, tees.length - 1)]?.id ?? '', operator: '>=', age: '60' },
      ]);
    }
    setAgeTeeDialogOpen(true);
  };

  const handleApplyAgeTees = () => {
    const validRules = ageTeeRules.filter(r => r.teeId && r.age.trim() !== '');
    if (validRules.length === 0) {
      setSnack({ msg: 'Add at least one valid rule', sev: 'error' });
      return;
    }
    const next: Record<string, string> = {};
    let matched = 0;
    let defaulted = 0;
    let skipped = 0;
    for (const p of roundPlayers) {
      const knownAge = calcAgeFromDob(p.date_of_birth);
      if (knownAge === null) {
        if (ageTeeDefaultTeeId) {
          next[p.player_id] = ageTeeDefaultTeeId;
          defaulted++;
        } else {
          skipped++;
        }
        continue;
      }
      // Find the LAST matching rule (lower rules override earlier ones)
      let matchedTeeId: string | null = null;
      for (const rule of validRules) {
        const ruleAge = parseInt(rule.age, 10);
        if (isNaN(ruleAge)) continue;
        const matches = rule.operator === '<' ? knownAge < ruleAge : knownAge >= ruleAge;
        if (matches) matchedTeeId = rule.teeId;
      }
      if (matchedTeeId) {
        next[p.player_id] = matchedTeeId;
        matched++;
      } else {
        skipped++;
      }
    }
    setPendingRoundTees(prev => ({ ...prev, ...next }));
    setAgeTeeDialogOpen(false);
    setRoundTeesOpen(true);
    const defaultedNote = defaulted > 0 ? `, ${defaulted} defaulted (no DOB)` : '';
    const skippedNote = skipped > 0 ? `, ${skipped} left automatic` : '';
    setSnack({ msg: `Matched ${matched} players by age${defaultedNote}${skippedNote} — review and Save`, sev: 'success' });
  };

  const handleSaveRoundTees = async () => {
    if (!roundId) return;
    const changedPlayerIds = Object.keys(pendingRoundTees);
    if (changedPlayerIds.length === 0) {
      setRoundTeesOpen(false);
      return;
    }
    setRoundTeesSaving(true);
    try {
      const assignments = changedPlayerIds.map(playerId => ({
        player_id: playerId,
        tee_id: pendingRoundTees[playerId] || null,
      }));
      // Bulk RPC replaces ALL explicit overrides for the round, so merge in
      // any existing ones that weren't touched in this edit session.
      const untouched = roundPlayerTees
        .filter(p => !(p.player_id in pendingRoundTees) && p.explicit_tee_id)
        .map(p => ({ player_id: p.player_id, tee_id: p.explicit_tee_id }));
      const { error } = await (supabase as any).rpc('admin_bulk_set_round_player_tees', {
        p_round_id: roundId,
        p_assignments: [...untouched, ...assignments],
      });
      if (error) throw new Error(error.message);
      setSnack({ msg: 'Round tee assignments saved', sev: 'success' });
      setRoundTeesOpen(false);
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error saving round tees', sev: 'error' });
    } finally {
      setRoundTeesSaving(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!tournamentId || !roundId) return;
    setCreatingGroup(true);
    try {
      const { data, error } = await (supabase as any).rpc('create_playing_group', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_tee_time: newTeeTime || null,
        p_starting_hole: parseInt(newStartingHole, 10) || 1,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to create group');
      setSnack({ msg: 'Group created', sev: 'success' });
      setNewGroupOpen(false);
      setNewTeeTime('');
      setNewStartingHole('1');
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error creating group', sev: 'error' });
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAssign = async (groupId: string) => {
    if (!selectedPlayerId) return;
    setActionLoading(`assign-${groupId}`);
    try {
      const { data, error } = await (supabase as any).rpc('assign_player_to_group', {
        p_group_id: groupId,
        p_player_id: selectedPlayerId,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to assign');
      setSelectedPlayerId(null);
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error assigning player', sev: 'error' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemove = async (groupId: string, playerId: string) => {
    setActionLoading(`remove-${groupId}-${playerId}`);
    try {
      const { data, error } = await (supabase as any).rpc('remove_player_from_group', {
        p_group_id: groupId,
        p_player_id: playerId,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to remove');
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error removing player', sev: 'error' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleSwapTeeTimes = async (targetGroupId: string) => {
    if (!swapSourceGroupId || swapSourceGroupId === targetGroupId) {
      setSwapSourceGroupId(null);
      return;
    }
    const source = groups.find(g => g.group_id === swapSourceGroupId);
    const target = groups.find(g => g.group_id === targetGroupId);
    if (!source || !target) { setSwapSourceGroupId(null); return; }
    setActionLoading(`swap-${swapSourceGroupId}`);
    try {
      // Swap: write source's time to target, target's time to source
      const [r1, r2] = await Promise.all([
        (supabase as any).rpc('admin_update_group_tee_time', {
          p_group_id: swapSourceGroupId,
          p_tee_time: target.tee_time?.slice(0, 5) ?? null,
          p_starting_hole: target.starting_hole,
        }),
        (supabase as any).rpc('admin_update_group_tee_time', {
          p_group_id: targetGroupId,
          p_tee_time: source.tee_time?.slice(0, 5) ?? null,
          p_starting_hole: source.starting_hole,
        }),
      ]);
      if (r1.error || r2.error) throw new Error('Swap failed');
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error swapping tee times', sev: 'error' });
    } finally {
      setSwapSourceGroupId(null);
      setActionLoading(null);
    }
  };

  const handleMoveTeam = async (toGroupId: string) => {
    if (!movingTeam) return;
    setMoveLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_move_team_between_groups', {
        p_team_id: movingTeam.teamId,
        p_from_group_id: movingTeam.fromGroupId,
        p_to_group_id: toGroupId,
        p_round_id: roundId,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Move failed');
      setSnack({ msg: `Moved ${movingTeam.teamName} to new group`, sev: 'success' });
      setMovingTeam(null);
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error moving team', sev: 'error' });
    } finally {
      setMoveLoading(false);
    }
  };

  const handleSaveGroupTeeTime = async (groupId: string) => {
    setSavingGroupId(groupId);
    try {
      const { data, error } = await (supabase as any).rpc('admin_update_group_tee_time', {
        p_group_id: groupId,
        p_tee_time: editTeeTime || null,
        p_starting_hole: parseInt(editStartingHole, 10) || 1,
      });
      if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to save');
      setEditingGroupId(null);
      await loadData();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error saving tee time', sev: 'error' });
    } finally {
      setSavingGroupId(null);
    }
  };

  const sortedGroups = useMemo(() =>
    [...groups].sort((a, b) => {
      const ta = a.tee_time ?? '99:99';
      const tb = b.tee_time ?? '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      return a.starting_hole - b.starting_hole;
    }),
    [groups]
  );

  const selectedPlayer = selectedPlayerId
    ? unassignedPlayers.find(p => p.player_id === selectedPlayerId) ?? null
    : null;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 2 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/admin/tournaments/${tournamentId}/rounds`}
        >
          Back to Rounds
        </Button>
        <Box>
          <Typography variant="h5">{tournamentName} — Tee Sheet</Typography>
          <Typography variant="body2" color="text.secondary">{roundName}</Typography>
        </Box>
      </Box>

      <Grid container spacing={3}>
        {/* Left panel — unassigned players (hidden for best_ball_2, teams drive group creation) */}
        {scoringType !== 'best_ball_2' && <Grid item xs={12} md={4}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
              Unassigned Players ({unassignedPlayers.length})
            </Typography>
            {selectedPlayer && (
              <Alert severity="info" sx={{ mb: 1 }} onClose={() => setSelectedPlayerId(null)}>
                Selected: <strong>{selectedPlayer.player_name}</strong>
                {selectedPlayer.team_name && ` (${selectedPlayer.team_name})`}
                — click a group's + button to assign
              </Alert>
            )}
            <Divider sx={{ mb: 1 }} />
            {unassignedPlayers.length === 0 ? (
              <Typography color="text.secondary" variant="body2" sx={{ py: 2, textAlign: 'center' }}>
                All players assigned
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: '65vh', overflowY: 'auto' }}>
                {unassignedPlayers.map(p => (
                  <Box
                    key={p.player_id}
                    onClick={() => setSelectedPlayerId(prev => prev === p.player_id ? null : p.player_id)}
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: 1,
                      cursor: 'pointer',
                      border: '1px solid',
                      borderColor: selectedPlayerId === p.player_id ? 'primary.main' : 'divider',
                      bgcolor: selectedPlayerId === p.player_id ? 'primary.50' : 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <Typography variant="body2" fontWeight={selectedPlayerId === p.player_id ? 'bold' : 'normal'}>
                      {p.player_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {p.team_name ?? 'No team'} · Idx {p.handicap_index?.toFixed(1) ?? '—'}
                    </Typography>
                    {showPreferences && prefLabel(p.preference) && (
                      <Chip
                        label={prefLabel(p.preference)}
                        size="small"
                        color="info"
                        variant="outlined"
                        sx={{ mt: 0.5, height: 18, fontSize: '0.65rem' }}
                      />
                    )}
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Grid>}

        {/* Right panel — visual tee sheet grid */}
        <Grid item xs={12} md={scoringType === 'best_ball_2' ? 12 : 8}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle1" fontWeight="bold">
              Tee Sheet ({groups.length} group{groups.length !== 1 ? 's' : ''} · {roundPlayers.length - unassignedPlayers.length}/{roundPlayers.length} assigned)
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Tooltip title="Overlay each player's tee-time preference and flag groups whose time conflicts — handy for Monday / match-week tournaments">
                <FormControlLabel
                  control={<Switch size="small" checked={showPreferences} onChange={(e) => setShowPreferences(e.target.checked)} />}
                  label={<Typography variant="caption">Tee prefs</Typography>}
                  sx={{ mr: 0.5 }}
                />
              </Tooltip>
              {!usesDraft && (
                <Button
                  variant={scoringType === 'best_ball_2' ? 'contained' : 'outlined'}
                  size="small"
                  startIcon={<AutoIcon />}
                  onClick={() => {
                    setAutoGenMode(isIndividualFormat ? 'individual' : 'teams');
                    setAutoGenOverwrite(false);
                    setAutoGenTeamsPerGroup(scoringType === 'best_ball_2' ? 2 : 1);
                    setAutoGenOpen(true);
                  }}
                >
                  Build from Teams
                </Button>
              )}
              {hasTeams && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<SwapIcon />}
                  onClick={() => {
                    setAutoGenMode('mixed');
                    setAutoGenOverwrite(false);
                    setAutoGenTeamsPerGroup(1);
                    setAutoGenOpen(true);
                  }}
                >
                  Mix Teams
                </Button>
              )}
              {hasCompletedDraft && (
                <>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<SwapIcon />}
                    onClick={() => {
                      setAutoGenMode('bucket');
                      setAutoGenOverwrite(false);
                      setBucketScramble(false);
                      setAutoGenOpen(true);
                    }}
                  >
                    Build by Draft Bucket
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<ShuffleIcon />}
                    onClick={() => {
                      setAutoGenMode('bucket');
                      setAutoGenOverwrite(false);
                      setBucketScramble(true);
                      setBucketSeed(Math.floor(Math.random() * 100000));
                      setAutoGenOpen(true);
                    }}
                  >
                    Scramble
                  </Button>
                </>
              )}
              <Button
                variant="outlined"
                size="small"
                startIcon={<SearchIcon />}
                onClick={openAudit}
              >
                Audit Patterns
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<GolfCourseIcon />}
                onClick={openRoundTees}
              >
                Round Tees
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<CakeIcon />}
                onClick={handleOpenAgeTeeDialog}
              >
                Assign Tees by Age
              </Button>
              <Button
                variant={scoringType === 'best_ball_2' ? 'outlined' : 'contained'}
                size="small"
                startIcon={<AddIcon />}
                onClick={() => setNewGroupOpen(true)}
              >
                New Group
              </Button>
            </Box>
          </Box>

          {groups.length === 0 ? (
            <Paper elevation={1} sx={{ p: 4, textAlign: 'center' }}>
              <Typography color="text.secondary">
                {scoringType === 'best_ball_2'
                  ? 'No groups yet. Set tee times per team in Edit Round, then click "Build from Teams".'
                  : 'No groups yet. Click "New Group" to create tee times.'}
              </Typography>
            </Paper>
          ) : (
            /* ── Visual tee sheet grid ── */
            <Paper elevation={1} sx={{ overflow: 'hidden' }}>
              {/* Grid header */}
              <Box sx={{
                display: 'grid',
                gridTemplateColumns: '100px 1fr auto',
                alignItems: 'center',
                px: 2, py: 1,
                bgcolor: 'grey.800',
                color: 'common.white',
              }}>
                <Typography variant="caption" fontWeight="bold" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>Tee Time</Typography>
                <Typography variant="caption" fontWeight="bold" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>Players</Typography>
                <Typography variant="caption" fontWeight="bold" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>Scorecard</Typography>
              </Box>

              {/* Swap / Move mode banners */}
              {swapSourceGroupId && (
                <Alert severity="info" onClose={() => setSwapSourceGroupId(null)} sx={{ borderRadius: 0 }}>
                  <strong>Swap mode:</strong> click another group's tee time to swap with {groups.find(g => g.group_id === swapSourceGroupId)?.tee_time?.slice(0,5) ?? '—'}
                </Alert>
              )}
              {movingTeam && (
                <Alert
                  severity="info"
                  onClose={moveLoading ? undefined : () => setMovingTeam(null)}
                  sx={{ borderRadius: 0 }}
                  icon={moveLoading ? <CircularProgress size={18} /> : undefined}
                >
                  {moveLoading
                    ? `Moving ${movingTeam.teamName}…`
                    : <><strong>Move mode:</strong> click a group row to move <strong>{movingTeam.teamName}</strong> there</>}
                </Alert>
              )}

              {sortedGroups.map((group, idx) => {
                const isEditing = editingGroupId === group.group_id;
                const isSaving = savingGroupId === group.group_id;
                const teammateWarning = selectedPlayer && hasTeammate(group, selectedPlayer);
                const isBestBall2 = scoringType === 'best_ball_2';
                const canAdd = !isBestBall2 && selectedPlayerId && !group.is_submitted && group.players.length < 4;
                const isEven = idx % 2 === 0;
                const isSwapSource = swapSourceGroupId === group.group_id;
                const isSwapTarget = !!swapSourceGroupId && !isSwapSource && !group.is_submitted;
                const isMoveTarget = !!movingTeam && movingTeam.fromGroupId !== group.group_id && !group.is_submitted;

                return (
                  <Box
                    key={group.group_id}
                    onClick={() => {
                      if (isMoveTarget) handleMoveTeam(group.group_id);
                    }}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '100px 1fr auto',
                      alignItems: 'center',
                      gap: 1,
                      px: 2,
                      py: 1.5,
                      bgcolor: isSwapSource
                        ? 'primary.50'
                        : isMoveTarget
                        ? 'success.50'
                        : isEven ? 'background.paper' : 'action.hover',
                      borderBottom: '1px solid',
                      borderColor: isSwapTarget ? 'primary.main' : isMoveTarget ? 'success.main' : 'divider',
                      outline: isMoveTarget ? '2px dashed' : 'none',
                      outlineColor: 'success.main',
                      minHeight: 64,
                      cursor: isMoveTarget ? 'pointer' : 'default',
                      transition: 'background-color 0.15s',
                      '&:hover': isMoveTarget ? { bgcolor: 'success.100' } : {},
                    }}
                  >
                    {/* Tee time cell */}
                    <Box onClick={e => e.stopPropagation()}>
                      {isEditing ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                          <TextField
                            type="time"
                            size="small"
                            value={editTeeTime}
                            onChange={e => setEditTeeTime(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            sx={{ width: 110 }}
                            autoFocus
                          />
                          <FormControl size="small" sx={{ width: 110 }}>
                            <Select
                              value={editStartingHole}
                              onChange={e => setEditStartingHole(e.target.value)}
                              displayEmpty
                            >
                              {Array.from({ length: 18 }, (_, i) => i + 1).map(h => (
                                <MenuItem key={h} value={String(h)}>Hole {h}</MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <Button
                              size="small"
                              variant="contained"
                              onClick={() => handleSaveGroupTeeTime(group.group_id)}
                              disabled={isSaving}
                              sx={{ minWidth: 0, px: 1, fontSize: '0.7rem' }}
                            >
                              {isSaving ? <CircularProgress size={12} /> : 'Save'}
                            </Button>
                            <Button
                              size="small"
                              onClick={() => setEditingGroupId(null)}
                              disabled={isSaving}
                              sx={{ minWidth: 0, px: 1, fontSize: '0.7rem' }}
                            >
                              ✕
                            </Button>
                          </Box>
                        </Box>
                      ) : (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Box
                            onClick={() => {
                              if (group.is_submitted || swapSourceGroupId || movingTeam) return;
                              setEditingGroupId(group.group_id);
                              setEditTeeTime(group.tee_time ? group.tee_time.slice(0, 5) : '');
                              setEditStartingHole(String(group.starting_hole));
                            }}
                            sx={{ cursor: group.is_submitted ? 'default' : 'pointer', display: 'inline-block' }}
                          >
                            <Typography
                              variant="body2"
                              fontWeight="bold"
                              color={isSwapTarget ? 'primary.main' : group.tee_time ? 'text.primary' : 'text.disabled'}
                            >
                              {group.tee_time ? group.tee_time.slice(0, 5) : '—:——'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" display="block">
                              Hole {group.starting_hole}
                            </Typography>
                            {group.is_submitted && (
                              <Chip label="Done" size="small" color="success" sx={{ mt: 0.25, height: 16, fontSize: '0.6rem' }} />
                            )}
                          </Box>
                          {/* Swap button — only on non-submitted groups when not in move mode */}
                          {!group.is_submitted && !movingTeam && (
                            <Tooltip title={isSwapSource ? 'Cancel swap' : 'Swap tee time with another group'}>
                              <IconButton
                                size="small"
                                color={isSwapSource ? 'primary' : 'default'}
                                onClick={() => {
                                  if (isSwapSource) { setSwapSourceGroupId(null); return; }
                                  if (isSwapTarget) { handleSwapTeeTimes(group.group_id); return; }
                                  setSwapSourceGroupId(group.group_id);
                                }}
                                disabled={actionLoading?.startsWith('swap-')}
                                sx={{ opacity: isSwapSource || isSwapTarget ? 1 : 0.3, '&:hover': { opacity: 1 } }}
                              >
                                {actionLoading === `swap-${swapSourceGroupId}` && isSwapSource
                                  ? <CircularProgress size={14} />
                                  : <SwapIcon fontSize="small" />}
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      )}
                    </Box>

                    {/* Players cell — no stopPropagation so row click works in move mode */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
                      {group.players.length === 0 ? (
                        <Typography variant="caption" color="text.disabled">
                          {isMoveTarget ? 'Drop team here' : 'Empty group'}
                        </Typography>
                      ) : (
                        group.players.map(p => {
                          const isMovingThisTeam = movingTeam?.teamId === p.team_id && movingTeam?.fromGroupId === group.group_id;
                          const pref = showPreferences ? prefByPlayerId.get(p.player_id) : null;
                          const pLabel = prefLabel(pref);
                          const conflict = showPreferences && teeConflict(pref, group.tee_time);
                          const baseLabel = p.team_name ? `${p.player_name} · ${p.team_name}` : p.player_name;
                          const chip = (
                            <Chip
                              label={pLabel ? `${baseLabel} — ${pLabel}` : baseLabel}
                              size="small"
                              variant={isMovingThisTeam || conflict ? 'filled' : 'outlined'}
                              color={conflict ? 'warning' : isMovingThisTeam ? 'primary' : 'default'}
                              onClick={!movingTeam ? undefined : e => e.stopPropagation()}
                              onDelete={
                                group.is_submitted || movingTeam
                                  ? undefined
                                  : () => handleRemove(group.group_id, p.player_id)
                              }
                              deleteIcon={
                                actionLoading === `remove-${group.group_id}-${p.player_id}`
                                  ? <CircularProgress size={14} />
                                  : <PersonRemoveIcon />
                              }
                              sx={{ fontWeight: 500 }}
                            />
                          );
                          return pLabel ? (
                            <Tooltip
                              key={p.player_id}
                              title={conflict
                                ? `⚠ Prefers ${pLabel.toLowerCase()} — conflicts with this group's tee time`
                                : `Prefers ${pLabel.toLowerCase()}`}
                            >
                              <span>{chip}</span>
                            </Tooltip>
                          ) : (
                            <span key={p.player_id}>{chip}</span>
                          );
                        })
                      )}
                      {/* Per-team move button — only shown when a team_id exists and not already in move mode */}
                      {!group.is_submitted && !movingTeam && !swapSourceGroupId && (() => {
                        const teams = [...new Set(group.players.filter(p => p.team_id).map(p => p.team_id!))];
                        return teams.map(teamId => {
                          const teamName = group.players.find(p => p.team_id === teamId)?.team_name ?? teamId;
                          return (
                            <Tooltip key={teamId} title={`Move ${teamName} to another group`}>
                              <Chip
                                icon={<MoveIcon fontSize="small" />}
                                label={teamName}
                                size="small"
                                variant="outlined"
                                color="secondary"
                                onClick={() => setMovingTeam({ teamId, teamName, fromGroupId: group.group_id })}
                                sx={{ opacity: 0.5, '&:hover': { opacity: 1 }, cursor: 'pointer' }}
                              />
                            </Tooltip>
                          );
                        });
                      })()}
                      {/* Add-player button — stop propagation so it never triggers move */}
                      {!group.is_submitted && group.players.length < 4 && (
                        isBestBall2 ? (
                          <span onClick={e => e.stopPropagation()}>
                            <Tooltip title={unassignedPlayers.length === 0 ? 'No unassigned teams' : 'Add a team to this group'}>
                              <span>
                                <IconButton
                                  size="small"
                                  color="primary"
                                  disabled={unassignedPlayers.length === 0 || !!movingTeam || !!swapSourceGroupId}
                                  onClick={() => { setQuickAddGroupId(group.group_id); setQuickAddTeamId(''); }}
                                  sx={{ border: '1px dashed', borderColor: unassignedPlayers.length > 0 ? 'primary.main' : 'divider' }}
                                >
                                  {actionLoading === `assign-${group.group_id}` ? <CircularProgress size={16} /> : <PersonAddIcon fontSize="small" />}
                                </IconButton>
                              </span>
                            </Tooltip>
                          </span>
                        ) : (
                          <Tooltip title={
                            !selectedPlayerId
                              ? 'Select a player from the left panel first'
                              : teammateWarning
                              ? `Warning: ${selectedPlayer?.team_name} already in this group`
                              : `Add ${selectedPlayer?.player_name}`
                          }>
                            <span onClick={e => e.stopPropagation()}>
                              <IconButton
                                size="small"
                                color={teammateWarning ? 'warning' : 'primary'}
                                disabled={!canAdd || actionLoading === `assign-${group.group_id}`}
                                onClick={() => handleAssign(group.group_id)}
                                sx={{ border: '1px dashed', borderColor: canAdd ? 'primary.main' : 'divider' }}
                              >
                                {actionLoading === `assign-${group.group_id}`
                                  ? <CircularProgress size={16} />
                                  : teammateWarning
                                  ? <WarningIcon fontSize="small" />
                                  : <PersonAddIcon fontSize="small" />
                                }
                              </IconButton>
                            </span>
                          </Tooltip>
                        )
                      )}
                      {group.players.length === 1 && !group.is_submitted && !movingTeam && (
                        <Typography variant="caption" color="warning.main">needs 1 more</Typography>
                      )}
                    </Box>

                    {/* Scorecard + delete buttons */}
                    <Box onClick={e => e.stopPropagation()} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {group.players.length >= 2 ? (
                        <Button
                          size="small"
                          variant={group.is_submitted ? 'outlined' : 'contained'}
                          component={Link}
                          to={`/tournaments/${tournamentId}/rounds/${roundId}/group/${group.group_id}`}
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          {group.is_submitted ? 'View' : 'Scores'}
                        </Button>
                      ) : (
                        <Typography variant="caption" color="text.disabled">—</Typography>
                      )}
                      {!group.is_submitted && !movingTeam && !swapSourceGroupId && (
                        <Tooltip title="Delete group">
                          <IconButton
                            size="small"
                            color="error"
                            disabled={deletingGroupId === group.group_id}
                            onClick={async () => {
                              if (!window.confirm(`Delete this group${group.players.length > 0 ? ' and remove its players' : ''}?`)) return;
                              setDeletingGroupId(group.group_id);
                              try {
                                const { data, error } = await (supabase as any).rpc('delete_playing_group', { p_group_id: group.group_id });
                                if (error || !data?.success) throw new Error(data?.message ?? error?.message ?? 'Failed to delete group');
                                await loadData();
                              } catch (err: any) {
                                setSnack({ msg: err.message ?? 'Error deleting group', sev: 'error' });
                              } finally {
                                setDeletingGroupId(null);
                              }
                            }}
                          >
                            {deletingGroupId === group.group_id ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Box>
                );
              })}
            </Paper>
          )}
        </Grid>
      </Grid>

      {tournamentId && roundId && (
        <Box sx={{ mt: 3 }}>
          <SkinsPanel tournamentId={tournamentId} roundId={roundId} allowManage />
        </Box>
      )}

      {tournamentId && roundId && (scoringType === 'net' || scoringType === 'gross' || scoringType === 'best_3_of_4_net') && (
        <Box sx={{ mt: 3 }}>
          <RandomDrawTeamsPanel tournamentId={tournamentId} roundId={roundId} allowManage />
        </Box>
      )}

      {/* Quick-add team dialog (best_ball_2 only) */}
      {(() => {
        // Build list of teams that have at least one unassigned player
        const unassignedTeams = (() => {
          const teamMap = new Map<string, { teamId: string; teamName: string; players: TournamentPlayer[] }>();
          for (const p of unassignedPlayers) {
            if (!p.team_id) continue;
            if (!teamMap.has(p.team_id)) teamMap.set(p.team_id, { teamId: p.team_id, teamName: p.team_name ?? p.team_id, players: [] });
            teamMap.get(p.team_id)!.players.push(p);
          }
          return Array.from(teamMap.values()).sort((a, b) => a.teamName.localeCompare(b.teamName));
        })();
        return (
          <Dialog open={!!quickAddGroupId} onClose={() => setQuickAddGroupId(null)} maxWidth="xs" fullWidth>
            <DialogTitle>Add Team to Group</DialogTitle>
            <DialogContent sx={{ pt: 1 }}>
              {unassignedTeams.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>No unassigned teams.</Typography>
              ) : (
                <FormControl fullWidth margin="dense">
                  <InputLabel>Team</InputLabel>
                  <Select
                    value={quickAddTeamId}
                    label="Team"
                    onChange={e => setQuickAddTeamId(e.target.value)}
                  >
                    {unassignedTeams.map(t => (
                      <MenuItem key={t.teamId} value={t.teamId}>
                        <Box>
                          <Typography variant="body2">{t.teamName}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {t.players.map(p => p.player_name).join(', ')}
                          </Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setQuickAddGroupId(null)}>Cancel</Button>
              <Button
                variant="contained"
                disabled={!quickAddTeamId || actionLoading === `assign-${quickAddGroupId}`}
                onClick={async () => {
                  if (!quickAddGroupId || !quickAddTeamId) return;
                  setActionLoading(`assign-${quickAddGroupId}`);
                  try {
                    const team = unassignedTeams.find(t => t.teamId === quickAddTeamId);
                    if (!team) throw new Error('Team not found');
                    for (const p of team.players) {
                      const { error } = await (supabase as any).rpc('assign_player_to_group', {
                        p_group_id: quickAddGroupId,
                        p_player_id: p.player_id,
                      });
                      if (error) throw error;
                    }
                    setQuickAddGroupId(null);
                    setQuickAddTeamId('');
                    await loadData();
                  } catch (err: any) {
                    setSnack({ msg: err.message ?? 'Failed to add team', sev: 'error' });
                  } finally {
                    setActionLoading(null);
                  }
                }}
              >
                {actionLoading === `assign-${quickAddGroupId}` ? <CircularProgress size={18} /> : 'Add Team'}
              </Button>
            </DialogActions>
          </Dialog>
        );
      })()}

      {/* Build from Teams dialog */}
      <Dialog open={autoGenOpen} onClose={() => setAutoGenOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {autoGenMode === 'bucket'
            ? 'Build Groups by Draft Bucket'
            : autoGenMode === 'mixed'
            ? 'Mix Teams into Groups'
            : autoGenMode === 'individual'
            ? 'Build Groups by Handicap'
            : 'Build Groups from Teams'}
        </DialogTitle>
        <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="body2">
            {autoGenMode === 'bucket'
              ? 'Creates one foursome per team using a rotation: 1 captain + 1 A-bucket + 1 B-bucket + 1 C-bucket player, each from a different team. No two players in a group share a team. A group missing a real player for a ghost-drafted bucket slot will simply have 3 players.'
              : autoGenMode === 'mixed'
              ? 'Distributes players into groups of 4 with no more than one player from the same team.'
              : autoGenMode === 'individual'
              ? 'Creates one group per 4 players, ordered by handicap index.'
              : 'Creates one playing group per team. Players are pulled from team rosters.'}
          </Typography>

          {autoGenMode === 'bucket' && (
            <Alert severity="info">
              {bucketScramble
                ? `Scramble mode active — seed ${bucketSeed}. Click Build again for a different random mix.`
                : `Foursome variation ${bucketOffset + 1} of 12 — click Build again for a different rotation.`}
            </Alert>
          )}

          {/* Teams per group */}
          {autoGenMode === 'teams' && (
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Group Size</Typography>
              <TextField
                label="Teams per group"
                type="number"
                size="small"
                value={autoGenTeamsPerGroup}
                onChange={e => setAutoGenTeamsPerGroup(Math.max(1, Math.min(4, Number(e.target.value))))}
                inputProps={{ min: 1, max: 4 }}
                helperText={`${autoGenTeamsPerGroup} team${autoGenTeamsPerGroup !== 1 ? 's' : ''} per tee time → ${autoGenTeamsPerGroup} × team size players per group`}
                sx={{ width: 180 }}
              />
            </Box>
          )}

          {/* Tee time settings */}
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Tee Times</Typography>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-end' }}>
              <TextField
                label="Start Time (optional)"
                type="time"
                size="small"
                value={autoGenStartTime}
                onChange={e => setAutoGenStartTime(e.target.value)}
                InputLabelProps={{ shrink: true }}
                inputProps={{ step: 60 }}
                sx={{ width: 160 }}
              />
              <TextField
                label="Mins between groups"
                type="number"
                size="small"
                value={autoGenInterval}
                onChange={e => setAutoGenInterval(Math.max(1, Number(e.target.value)))}
                inputProps={{ min: 1, max: 60 }}
                sx={{ width: 160 }}
              />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
              Leave Start Time blank to keep existing tee times from round setup.
            </Typography>
          </Box>

          {groups.length > 0 && (
            <Alert severity="warning">
              {groups.length} existing group{groups.length !== 1 ? 's' : ''} found.
            </Alert>
          )}

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Button
              variant={!autoGenOverwrite ? 'contained' : 'outlined'}
              size="small"
              onClick={() => setAutoGenOverwrite(false)}
            >
              Keep existing groups, add new
            </Button>
            <Button
              variant={autoGenOverwrite ? 'contained' : 'outlined'}
              color="warning"
              size="small"
              onClick={() => setAutoGenOverwrite(true)}
            >
              Clear all groups and regenerate
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAutoGenOpen(false)} disabled={autoGenerating}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAutoGenerate}
            disabled={autoGenerating}
            startIcon={autoGenerating ? <CircularProgress size={16} /> : <AutoIcon />}
          >
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      {/* New Group dialog */}
      <Dialog open={newGroupOpen} onClose={() => setNewGroupOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>New Playing Group</DialogTitle>
        <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            label="Tee Time (optional)"
            type="time"
            value={newTeeTime}
            onChange={e => setNewTeeTime(e.target.value)}
            fullWidth
            InputLabelProps={{ shrink: true }}
          />
          <FormControl fullWidth>
            <InputLabel id="starting-hole-label">Starting Hole</InputLabel>
            <Select
              labelId="starting-hole-label"
              value={newStartingHole}
              label="Starting Hole"
              onChange={e => setNewStartingHole(e.target.value)}
            >
              {Array.from({ length: 18 }, (_, i) => i + 1).map(h => (
                <MenuItem key={h} value={String(h)}>Hole {h}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewGroupOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleCreateGroup}
            disabled={creatingGroup}
          >
            {creatingGroup ? <CircularProgress size={20} /> : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assign Tees by Age dialog — bulk-fills the Round Tees review dialog */}
      <Dialog open={ageTeeDialogOpen} onClose={() => setAgeTeeDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Assign Round Tees by Age</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Rules are evaluated top-to-bottom for this round's course. The last matching rule wins.
            Results are staged in Round Tees for review before saving.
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
                {roundCourseTees.map(t => (
                  <MenuItem key={t.id} value={t.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <span>{t.name}</span>
                      <Typography variant="caption" color="text.secondary">
                        {`${t.slope ?? '—'}/${t.rating ?? '—'}`}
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
            onClick={() => setAgeTeeRules(prev => [...prev, { teeId: roundCourseTees[0]?.id ?? '', operator: '>=', age: '60' }])}
          >
            Add Rule
          </Button>
          <Alert severity="info" sx={{ mt: 2 }}>
            Example: <strong>Blue if age &lt; 60</strong> → <strong>White if age ≥ 60</strong> → <strong>Pink if age ≥ 70</strong>
          </Alert>

          <FormControl fullWidth size="small" sx={{ mt: 2 }}>
            <InputLabel id="age-tee-default-label">Default tee for players with no date of birth</InputLabel>
            <Select
              labelId="age-tee-default-label"
              label="Default tee for players with no date of birth"
              value={ageTeeDefaultTeeId}
              onChange={e => setAgeTeeDefaultTeeId(e.target.value)}
            >
              <MenuItem value="">
                <em>Leave automatic (don't change)</em>
              </MenuItem>
              {roundCourseTees.map(t => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name} ({t.slope ?? '—'}/{t.rating ?? '—'})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {roundPlayersMissingDob > 0 && (
            <Alert severity={ageTeeDefaultTeeId ? 'warning' : 'info'} sx={{ mt: 2 }}>
              <strong>{roundPlayersMissingDob}</strong> of {roundPlayers.length} players in this round have no date of birth.
              {ageTeeDefaultTeeId
                ? ' They will be set to the default tee above.'
                : ' They will be left on automatic resolution.'}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAgeTeeDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleApplyAgeTees} variant="contained">
            {`Apply to ${roundPlayers.length} Players`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Round Tees dialog — round-scoped tee overrides */}
      <Dialog open={roundTeesOpen} onClose={() => setRoundTeesOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Round Tees</DialogTitle>
        <DialogContent sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Each player's tee for THIS round is resolved automatically (matching their
            tournament-wide tee color to this round's course, or the round's default tee).
            Only set an override below if a player needs a specific tee for this round.
          </Typography>

          {roundCourseTees.length === 0 && !roundTeesLoading && (
            <Alert severity="warning">
              No tees found for this round's course. Add tees to the course before assigning.
            </Alert>
          )}

          {roundTeesLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: '50vh', overflowY: 'auto' }}>
              {roundPlayerTees.map(p => {
                const resolvedTee = roundCourseTees.find(t => t.id === p.resolved_tee_id);
                const currentValue = p.player_id in pendingRoundTees
                  ? pendingRoundTees[p.player_id]
                  : (p.explicit_tee_id ?? '');
                return (
                  <Box
                    key={p.player_id}
                    sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2">{p.player_name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Auto: {resolvedTee ? `${resolvedTee.name} (${resolvedTee.slope ?? '—'}/${resolvedTee.rating ?? '—'})` : '—'}
                      </Typography>
                    </Box>
                    <FormControl size="small" sx={{ minWidth: 180 }}>
                      <Select
                        value={currentValue}
                        displayEmpty
                        onChange={e =>
                          setPendingRoundTees(prev => ({ ...prev, [p.player_id]: e.target.value }))
                        }
                      >
                        <MenuItem value="">
                          <em>Automatic</em>
                        </MenuItem>
                        {roundCourseTees.map(t => (
                          <MenuItem key={t.id} value={t.id}>
                            {t.name} ({t.slope ?? '—'}/{t.rating ?? '—'})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>
                );
              })}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoundTeesOpen(false)} disabled={roundTeesSaving}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSaveRoundTees}
            disabled={roundTeesSaving || roundTeesLoading}
            startIcon={roundTeesSaving ? <CircularProgress size={16} /> : undefined}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Audit Patterns dialog */}
      <Dialog open={auditOpen} onClose={() => setAuditOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Audit Foursome Patterns</DialogTitle>
        <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="body2">
            Compare this round's foursomes to another round and spot repeated 4-player groups or repeated 2-player pairs.
          </Typography>

          <FormControl fullWidth size="small">
            <InputLabel id="audit-round-label">Compare to round</InputLabel>
            <Select
              labelId="audit-round-label"
              value={auditRoundId}
              label="Compare to round"
              onChange={e => { setAuditRoundId(e.target.value); setAuditResult(null); }}
            >
              {auditRounds.map(r => (
                <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <Button
            variant="contained"
            size="small"
            onClick={handleAudit}
            disabled={!auditRoundId || auditLoading}
            startIcon={auditLoading ? <CircularProgress size={16} /> : <SearchIcon />}
          >
            Run Audit
          </Button>

          {auditResult && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {auditResult.exact_repeats.length > 0 ? (
                <Alert severity="warning">
                  {auditResult.exact_repeats.length} exact 4-player foursome repeat(s) found.
                </Alert>
              ) : (
                <Alert severity="success">No exact 4-player foursome repeats.</Alert>
              )}

              {auditResult.repeated_pairs.length > 0 ? (
                <Alert severity="warning">
                  {auditResult.repeated_pair_count} repeated 2-player pair(s) across rounds.
                </Alert>
              ) : (
                <Alert severity="success">No repeated 2-player pairs.</Alert>
              )}

              {auditResult.repeated_pairs.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Repeated Pairs</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {auditResult.repeated_pairs.map((p: any, idx: number) => (
                      <Chip
                        key={idx}
                        size="small"
                        label={`${p.player_name_1} & ${p.player_name_2}`}
                      />
                    ))}
                  </Box>
                </Box>
              )}

              {auditResult.exact_repeats.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Exact Foursome Repeats</Typography>
                  {auditResult.exact_repeats.map((g: any, idx: number) => (
                    <Alert key={idx} severity="warning" sx={{ mb: 1 }}>
                      {g.player_names.join(', ')}
                    </Alert>
                  ))}
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAuditOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!snack}
        autoHideDuration={4000}
        onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snack?.sev ?? 'info'} onClose={() => setSnack(null)}>
          {snack?.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TeeSheetBuilder;
