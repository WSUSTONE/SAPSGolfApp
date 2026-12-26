import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { formatPlayerName, formatPlayerFirstName } from '../utils/playerNameUtils';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Linking,
  StyleSheet,
  Alert,
  Platform,
  Modal,
  Image,
  ActivityIndicator,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import * as Calendar from 'expo-calendar';
import { CommonStyles, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import { RookieBadge } from '../components/ui/RookieBadge';
import IndexTrendChart from '../components/player/IndexTrendChart';
import { playerService, supabase } from '../config/supabase';
import { formatDateLocal, parseDateLocal } from '../utils/dateUtils';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

function ContactEditForm({ initialValues, onSave, onCancel }) {
  const { colors } = useTheme();
  const [form, setForm] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const pickerDate = useMemo(() => {
    if (form.date_of_birth) return new Date(form.date_of_birth + 'T12:00:00');
    return new Date(1980, 0, 1);
  }, [form.date_of_birth]);

  const handleDateChange = (event, date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
      if (event.type === 'set' && date) {
        setForm((f) => ({ ...f, date_of_birth: date.toISOString().split('T')[0] }));
      }
    } else if (date) {
      setForm((f) => ({ ...f, date_of_birth: date.toISOString().split('T')[0] }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message || 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    borderWidth: 1, borderColor: colors.border,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: Typography.sm, color: colors.textPrimary,
    marginBottom: Spacing.sm,
  };
  const labelStyle = { fontSize: Typography.xs, color: colors.textSecondary, marginBottom: 6 };

  return (
    <View style={{ marginTop: Spacing.sm }}>
      <Text style={labelStyle}>Phone</Text>
      <TextInput
        style={inputStyle}
        value={form.phone}
        onChangeText={(text) => setForm((f) => ({ ...f, phone: text }))}
        placeholder="Enter phone number"
        placeholderTextColor={colors.textSecondary}
        keyboardType="phone-pad"
      />

      <Text style={labelStyle}>Email</Text>
      <TextInput
        style={inputStyle}
        value={form.email}
        onChangeText={(text) => setForm((f) => ({ ...f, email: text }))}
        placeholder="Enter email"
        placeholderTextColor={colors.textSecondary}
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <Text style={labelStyle}>Date of Birth</Text>
      <TouchableOpacity
        style={[inputStyle, { justifyContent: 'center' }]}
        onPress={() => setShowDatePicker(true)}
        activeOpacity={0.7}
      >
        <Text style={{ fontSize: Typography.sm, color: form.date_of_birth ? colors.textPrimary : colors.textSecondary }}>
          {form.date_of_birth || 'Select date of birth'}
        </Text>
      </TouchableOpacity>

      {Platform.OS === 'android' && showDatePicker && (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display="default"
          maximumDate={new Date()}
          minimumDate={new Date(1920, 0, 1)}
          onChange={handleDateChange}
        />
      )}

      {Platform.OS === 'ios' && (
        <Modal visible={showDatePicker} transparent animationType="slide">
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
            <View style={{ backgroundColor: colors.background, paddingBottom: 32 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <TouchableOpacity onPress={() => { setForm((f) => ({ ...f, date_of_birth: '' })); setShowDatePicker(false); }}>
                  <Text style={{ color: colors.textSecondary, fontSize: Typography.sm }}>Clear</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: Typography.sm }}>Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={pickerDate}
                mode="date"
                display="spinner"
                maximumDate={new Date()}
                minimumDate={new Date(1920, 0, 1)}
                onChange={handleDateChange}
                style={{ height: 200 }}
              />
            </View>
          </View>
        </Modal>
      )}

      <Text style={labelStyle}>Discord Handle</Text>
      <TextInput
        style={inputStyle}
        value={form.discord_handle}
        onChangeText={(text) => setForm((f) => ({ ...f, discord_handle: text }))}
        placeholder="e.g., johnsmith"
        placeholderTextColor={colors.textSecondary}
        autoCapitalize="none"
      />

      {error && (
        <Text style={{ color: colors.error, fontSize: Typography.xs, marginBottom: Spacing.sm }}>
          {error}
        </Text>
      )}

      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <EnhancedButton
          title={saving ? 'Saving...' : 'Save'}
          variant="primary"
          onPress={handleSave}
          disabled={saving}
          style={{ flex: 1 }}
        />
        <EnhancedButton
          title="Cancel"
          variant="outline"
          onPress={onCancel}
          disabled={saving}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

// PlayerDetails Screen Component
const TEE_TIME_OPTIONS = [
  { value: 'dont_care', label: 'No Preference' },
  { value: 'before_4pm', label: 'Before 4pm' },
  { value: 'after_4pm', label: 'After 4pm' },
  { value: 'other', label: 'Other' },
];

export default function PlayerDetailsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const mpStyles = useMemo(() => makeMpStyles(colors), [colors]);
  const { playerId, playerName, isOwnProfile } = route.params;
  const { isAdmin, adminModeEnabled } = useAuth();
  const isAdminView = isAdmin && adminModeEnabled && !isOwnProfile;
  const [playerData, setPlayerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [indexBreakdown, setIndexBreakdown] = useState(null);
  const [indexTrend, setIndexTrend] = useState([]);
  const [tournamentCard, setTournamentCard] = useState([]);
  const [tournamentExpanded, setTournamentExpanded] = useState(false);
  // Expand each row into times_counted tiles (min 1) so a 2x/3x weighted
  // round visibly reads as multiple scores, matching how many times it's
  // actually averaged into the index.
  const tournamentCardExpanded = useMemo(
    () =>
      tournamentCard.flatMap((row, idx) => {
        const copies = Math.max(row.times_counted ?? (row.is_used ? 1 : 0), 1);
        return Array.from({ length: copies }, (_, copyIdx) => ({
          row,
          key: `t-${row.row_id}-${idx}-${copyIdx}`,
          copyNum: copyIdx + 1,
          totalCopies: copies,
        }));
      }),
    [tournamentCard]
  );
  const tournamentUsedWeightedCount = useMemo(
    () => tournamentCard.reduce((sum, r) => sum + (r.times_counted ?? (r.is_used ? 1 : 0)), 0),
    [tournamentCard]
  );
  const [matchPlayCard, setMatchPlayCard] = useState([]);
  const [matchPlayExpanded, setMatchPlayExpanded] = useState(false);
  const [indexBreakdownExpanded, setIndexBreakdownExpanded] = useState(false);
  const [teePrefsExpanded, setTeePrefsExpanded] = useState(false);
  const [teeTimePref, setTeeTimePref] = useState(null);
  const [teeTimePrefNote, setTeeTimePrefNote] = useState('');
  const [teeTimeSaving, setTeeTimeSaving] = useState(false);
  const [teeTimeSaveError, setTeeTimeSaveError] = useState(null);
  const [seasonId, setSeasonId] = useState(null);
  const [teeEligibility, setTeeEligibility] = useState(null);
  const [teeSelectionExpanded, setTeeSelectionExpanded] = useState(false);
  const [useAgeAdjusted, setUseAgeAdjusted] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [teeSelectionSaving, setTeeSelectionSaving] = useState(false);
  const [teeSelectionSaveError, setTeeSelectionSaveError] = useState(null);
  const [sideGamesExpanded, setSideGamesExpanded] = useState(false);
  const [sideGames, setSideGames] = useState({ in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 });
  const [sideGamesFee, setSideGamesFee] = useState({ pot_game_fee: 0, kp_game_fee: 0 });
  const [sideGamesSaving, setSideGamesSaving] = useState(false);
  const [sideGamesSaveError, setSideGamesSaveError] = useState(null);
  const [sideGamesLoading, setSideGamesLoading] = useState(false);
  const [contactEditing, setContactEditing] = useState(false);
  // Calendar sync state
  const [calendarSyncExpanded, setCalendarSyncExpanded] = useState(false);
  const [calendarSyncEnabled, setCalendarSyncEnabled] = useState(false);
  const [calendarSyncLoading, setCalendarSyncLoading] = useState(false);

  // Load persisted calendar sync preference and silently re-sync on mount
  // (picks up any tee time changes that happened since the last visit)
  useEffect(() => {
    if (!isOwnProfile) return;
    const SYNC_KEY = `@saps_calendar_sync_${playerId}`;
    AsyncStorage.getItem(SYNC_KEY)
      .then(async (value) => {
        const isEnabled = value === 'true';
        setCalendarSyncEnabled(isEnabled);
        if (!isEnabled) return;
        // Silent background sync to pick up any tee time changes
        try {
          const { calendarService } = await import('../services/calendarService');
          const { data: matches } = await supabase
            .rpc('get_player_matches_by_id', { p_player_id: playerId });
          const upcoming = (matches || []).filter(
            m => m.status === 'scheduled' || m.status === 'upcoming'
          );
          if (upcoming.length > 0) {
            await calendarService.syncUpcomingMatches(playerId, upcoming);
          }
        } catch (_) { /* silent */ }
      })
      .catch(() => {});
  }, [playerId, isOwnProfile]);

  const resolveYearsInLeague = (player) => {
    if (!player) return null;

    const joinYear = player.year_joined != null
      ? Number(player.year_joined)
      : player.years_active != null
        ? new Date().getFullYear() - Number(player.years_active)
        : null;

    if (joinYear == null) return null;
    const currentYear = new Date().getFullYear();
    const rawYears = Math.max(0, currentYear - joinYear + 1);
    const skippedYears = Array.isArray(player.skipped_years)
      ? player.skipped_years.filter((year) => Number.isFinite(Number(year)) && Number(year) >= joinYear && Number(year) <= currentYear)
      : [];

    return Math.max(0, rawYears - skippedYears.length);
  };

  const loadPlayerData = useCallback(async () => {
    if (!playerId) {
      setError('Player ID is required');
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // First get the active season (maybeSingle so off-season returns null, not an error)
      const activeSeasonRes = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      const activeSeasonId = activeSeasonRes.data?.id ?? null;
      setSeasonId(activeSeasonId);

      // Then fetch player data
      const [playerResult, breakdownResult, tournamentResult, matchPlayResult, teeEligibilityResult, indexTrendResult, currentWeekResult] = await Promise.all([
        playerService.getPlayerByUserId(playerId),
        supabase.rpc('get_player_index_breakdown', { p_player_id: playerId }),
        supabase.rpc('get_player_tournament_handicap_card', { p_player_id: playerId, p_season_id: activeSeasonId }),
        supabase.rpc('get_player_handicap_card', { p_player_id: playerId }),
        supabase.rpc('get_player_tee_eligibility_info', { p_player_id: playerId, p_season_id: activeSeasonId }),
        activeSeasonId
          ? supabase
              .from('player_index_history')
              .select('week_number, index_value')
              // Weekly trend only; the fixed season-end snapshot is a separate row.
              .or('source.is.null,source.neq.season_end')
              .eq('player_id', playerId)
              .eq('season_id', activeSeasonId)
              .order('week_number', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        // Latest completed match week — used to cap the index trend so we don't
        // plot the pre-seeded carry-forward rows for weeks that haven't happened.
        activeSeasonId
          ? supabase
              .from('matches')
              .select('week_number')
              .eq('season_id', activeSeasonId)
              .eq('status', 'completed')
              .order('week_number', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (playerResult.error) {
        throw playerResult.error;
      }
      setPlayerData(playerResult.data);

      if (!breakdownResult.error && breakdownResult.data) {
        setIndexBreakdown(breakdownResult.data);
      } else {
        setIndexBreakdown(null);
      }

      if (!indexTrendResult.error && Array.isArray(indexTrendResult.data)) {
        const mapped = indexTrendResult.data.map((r) => ({
          week_number: Number(r.week_number),
          index_value: Number(r.index_value),
        }));
        // Cap at the latest completed week so the graph stops at "now" rather
        // than trailing flat marks across future weeks. Fall back to the full
        // set if we couldn't determine the current week (e.g. pre-season).
        const currentWeek = Number(currentWeekResult?.data?.week_number) || 0;
        setIndexTrend(
          currentWeek > 0 ? mapped.filter((p) => p.week_number <= currentWeek) : mapped
        );
      } else {
        setIndexTrend([]);
      }

      setTeeTimePref(playerResult.data?.tee_time_preference ?? null);
      setTeeTimePrefNote(playerResult.data?.tee_time_preference_note ?? '');

      const eligibility = teeEligibilityResult.data?.[0] ?? null;
      setTeeEligibility(eligibility);
      setUseAgeAdjusted(eligibility?.uses_age_adjusted ?? false);
      setSelectedGroup(eligibility?.current_preference_position_group ?? null);

      // Load side games for the active season
      if (activeSeasonId) {
        try {
          setSideGamesLoading(true);

          const { data: seasonData } = await supabase
            .from('seasons')
            .select('pot_game_fee, kp_game_fee')
            .eq('id', activeSeasonId)
            .single();

          if (seasonData) {
            setSideGamesFee({
              pot_game_fee: seasonData.pot_game_fee ?? 0,
              kp_game_fee: seasonData.kp_game_fee ?? 0,
            });
          }

          // Use RPC to get side games (like PotGamesScreen does)
          const { data: allSideGames, error: sgError } = await supabase.rpc('get_player_side_games', {});

          if (sgError) {
            console.warn('Side games RPC error:', sgError);
          }

          // Find this player's record
          const sgData = allSideGames?.find(sg => sg.player_id === playerId);

          if (sgData) {
            setSideGames({
              in_pot_game: sgData.in_pot_game ?? false,
              in_kp_game: sgData.in_kp_game ?? false,
              has_paid: sgData.has_paid ?? false,
              amount_paid: sgData.amount_paid ?? 0,
            });
          }
        } catch (sgErr) {
          console.warn('Error loading side games:', sgErr);
        } finally {
          setSideGamesLoading(false);
        }
      }

      if (tournamentResult.error) {
        console.error('Tournament card RPC error:', tournamentResult.error);
        setTournamentCard([]);
      } else {
        const rows = Array.isArray(tournamentResult.data) ? tournamentResult.data : [];
        setTournamentCard(rows);
      }

      if (!matchPlayResult.error && matchPlayResult.data) {
        setMatchPlayCard(Array.isArray(matchPlayResult.data) ? matchPlayResult.data : []);
      } else {
        setMatchPlayCard([]);
      }
    } catch (err) {
      console.error('Error loading player data:', err);
      setError('Failed to load player details. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [playerId]);

  // Load player data on component mount
  useEffect(() => {
    loadPlayerData();
  }, [loadPlayerData]);

  // Match play handicap card: determine best 8 differentials
  const matchPlayUsedSet = useMemo(() => {
    const diffs = matchPlayCard
      .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 8)
      .map((x) => x.i);
    return new Set(diffs);
  }, [matchPlayCard]);

  // Pad to 20 tiles (4x5 grid)
  const matchPlayTiles = useMemo(() => {
    const rows = (matchPlayCard || []).slice(0, 20);
    const padCount = Math.max(0, 20 - rows.length);
    return [...rows, ...Array.from({ length: padCount }, () => ({ __empty: true }))];
  }, [matchPlayCard]);

  // Pick + crop (native square editor) + upload a profile photo. Mirrors the
  // proven ScorecardPhoto.js upload pattern (fetch(uri).blob()), but writes to
  // the flat {playerId}.jpg path the profile-photos RLS expects and saves the
  // URL via update_own_profile.
  const handleChangePhoto = async () => {
    if (!isOwnProfile || !playerId) return;
    try {
      const ImagePicker = await import('expo-image-picker');
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission Required', 'Photo library access is needed to set a profile photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,   // native crop UI
        aspect: [1, 1],        // square for a round avatar
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) return;

      setUploadingPhoto(true);
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      // Flat path per profile-photos RLS convention; always .jpg so upsert
      // overwrites the same object each time.
      const path = `${playerId}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('profile-photos')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('profile-photos').getPublicUrl(path);
      const photoUrl = `${pub.publicUrl}?v=${Date.now()}`; // cache-bust

      const { error: rpcError } = await supabase.rpc('update_own_profile', {
        p_profile_photo_url: photoUrl,
      });
      if (rpcError) throw rpcError;

      setPlayerData((prev) => (prev ? { ...prev, profile_photo_url: photoUrl } : prev));
    } catch (err) {
      console.error('[PlayerDetails] Photo upload failed:', err);
      Alert.alert('Upload Failed', err.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveTeeTimePref = async () => {
    setTeeTimeSaving(true);
    setTeeTimeSaveError(null);
    const { error: rpcError } = await supabase.rpc('update_own_profile', {
      p_name: playerData?.name ?? null,
      p_phone: playerData?.phone ?? null,
      p_date_of_birth: playerData?.date_of_birth ?? null,
      p_year_joined: playerData?.year_joined ?? null,
      p_discord_handle: playerData?.discord_handle ?? null,
      p_email: playerData?.email ?? null,
      p_tee_time_preference: teeTimePref,
      p_tee_time_preference_note: teeTimePref === 'other' ? teeTimePrefNote : null,
    });
    if (rpcError) setTeeTimeSaveError(rpcError.message);
    setTeeTimeSaving(false);
  };

  const handleSaveTeeSelection = async () => {
    setTeeSelectionSaving(true);
    setTeeSelectionSaveError(null);
    const age = teeEligibility?.current_age ?? 0;
    const { error: rpcError } = await supabase.rpc('update_player_tee_preference', {
      p_player_id: playerId,
      p_season_id: seasonId,
      p_preferred_tee_id: null,
      p_use_age_adjusted_tee: useAgeAdjusted,
      p_admin_override: isAdminView,
      p_preferred_position_group: (useAgeAdjusted && (age >= 60 || isAdminView)) ? selectedGroup : null,
    });
    if (rpcError) {
      setTeeSelectionSaveError(rpcError.message);
    } else {
      // Refresh eligibility to reflect saved state
      const { data } = await supabase.rpc('get_player_tee_eligibility_info', {
        p_player_id: playerId,
        p_season_id: seasonId,
      });
      if (data?.[0]) setTeeEligibility(data[0]);
    }
    setTeeSelectionSaving(false);
  };

  const handleContactSave = async (values) => {
    const { error: rpcError } = await supabase.rpc('update_own_profile', {
      p_name: null,
      p_phone: values.phone.trim() || null,
      p_date_of_birth: values.date_of_birth || null,
      p_year_joined: null,
      p_discord_handle: values.discord_handle.trim() || null,
      p_email: values.email.trim() || null,
      p_tee_time_preference: null,
      p_tee_time_preference_note: null,
    });
    if (rpcError) throw rpcError;
    setPlayerData((prev) => prev ? {
      ...prev,
      phone: values.phone.trim() || null,
      email: values.email.trim() || null,
      date_of_birth: values.date_of_birth || null,
      discord_handle: values.discord_handle.trim() || null,
    } : prev);
    setContactEditing(false);
  };

  const handleSaveSideGames = async (game) => {
    if (!playerId || !seasonId) return;
    setSideGamesSaving(true);
    setSideGamesSaveError(null);
    try {
      const current = sideGames;
      const { error } = await supabase.rpc('set_player_side_games', {
        p_player_id: playerId,
        p_season_id: seasonId,
        p_in_pot_game: game === 'pot' ? true : current.in_pot_game,
        p_in_kp_game: game === 'kp' ? true : current.in_kp_game,
        p_has_paid: current.has_paid,
        p_amount_paid: current.amount_paid,
      });
      if (error) throw error;
      setSideGames(prev => ({
        ...prev,
        [game === 'pot' ? 'in_pot_game' : 'in_kp_game']: true,
      }));
    } catch (err) {
      setSideGamesSaveError(err.message || 'Failed to enroll.');
    } finally {
      setSideGamesSaving(false);
    }
  };

  const handleEmailPress = (email) => {
    if (email) {
      Linking.openURL(`mailto:${email}`);
    }
  };

  const handlePhonePress = (phone) => {
    if (phone) {
      // Clean phone number for tel: link
      const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
      Linking.openURL(`tel:${cleanPhone}`);
    }
  };

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        
        <LoadingSpinner 
          text="Loading player details..."
          color={colors.primary}
        />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Error</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
          <EnhancedButton
            title="Try Again"
            variant="primary"
            onPress={loadPlayerData}
            style={{ marginTop: Spacing.md }}
          />
        </View>
      </View>
    );
  }

  const displayName = playerData ? formatPlayerName(playerData) : null;
  const initials = playerData
    ? (formatPlayerFirstName(playerData)[0] || '?').toUpperCase() +
      ((playerData.last_name || (playerData.name || '').split(' ')[1] || '')[0] || '').toUpperCase()
    : '?';
  const yearsInLeague = resolveYearsInLeague(playerData);

  // Tee selection computed values (depend on teeEligibility state)
  const teeAge = teeEligibility ? (teeEligibility.current_age ?? 0) : 0;
  const teeLocked = teeEligibility ? teeEligibility.preference_locked : false;
  const teeOverrides = teeEligibility ? (teeEligibility.eligible_age_overrides ?? []) : [];
  // Deduplicate by tee name (not tee_id) since same tee color exists across multiple courses
  const forward60Tees = Array.from(
    new Map(teeOverrides.filter(function(o) { return Number(o.min_age) === 60 && o.tier === 'forward' && (isAdminView || o.eligible); }).map(function(o) { return [o.tee_name, o]; })).values()
  );
  const grey70Tees = Array.from(
    new Map(teeOverrides.filter(function(o) { return Number(o.min_age) === 70 && o.tier === 'senior' && (isAdminView || o.eligible); }).map(function(o) { return [o.tee_name, o]; })).values()
  );
  const years60Until = teeOverrides.length > 0
    ? (teeOverrides.find(function(o) { return Number(o.min_age) === 60; }) || {}).years_until
    : null;
  const teeCollapsedLabel = teeLocked
    ? ('Locked \u00B7 ' + (teeEligibility && teeEligibility.current_preference ? teeEligibility.current_preference : 'Standard tees'))
    : teeAge < 60
    ? ('Available at 60' + (years60Until != null && years60Until > 0 ? ' (' + years60Until + ' yr' + (years60Until === 1 ? '' : 's') + ' away)' : ''))
    : useAgeAdjusted
    ? ('Age-adjusted: ' + (teeEligibility && teeEligibility.current_preference ? teeEligibility.current_preference : 'enabled'))
    : 'Standard tees \u00B7 Tap to change';

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      <ScrollView
        style={CommonStyles.scrollContent}
        contentContainerStyle={{ paddingBottom: Spacing.xl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadPlayerData();
              setRefreshing(false);
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {playerData && (
          <>
            {/* Player Profile Header + Contact */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <View style={{ alignItems: 'center', paddingVertical: Spacing.sm }}>
                {/* Avatar */}
                <TouchableOpacity
                  activeOpacity={isOwnProfile ? 0.7 : 1}
                  onPress={isOwnProfile ? handleChangePhoto : undefined}
                  disabled={!isOwnProfile || uploadingPhoto}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: Spacing.sm,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.15,
                    shadowRadius: 4,
                    elevation: 3,
                    overflow: 'hidden',
                  }}
                >
                  {playerData.profile_photo_url ? (
                    <Image
                      source={{ uri: playerData.profile_photo_url }}
                      style={{ width: 72, height: 72, borderRadius: 36 }}
                    />
                  ) : (
                    <Text style={{ color: colors.white, fontSize: 28, fontWeight: '700' }}>
                      {initials}
                    </Text>
                  )}
                  {uploadingPhoto && (
                    <View style={{
                      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                      alignItems: 'center', justifyContent: 'center',
                      backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 36,
                    }}>
                      <ActivityIndicator color={colors.white} />
                    </View>
                  )}
                  {isOwnProfile && !uploadingPhoto && (
                    <View style={{
                      position: 'absolute', bottom: 0, right: 0,
                      width: 24, height: 24, borderRadius: 12,
                      backgroundColor: colors.card || colors.background,
                      borderWidth: 1, borderColor: colors.border,
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Text style={{ fontSize: 12 }}>📷</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Text style={{ fontSize: Typography.xl, fontWeight: '700', color: colors.textPrimary }}>
                    {displayName || 'Unknown Player'}
                  </Text>
                  {playerData.year_joined === new Date().getFullYear() && <RookieBadge size={22} />}
                </View>
                <StatusBadge status="active" text="Active Player" size="small" />
              </View>

              {/* Stat tiles row */}
              <View style={{ flexDirection: 'row', marginTop: Spacing.md, gap: Spacing.sm }}>
                <View style={{
                  flex: 1, backgroundColor: colors.backgroundSecondary,
                  borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: colors.primary }}>
                    {playerData.index != null ? Number(playerData.index).toFixed(1) : '—'}
                  </Text>
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>Handicap</Text>
                </View>
                {yearsInLeague != null && (
                  <View style={{
                    flex: 1, backgroundColor: colors.backgroundSecondary,
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: colors.primary }}>
                      {yearsInLeague}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>Years in SAPS</Text>
                  </View>
                )}
                {playerData.date_of_birth && (
                  <View style={{
                    flex: 1, backgroundColor: colors.backgroundSecondary,
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: colors.primary }}>
                      {new Date().getFullYear() - parseDateLocal(playerData.date_of_birth).getFullYear()}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>Age</Text>
                  </View>
                )}
              </View>

              {/* Contact rows — always visible */}
              {(playerData.email || playerData.phone || playerData.discord_handle) && (
                <View style={{ marginTop: Spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
                  {playerData.email && (
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row', alignItems: 'center',
                        paddingVertical: 10,
                        borderBottomWidth: playerData.phone || playerData.discord_handle ? 1 : 0,
                        borderBottomColor: colors.border,
                      }}
                      onPress={() => handleEmailPress(playerData.email)}
                      activeOpacity={0.6}
                    >
                      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                        <Text style={{ fontSize: 16 }}>📧</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: 1 }}>Email</Text>
                        <Text style={{ fontSize: Typography.sm, color: colors.primary, textDecorationLine: 'underline' }}>
                          {playerData.email}
                        </Text>
                      </View>
                      <Text style={{ color: colors.textSecondary, fontSize: 18 }}>›</Text>
                    </TouchableOpacity>
                  )}
                  {playerData.phone && (
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row', alignItems: 'center',
                        paddingVertical: 10,
                        borderBottomWidth: playerData.discord_handle ? 1 : 0,
                        borderBottomColor: colors.border,
                      }}
                      onPress={() => handlePhonePress(playerData.phone)}
                      activeOpacity={0.6}
                    >
                      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                        <Text style={{ fontSize: 16 }}>📞</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: 1 }}>Phone</Text>
                        <Text style={{ fontSize: Typography.sm, color: colors.primary, textDecorationLine: 'underline' }}>
                          {playerData.phone}
                        </Text>
                      </View>
                      <Text style={{ color: colors.textSecondary, fontSize: 18 }}>›</Text>
                    </TouchableOpacity>
                  )}
                  {playerData.discord_handle && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
                      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                        <Text style={{ fontSize: 16 }}>💬</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: 1 }}>Discord</Text>
                        <Text style={{ fontSize: Typography.sm, color: colors.textPrimary }}>
                          {playerData.discord_handle}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>
              )}
            </EnhancedCard>

            {/* Index Trend (current season) */}
            {indexTrend.length > 0 && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <Text style={{ fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary, marginBottom: Spacing.sm }}>
                  Index Trend — This Season
                </Text>
                <IndexTrendChart points={indexTrend} colors={colors} />
              </EnhancedCard>
            )}

            {/* Edit Profile Card (own profile only) */}
            {isOwnProfile && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, marginBottom: 0 }}>Edit Profile</Text>
                  {!contactEditing && (
                    <TouchableOpacity
                      onPress={() => {
                        setContactEditing(true);
                      }}
                      activeOpacity={0.7}
                      style={{
                        paddingHorizontal: 14, paddingVertical: 6,
                        borderRadius: 6, borderWidth: 1, borderColor: colors.primary,
                      }}
                    >
                      <Text style={{ fontSize: Typography.xs, color: colors.primary, fontWeight: '600' }}>Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {contactEditing ? (
                  <ContactEditForm
                    initialValues={{
                      phone: playerData?.phone ?? '',
                      email: playerData?.email ?? '',
                      date_of_birth: playerData?.date_of_birth ? playerData.date_of_birth.split('T')[0] : '',
                      discord_handle: playerData?.discord_handle ?? '',
                    }}
                    onSave={handleContactSave}
                    onCancel={() => setContactEditing(false)}
                  />
                ) : (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    Tap Edit to update your phone, email, or other info
                  </Text>
                )}
              </EnhancedCard>
            )}

            {/* Index Breakdown Card (collapsible, contains rounds sub-sections) */}
            {indexBreakdown && (indexBreakdown.match_index != null || indexBreakdown.tournament_index != null) && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                {/* Header row */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setIndexBreakdownExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, flex: 1, marginBottom: 0 }]}>Index Breakdown</Text>
                  <Text style={{ fontSize: 18, color: colors.textSecondary }}>
                    {indexBreakdownExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {/* Collapsed summary */}
                {!indexBreakdownExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    Combined {indexBreakdown.stored_index != null ? Number(indexBreakdown.stored_index).toFixed(1) : '—'} · Tap to expand
                  </Text>
                )}

                {indexBreakdownExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    {/* Stat tiles */}
                    <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm }}>
                      <View style={{ flex: 1, backgroundColor: colors.success + '22', borderRadius: 10, padding: Spacing.sm, alignItems: 'center' }}>
                        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.success }}>
                          {indexBreakdown.match_index != null ? Number(indexBreakdown.match_index).toFixed(1) : 'N/A'}
                        </Text>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                          Match × {(indexBreakdown.match_weight * 100).toFixed(0)}%
                        </Text>
                      </View>

                      <View style={{
                        flex: 1,
                        backgroundColor: indexBreakdown.tournament_source === 'historical' ? colors.warning + '22' : (indexBreakdown.tournament_source === 'real' || indexBreakdown.tournament_source === 'mixed') ? colors.info + '22' : colors.backgroundTertiary,
                        borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                      }}>
                        <Text style={{
                          fontSize: 20, fontWeight: '800',
                          color: indexBreakdown.tournament_source === 'historical' ? colors.warning : (indexBreakdown.tournament_source === 'real' || indexBreakdown.tournament_source === 'mixed') ? colors.info : colors.textSecondary,
                        }}>
                          {indexBreakdown.tournament_index != null ? Number(indexBreakdown.tournament_index).toFixed(1) : 'N/A'}
                        </Text>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                          Tourn × {(indexBreakdown.tournament_weight * 100).toFixed(0)}%
                        </Text>
                        {indexBreakdown.tournament_source !== 'none' && (
                          <View style={{
                            marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8,
                            backgroundColor: indexBreakdown.tournament_source === 'historical' ? colors.warning : indexBreakdown.tournament_source === 'mixed' ? colors.info : colors.success,
                          }}>
                            <Text style={{ fontSize: 9, color: colors.textOnPrimary, fontWeight: '700' }}>
                              {indexBreakdown.tournament_source === 'historical' ? 'HISTORICAL' : indexBreakdown.tournament_source === 'mixed' ? 'MIXED' : 'LIVE'}
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={{
                        flex: 1, backgroundColor: colors.backgroundSecondary,
                        borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                        borderWidth: 2, borderColor: colors.primary,
                      }}>
                        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.primary }}>
                          {indexBreakdown.stored_index != null ? Number(indexBreakdown.stored_index).toFixed(1) : 'N/A'}
                        </Text>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>Combined</Text>
                      </View>
                    </View>

                    {indexBreakdown.tournament_count > 0 && (
                      <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing.sm }}>
                        Based on {indexBreakdown.tournament_count} tournament round{indexBreakdown.tournament_count !== 1 ? 's' : ''}
                      </Text>
                    )}

                    {/* Match Play Rounds sub-section */}
                    {matchPlayCard.length > 0 && (
                      <View style={{ marginTop: Spacing.sm }}>
                        <View style={{ height: 1, backgroundColor: colors.border, marginBottom: Spacing.sm }} />
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => setMatchPlayExpanded((prev) => !prev)}
                          style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}
                        >
                          <Text style={{ fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary, flex: 1 }}>
                            Match Play Rounds
                          </Text>
                          <Text style={{ fontSize: 16, color: colors.textSecondary }}>
                            {matchPlayExpanded ? '▲' : '▼'}
                          </Text>
                        </TouchableOpacity>
                        {!matchPlayExpanded && (
                          <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                            {matchPlayCard.length} round{matchPlayCard.length !== 1 ? 's' : ''} · Tap to expand
                          </Text>
                        )}
                        {matchPlayExpanded && (
                          <View style={{ marginTop: Spacing.sm }}>
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                              Best 8 differentials highlighted in green. Orange border = adjusted score.
                            </Text>
                            <View style={mpStyles.grid}>
                              {matchPlayTiles.map((row, idx) => {
                                const isEmpty = row.__empty;
                                const used = !isEmpty && matchPlayUsedSet.has(idx) && row?.differential != null;
                                const wasAdjusted = !isEmpty && row?.gross_total != null && row?.adjusted_gross_total != null && row.gross_total !== row.adjusted_gross_total;
                                const tileContent = (
                                  <View style={[
                                    mpStyles.tile,
                                    { backgroundColor: colors.cardBackground },
                                    used ? mpStyles.tileUsed : null,
                                    isEmpty ? mpStyles.tileEmpty : null,
                                    wasAdjusted ? mpStyles.tileAdjusted : null,
                                  ]}>
                                    {isEmpty ? (
                                      <Text style={mpStyles.emptyText}>—</Text>
                                    ) : (
                                      <>
                                        <Text style={[mpStyles.grossValue, wasAdjusted ? mpStyles.adjustedText : null, row?.gross_total && !row?.is_historical ? { textDecorationLine: 'underline' } : null]} numberOfLines={1}>
                                          {row?.gross_total ? (wasAdjusted ? `${row.gross_total}/A${row.adjusted_gross_total}` : `${row.gross_total}`) : ''}
                                        </Text>
                                        <Text style={[mpStyles.diffValueSmall, used ? mpStyles.diffUsed : null]}>
                                          Diff: {row?.differential != null ? row.differential.toFixed(1) : '—'}
                                        </Text>
                                        <Text style={mpStyles.dateText} numberOfLines={1}>
                                          {row?.round_date ? formatDateLocal(row.round_date) : ''}
                                        </Text>
                                      </>
                                    )}
                                  </View>
                                );

                                return (
                                  <View key={idx} style={mpStyles.tileWrapper}>
                                    {!isEmpty && row?.match_id ? (
                                      <TouchableOpacity
                                        onPress={() => navigation.navigate('ScoringScreen', {
                                          match: {
                                            id: row.match_id,
                                            course_id: row.course_id,
                                            tee_id: row.tee_id,
                                            player_id: playerId,
                                            readOnly: true,
                                            status: 'completed',
                                            nine_played: row.nine_played
                                          },
                                        })}
                                        activeOpacity={0.7}
                                      >
                                        {tileContent}
                                      </TouchableOpacity>
                                    ) : (
                                      tileContent
                                    )}
                                  </View>
                                );
                              })}
                            </View>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Tournament Rounds sub-section */}
                    {(() => {
                      const usedCount = tournamentUsedWeightedCount;
                      const totalCount = tournamentCardExpanded.length;
                      const hasData = tournamentCard.length > 0;
                      return (
                        <View style={{ marginTop: Spacing.sm }}>
                          <View style={{ height: 1, backgroundColor: colors.border, marginBottom: Spacing.sm }} />
                          <TouchableOpacity
                            activeOpacity={hasData ? 0.7 : 1}
                            onPress={() => hasData && setTournamentExpanded((prev) => !prev)}
                            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}
                          >
                            <Text style={{ fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary, flex: 1 }}>
                              Tournament Rounds
                            </Text>
                            {indexBreakdown?.tournament_source === 'historical' && (
                              <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.warning, marginRight: 8 }}>
                                <Text style={{ fontSize: 9, color: colors.textOnPrimary, fontWeight: '700' }}>HISTORICAL</Text>
                              </View>
                            )}
                            {indexBreakdown?.tournament_source === 'real' && (
                              <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.success, marginRight: 8 }}>
                                <Text style={{ fontSize: 9, color: colors.textOnPrimary, fontWeight: '700' }}>LIVE</Text>
                              </View>
                            )}
                            {indexBreakdown?.tournament_source === 'mixed' && (
                              <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.info, marginRight: 8 }}>
                                <Text style={{ fontSize: 9, color: colors.textOnPrimary, fontWeight: '700' }}>HIST + LIVE</Text>
                              </View>
                            )}
                            {hasData && (
                              <Text style={{ fontSize: 16, color: colors.textSecondary }}>
                                {tournamentExpanded ? '▲' : '▼'}
                              </Text>
                            )}
                          </TouchableOpacity>
                          {!hasData && (
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                              No tournament rounds recorded
                            </Text>
                          )}
                          {hasData && !tournamentExpanded && (
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                              {usedCount} of {totalCount} score{totalCount !== 1 ? 's' : ''} used in index · Tap to expand
                            </Text>
                          )}
                          {hasData && tournamentExpanded && (
                            <View style={{ marginTop: Spacing.sm }}>
                              <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                                {usedCount} of {totalCount} scores used in index (best highlighted). A 2x/3x weighted round appears as multiple tiles.
                                {indexBreakdown?.tournament_source === 'historical' ? ' Historical data.' : indexBreakdown?.tournament_source === 'mixed' ? ' Historical and live rounds combined.' : ''}
                              </Text>
                              <View style={mpStyles.grid}>
                                {tournamentCardExpanded.map(({ row, key, copyNum, totalCopies }) => (
                                  <View key={key} style={mpStyles.tileWrapper}>
                                    <View style={[mpStyles.tile, { backgroundColor: colors.cardBackground }, row.is_used ? mpStyles.tileUsed : null]}>
                                      {totalCopies > 1 && (
                                        <View style={mpStyles.multiplierBadge}>
                                          <Text style={mpStyles.multiplierBadgeText}>{totalCopies}x {copyNum}/{totalCopies}</Text>
                                        </View>
                                      )}
                                      <Text style={[mpStyles.diffValue, row.is_used ? mpStyles.diffUsed : null]}>
                                        {row.differential_9h != null ? Number(row.differential_9h).toFixed(1) : '—'}
                                      </Text>
                                      <Text style={mpStyles.metaText} numberOfLines={1}>Gross {row.gross_score}</Text>
                                      <Text style={mpStyles.metaText} numberOfLines={1}>{row.rating}/{row.slope}</Text>
                                      <Text style={mpStyles.metaText} numberOfLines={1}>
                                        {row.source === 'historical' ? row.course_nickname : row.tournament_name}
                                      </Text>
                                      {row.round_date && row.source !== 'historical' && (
                                        <Text style={mpStyles.dateText} numberOfLines={1}>
                                          {formatDateLocal(row.round_date)}
                                        </Text>
                                      )}
                                    </View>
                                  </View>
                                ))}
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })()}
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Tee Time Preference Card (own profile only) */}
            {isOwnProfile && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setTeePrefsExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, flex: 1, marginBottom: 0 }]}>Tee Time Preference</Text>
                  <Text style={{ fontSize: 18, color: colors.textSecondary }}>
                    {teePrefsExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!teePrefsExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    {TEE_TIME_OPTIONS.find(o => o.value === teeTimePref)?.label ?? 'Not set'} · Tap to change
                  </Text>
                )}

                {teePrefsExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    {TEE_TIME_OPTIONS.map((option) => (
                      <TouchableOpacity
                        key={option.value}
                        onPress={() => setTeeTimePref(option.value)}
                        activeOpacity={0.7}
                        style={{
                          flexDirection: 'row', alignItems: 'center',
                          paddingVertical: 10,
                          borderBottomWidth: 1, borderBottomColor: colors.border,
                        }}
                      >
                        <View style={{
                          width: 22, height: 22, borderRadius: 11,
                          borderWidth: 2, borderColor: colors.primary,
                          backgroundColor: teeTimePref === option.value ? colors.primary : 'transparent',
                          marginRight: Spacing.sm,
                          alignItems: 'center', justifyContent: 'center',
                        }}>
                          {teeTimePref === option.value && (
                            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white }} />
                          )}
                        </View>
                        <Text style={{ fontSize: Typography.sm, color: colors.textPrimary, flex: 1 }}>
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    ))}

                    {teeTimePref === 'other' && (
                      <TextInput
                        style={{
                          marginTop: Spacing.sm,
                          borderWidth: 1, borderColor: colors.border,
                          borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8,
                          fontSize: Typography.sm, color: colors.textPrimary,
                        }}
                        placeholder="Describe your preference..."
                        placeholderTextColor={colors.textSecondary}
                        value={teeTimePrefNote}
                        onChangeText={setTeeTimePrefNote}
                        multiline
                      />
                    )}

                    {teeTimeSaveError && (
                      <Text style={{ color: colors.error, fontSize: Typography.xs, marginTop: Spacing.sm }}>
                        {teeTimeSaveError}
                      </Text>
                    )}

                    <EnhancedButton
                      title={teeTimeSaving ? 'Saving...' : 'Save Preference'}
                      variant="primary"
                      onPress={handleSaveTeeTimePref}
                      disabled={teeTimeSaving}
                      style={{ marginTop: Spacing.md }}
                    />
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Tee Selection by Age Card (own profile only) */}
            {(isOwnProfile || isAdminView) && teeEligibility && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setTeeSelectionExpanded(function(prev) { return !prev; })}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, flex: 1, marginBottom: 0 }]}>Tee Selection by Age</Text>
                  {teeLocked && (
                    <Text style={{ fontSize: 14, marginRight: 6 }}>🔒</Text>
                  )}
                  <Text style={{ fontSize: 18, color: colors.textSecondary }}>
                    {teeSelectionExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!teeSelectionExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    {teeCollapsedLabel}
                  </Text>
                )}

                {teeSelectionExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>

                    {/* Not yet eligible */}
                    {teeAge < 60 && !isAdminView && (
                      <Text style={{ fontSize: Typography.sm, color: colors.textSecondary }}>
                        Age-adjusted tees are available at 60+.
                        {years60Until != null && years60Until > 0 ? ' You become eligible in ' + years60Until + ' year' + (years60Until === 1 ? '' : 's') + '.' : ''}
                      </Text>
                    )}

                    {/* Locked state — read only */}
                    {teeAge >= 60 && teeLocked && !isAdminView && (
                      <View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}>
                          <Text style={{ fontSize: 16, marginRight: 6 }}>🔒</Text>
                          <Text style={{ fontSize: Typography.sm, color: colors.textSecondary, flex: 1 }}>
                            Tee preference is locked for the current season.
                          </Text>
                        </View>
                        <View style={{ backgroundColor: colors.backgroundSecondary, borderRadius: 8, padding: Spacing.sm }}>
                          <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: 2 }}>Current preference</Text>
                          <Text style={{ fontSize: Typography.sm, color: colors.textPrimary, fontWeight: '600' }}>
                            {teeEligibility.uses_age_adjusted
                              ? (teeEligibility.current_preference || 'Age-adjusted (admin configured)')
                              : 'Standard tees'}
                          </Text>
                        </View>
                      </View>
                    )}

                    {/* Editable — 60+ and not locked (or admin override) */}
                    {(teeAge >= 60 || isAdminView) && (!teeLocked || isAdminView) && (
                      <View>
                        {/* Toggle row */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={function() {
                            if (useAgeAdjusted) { setSelectedGroup(null); }
                            setUseAgeAdjusted(function(prev) { return !prev; });
                          }}
                          style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm }}
                        >
                          <View style={{
                            width: 44, height: 26, borderRadius: 13,
                            backgroundColor: useAgeAdjusted ? colors.primary : colors.textLight,
                            justifyContent: 'center', paddingHorizontal: 2, marginRight: Spacing.sm,
                          }}>
                            <View style={{
                              width: 22, height: 22, borderRadius: 11,
                              backgroundColor: colors.white,
                              alignSelf: useAgeAdjusted ? 'flex-end' : 'flex-start',
                              shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                              shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
                            }} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: Typography.sm, color: colors.textPrimary, fontWeight: '600' }}>
                              Use age-adjusted tees
                            </Text>
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                              {teeAge >= 70 ? '70+ may select Grey' : 'Players 60+ may select Light Blue'}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        {/* 60-69: Light Blue tee picker only */}
                        {useAgeAdjusted && teeAge >= 60 && teeAge < 70 && forward60Tees.length > 0 && (
                          <View style={{ marginTop: 4 }}>
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                              Select your tee:
                            </Text>
                            {forward60Tees.map(function(tee) {
                              const group = tee.position_group ?? 2;
                              return (
                                <TouchableOpacity
                                  key={group}
                                  activeOpacity={0.7}
                                  onPress={function() { setSelectedGroup(group); }}
                                  style={{
                                    flexDirection: 'row', alignItems: 'center', padding: Spacing.sm,
                                    borderWidth: 1, borderColor: selectedGroup === group ? colors.primary : colors.border,
                                    borderRadius: 8, marginBottom: Spacing.sm, backgroundColor: selectedGroup === group ? colors.primary + '10' : colors.card,
                                  }}
                                >
                                  <View style={{
                                    width: 20, height: 20, borderRadius: 10,
                                    borderWidth: 2, borderColor: selectedGroup === group ? colors.primary : colors.border,
                                    justifyContent: 'center', alignItems: 'center', marginRight: Spacing.sm,
                                  }}>
                                    {selectedGroup === group && (
                                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary }} />
                                    )}
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: Typography.sm, color: colors.textPrimary }}>{tee.tee_name}</Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                            {!selectedGroup && (
                              <Text style={{ fontSize: Typography.xs, color: colors.warning, marginTop: Spacing.sm }}>
                                Please select a tee to complete your preference.
                              </Text>
                            )}
                          </View>
                        )}

                        {/* 70+: Both Light Blue and Grey tee options */}
                        {useAgeAdjusted && teeAge >= 70 && (forward60Tees.length > 0 || grey70Tees.length > 0) && (
                          <View style={{ marginTop: 4 }}>
                            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                              Select your preferred forward tee:
                            </Text>
                            {/* Light Blue options (60+ tier = group 2) */}
                            {forward60Tees.map(function(tee) {
                              const group = tee.position_group ?? 2;
                              return (
                                <TouchableOpacity
                                  key={group}
                                  activeOpacity={0.7}
                                  onPress={function() { setSelectedGroup(group); }}
                                  style={{
                                    flexDirection: 'row', alignItems: 'center', padding: Spacing.sm,
                                    borderWidth: 1, borderColor: selectedGroup === group ? colors.primary : colors.border,
                                    borderRadius: 8, marginBottom: Spacing.sm, backgroundColor: selectedGroup === group ? colors.primary + '10' : colors.card,
                                  }}
                                >
                                  <View style={{
                                    width: 20, height: 20, borderRadius: 10,
                                    borderWidth: 2, borderColor: selectedGroup === group ? colors.primary : colors.border,
                                    justifyContent: 'center', alignItems: 'center', marginRight: Spacing.sm,
                                  }}>
                                    {selectedGroup === group && (
                                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary }} />
                                    )}
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: Typography.sm, color: colors.textPrimary }}>{tee.tee_name}</Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                            {/* Grey options (70+ tier = group 3) */}
                            {grey70Tees.map(function(tee) {
                              const group = tee.position_group ?? 3;
                              return (
                                <TouchableOpacity
                                  key={group}
                                  onPress={function() { setSelectedGroup(group); }}
                                  activeOpacity={0.7}
                                  style={{
                                    flexDirection: 'row', alignItems: 'center',
                                    paddingVertical: 10,
                                    borderBottomWidth: 1, borderBottomColor: colors.border,
                                  }}
                                >
                                  <View style={{
                                    width: 22, height: 22, borderRadius: 11,
                                    borderWidth: 2, borderColor: colors.primary,
                                    backgroundColor: selectedGroup === group ? colors.primary : 'transparent',
                                    marginRight: Spacing.sm, alignItems: 'center', justifyContent: 'center',
                                  }}>
                                    {selectedGroup === group && (
                                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white }} />
                                    )}
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: Typography.sm, color: colors.textPrimary }}>{tee.tee_name}</Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                            {teeAge >= 70 && !selectedGroup && (
                              <Text style={{ fontSize: Typography.xs, color: colors.warning, marginTop: Spacing.sm }}>
                                Please select a tee to complete your preference.
                              </Text>
                            )}
                          </View>
                        )}

                        {teeSelectionSaveError && (
                          <Text style={{ color: colors.error, fontSize: Typography.xs, marginTop: Spacing.sm }}>
                            {teeSelectionSaveError}
                          </Text>
                        )}

                        <EnhancedButton
                          title={teeSelectionSaving ? 'Saving...' : 'Save'}
                          variant="primary"
                          onPress={handleSaveTeeSelection}
                          disabled={teeSelectionSaving}
                          style={{ marginTop: Spacing.md }}
                        />
                      </View>
                    )}
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Pot Game Opt-in Card (own profile only) */}
            {isOwnProfile && seasonId && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setSideGamesExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, flex: 1, marginBottom: 0 }]}>Side Games</Text>
                  <Text style={{ fontSize: 18, color: colors.textSecondary }}>
                    {sideGamesExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!sideGamesExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    {sideGames.in_pot_game || sideGames.in_kp_game
                      ? [
                          sideGames.in_pot_game && `✓ Pot Game${sideGames.has_paid ? ' (Paid)' : ` ($${sideGamesFee.pot_game_fee} due)`}`,
                          sideGames.in_kp_game && `✓ KP Game${sideGames.has_paid ? ' (Paid)' : ` ($${sideGamesFee.kp_game_fee} due)`}`,
                        ].filter(Boolean).join(' • ') || 'Tap to join side games'
                      : 'Tap to join side games'}
                  </Text>
                )}

                {sideGamesExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                      Join the pot game for weekly low gross/net payouts.
                    </Text>

                    {/* Pot Game */}
                    <View style={{
                      borderWidth: 1,
                      borderColor: sideGames.in_pot_game ? colors.success : colors.border,
                      borderRadius: 8,
                      padding: Spacing.sm,
                      marginBottom: Spacing.sm,
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs }}>
                        <Text style={{ fontSize: 18, marginRight: Spacing.xs }}>🪙</Text>
                        <Text style={{ fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary, flex: 1 }}>
                          Pot Game
                        </Text>
                        {sideGamesFee.pot_game_fee > 0 && (
                          <Text style={{ fontSize: Typography.xs, color: colors.primary, fontWeight: '600' }}>
                            ${sideGamesFee.pot_game_fee}
                          </Text>
                        )}
                      </View>
                      <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                        Weekly low gross and low net payouts from the season pot.
                      </Text>

                      {sideGames.in_pot_game ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {sideGames.has_paid ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.success + '22', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: 6 }}>
                              <Text style={{ fontSize: Typography.xs, color: colors.success, fontWeight: '600' }}>
                                ✓ Enrolled & Paid
                              </Text>
                            </View>
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.warning + '22', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: 6, marginRight: Spacing.sm }}>
                                <Text style={{ fontSize: Typography.xs, color: colors.warning, fontWeight: '600' }}>
                                  Enrolled — Payment Due
                                </Text>
                              </View>
                              {sideGamesFee.pot_game_fee > 0 && (
                                <Text style={{ fontSize: Typography.xs, color: colors.warning, fontWeight: '600' }}>
                                  ${(sideGamesFee.pot_game_fee - (sideGames.amount_paid || 0)).toFixed(2)} owed
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                      ) : (
                        <EnhancedButton
                          title={sideGamesSaving ? 'Enrolling...' : 'Join Pot Game'}
                          variant="primary"
                          onPress={() => handleSaveSideGames('pot')}
                          disabled={sideGamesSaving}
                          size="sm"
                        />
                      )}
                    </View>

                    {/* KP Game */}
                    <View style={{
                      borderWidth: 1,
                      borderColor: sideGames.in_kp_game ? colors.success : colors.border,
                      borderRadius: 8,
                      padding: Spacing.sm,
                      marginBottom: Spacing.sm,
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs }}>
                        <Text style={{ fontSize: 18, marginRight: Spacing.xs }}>🎯</Text>
                        <Text style={{ fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary, flex: 1 }}>
                          KP Game (Closest to Pin)
                        </Text>
                        {sideGamesFee.kp_game_fee > 0 && (
                          <Text style={{ fontSize: Typography.xs, color: colors.primary, fontWeight: '600' }}>
                            ${sideGamesFee.kp_game_fee}
                          </Text>
                        )}
                      </View>
                      <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                        Par 3 closest-to-the-pin contest each round.
                      </Text>

                      {sideGames.in_kp_game ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {sideGames.has_paid ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.success + '22', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: 6 }}>
                              <Text style={{ fontSize: Typography.xs, color: colors.success, fontWeight: '600' }}>
                                ✓ Enrolled & Paid
                              </Text>
                            </View>
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.warning + '22', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: 6, marginRight: Spacing.sm }}>
                                <Text style={{ fontSize: Typography.xs, color: colors.warning, fontWeight: '600' }}>
                                  Enrolled — Payment Due
                                </Text>
                              </View>
                              {sideGamesFee.kp_game_fee > 0 && (
                                <Text style={{ fontSize: Typography.xs, color: colors.warning, fontWeight: '600' }}>
                                  ${(sideGamesFee.kp_game_fee - (sideGames.amount_paid || 0)).toFixed(2)} owed
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                      ) : (
                        <EnhancedButton
                          title={sideGamesSaving ? 'Enrolling...' : 'Join KP Game'}
                          variant="primary"
                          onPress={() => handleSaveSideGames('kp')}
                          disabled={sideGamesSaving}
                          size="sm"
                        />
                      )}
                    </View>

                    {sideGamesSaveError && (
                      <Text style={{ color: colors.error, fontSize: Typography.xs, marginTop: Spacing.sm }}>
                        {sideGamesSaveError}
                      </Text>
                    )}
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Calendar Sync Card (own profile only) */}
            {isOwnProfile && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setCalendarSyncExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[{ fontSize: Typography.lg, fontWeight: '600', color: colors.textPrimary, flex: 1, marginBottom: 0 }]}>Calendar Sync</Text>
                  <Text style={{ fontSize: 18, color: colors.textSecondary }}>
                    {calendarSyncExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!calendarSyncExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 4 }}>
                    {calendarSyncEnabled 
                      ? '📅 Auto-sync tee times to device calendar' 
                      : 'Tap to sync upcoming matches to your calendar'}
                  </Text>
                )}

                {calendarSyncExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm }}>
                      Automatically add your upcoming tee times to your device calendar. Updates when tee times change.
                    </Text>

                    {/* Toggle row */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={async () => {
                        if (!calendarSyncEnabled) {
                          // Request permission before enabling
                          setCalendarSyncLoading(true);
                          try {
                            const { status } = await Calendar.requestCalendarPermissionsAsync();
                            if (status === 'granted') {
                              setCalendarSyncEnabled(true);
                              await AsyncStorage.setItem(`@saps_calendar_sync_${playerId}`, 'true');
                              // Sync upcoming matches immediately after enabling
                              try {
                                const { calendarService } = await import('../services/calendarService');
                                const { data: matches } = await supabase
                                  .rpc('get_player_matches_by_id', { p_player_id: playerId });
                                const upcomingMatches = (matches || []).filter(m =>
                                  m.status === 'scheduled' || m.status === 'upcoming'
                                );
                                const results = await calendarService.syncUpcomingMatches(playerId, upcomingMatches);
                                if (results.success.length > 0) {
                                  Alert.alert(
                                    'Calendar Sync On',
                                    `${results.success.length} upcoming match${results.success.length !== 1 ? 'es' : ''} synced to your calendar.`
                                  );
                                }
                              } catch (syncError) {
                                console.error('Initial calendar sync error:', syncError);
                              }
                            } else {
                              Alert.alert('Permission Required', 'Calendar access is needed to sync tee times.');
                            }
                          } catch (error) {
                            console.error('Calendar permission error:', error);
                          } finally {
                            setCalendarSyncLoading(false);
                          }
                        } else {
                          setCalendarSyncEnabled(false);
                          AsyncStorage.setItem(`@saps_calendar_sync_${playerId}`, 'false').catch(() => {});
                        }
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm }}
                    >
                      <View style={{
                        width: 44, height: 26, borderRadius: 13,
                        backgroundColor: calendarSyncEnabled ? colors.primary : colors.textLight,
                        justifyContent: 'center', paddingHorizontal: 2, marginRight: Spacing.sm,
                      }}>
                        <View style={{
                          width: 22, height: 22, borderRadius: 11,
                          backgroundColor: colors.white,
                          alignSelf: calendarSyncEnabled ? 'flex-end' : 'flex-start',
                          shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
                        }} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: Typography.sm, color: colors.textPrimary, fontWeight: '600' }}>
                          {calendarSyncEnabled ? 'Calendar Sync On' : 'Enable Calendar Sync'}
                        </Text>
                        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary, marginTop: 2 }}>
                          {calendarSyncEnabled 
                            ? 'Upcoming matches will be added to your calendar' 
                            : 'Requires calendar permission'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {calendarSyncEnabled && (
                      <TouchableOpacity
                        style={[{
                          backgroundColor: colors.primary,
                          paddingVertical: 12,
                          paddingHorizontal: Spacing.md,
                          borderRadius: 8,
                          alignItems: 'center',
                          marginTop: Spacing.sm,
                        }, calendarSyncLoading && { opacity: 0.6 }]}
                        onPress={async () => {
                          setCalendarSyncLoading(true);
                          try {
                            const { calendarService } = await import('../services/calendarService');
                            const { data: matches } = await supabase
                              .rpc('get_player_matches_by_id', { p_player_id: playerId });
                            
                            const upcomingMatches = (matches || []).filter(m => 
                              m.status === 'scheduled' || m.status === 'upcoming'
                            );
                            
                            const results = await calendarService.syncUpcomingMatches(playerId, upcomingMatches);
                            Alert.alert(
                              'Sync Complete',
                              `Synced ${results.success.length} match${results.success.length !== 1 ? 'es' : ''} to calendar${results.failed.length > 0 ? `, ${results.failed.length} failed` : ''}`
                            );
                          } catch (error) {
                            Alert.alert('Error', 'Failed to sync matches to calendar.');
                            console.error('Calendar sync error:', error);
                          } finally {
                            setCalendarSyncLoading(false);
                          }
                        }}
                        disabled={calendarSyncLoading}
                      >
                        <Text style={{ color: colors.white, fontSize: Typography.sm, fontWeight: '600' }}>
                          {calendarSyncLoading ? 'Syncing...' : 'Sync Now'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </EnhancedCard>
            )}

          </>
        )}
      </ScrollView>
    </View>
  );
}

const makeMpStyles = (colors) => StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  tileWrapper: {
    width: '25%',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  tile: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius?.card || 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    minHeight: 88,
    position: 'relative',
  },
  multiplierBadge: {
    position: 'absolute',
    top: -8,
    right: -4,
    backgroundColor: colors.success,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    zIndex: 1,
  },
  multiplierBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: colors.textOnPrimary,
  },
  tileUsed: {
    backgroundColor: colors.success + '22',
    borderColor: colors.success,
  },
  tileAdjusted: {
    borderColor: colors.warning,
    borderWidth: 2,
  },
  tileEmpty: {
    opacity: 0.5,
  },
  grossValue: {
    fontSize: Typography.md || 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  diffValue: {
    fontSize: Typography.lg || 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  diffValueSmall: {
    fontSize: Typography.sm || 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  diffUsed: {
    color: colors.success,
  },
  metaText: {
    fontSize: Typography.xs || 10,
    color: colors.textSecondary,
  },
  adjustedText: {
    color: colors.warning,
    fontWeight: '600',
  },
  dateText: {
    marginTop: 2,
    fontSize: Typography.xs || 10,
    color: colors.textLight,
  },
  emptyText: {
    fontSize: Typography.lg || 16,
    color: colors.textLight,
  },
});
