import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { useAuth } from '../contexts/AuthContext';
import { PlayerProfile } from '@saps-golf/core';
import { ContactInfo } from '../components/ContactInfo';
import {
  Box,
  Typography,
  CircularProgress,
  Paper,
  Grid,
  Button,
  Divider,
  Alert,
  Chip,
  Stack,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  InputAdornment,
  IconButton,
  Snackbar,
  Collapse,
  FormControl,
  RadioGroup,
  FormControlLabel,
  Radio,
} from '@mui/material';
import {
  KeyboardArrowLeft as BackIcon,
  Save as SaveIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  AccessTime as AccessTimeIcon,
  GolfCourse as GolfCourseIcon,
  Casino as CasinoIcon,
  CheckCircle as CheckCircleIcon,
  HourglassEmpty as PendingIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  AutoAwesome as AutoAwesomeIcon,
  PhotoCamera as PhotoCameraIcon,
} from '@mui/icons-material';
import { useLeague } from '../contexts/LeagueContext';
import { PlayerTeePreferences } from '../components/player/PlayerTeePreferences';
import PlayerCareerReview from '../components/player/PlayerCareerReview';
import { PlayerAvatar } from '../components/PlayerAvatar';
import IndexTrendChart, { IndexTrendPoint } from '../components/player/IndexTrendChart';
import PhotoCropDialog from '../components/player/PhotoCropDialog';
import MainHero from '../components/common/MainHero';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';

const PlayerDetails: React.FC = () => {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();
  const { player, isAdmin, isLinked } = useAuth();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const log = useDebugLogger('core', 'PlayerDetails');
  const playerService = useMemo(() => serviceFactory.getPlayerService(), [serviceFactory]);

  const getYearsInLeague = (yearJoined?: number | null, skippedYears?: number[] | null) => {
    if (!yearJoined) return null;
    const currentYear = new Date().getFullYear();
    const rawYears = Math.max(0, currentYear - yearJoined + 1);
    const validSkippedYears = Array.isArray(skippedYears)
      ? skippedYears.filter((year) => Number.isFinite(Number(year)) && Number(year) >= yearJoined && Number(year) <= currentYear)
      : [];

    return Math.max(0, rawYears - validSkippedYears.length);
  };

  const resolveJoinYear = (record: any): number | null => {
    if (!record) return null;
    if (record.year_joined != null) return Number(record.year_joined);
    if (record.years_active != null) return new Date().getFullYear() - Number(record.years_active);
    return null;
  };

  type IndexBreakdown = {
    match_index: number | null;
    tournament_index: number | null;
    tournament_source: 'real' | 'historical' | 'mixed' | 'none';
    tournament_count: number;
    match_weight: number;
    tournament_weight: number;
    combined_raw: number | null;
    stored_index: number | null;
    season_id: string | null;
    season_name: string | null;
    is_first_year: boolean;
  };
  type TournamentCardRow = {
    row_id: string;
    source: 'real' | 'historical';
    tournament_name: string;
    round_date: string | null;
    course_nickname: string;
    gross_score: number;
    rating: number;
    slope: number;
    differential_9h: number;
    is_used: boolean;
    times_counted: number;   // copies of this nine that made best-N
    total_copies: number;    // copies to display = the round's 2x/3x weight
  };

  type MatchPlayCardRow = {
    match_id: string | null;
    differential: number | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    tee_name: string | null;
    round_date: string | null;
    is_historical: boolean | null;
  };
  
  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [indexBreakdown, setIndexBreakdown] = useState<IndexBreakdown | null>(null);
  const [tournamentCard, setTournamentCard] = useState<TournamentCardRow[]>([]);
  const [indexTrend, setIndexTrend] = useState<IndexTrendPoint[]>([]);
  // Expand each nine into total_copies cards (its 2x/3x weight) so a weighted
  // round visibly reads as all its copies — 6 for 3x, 4 for 2x. Highlight only
  // the first `times_counted` copies (the ones that actually made best-N); the
  // rest show but read as unused.
  const tournamentCardExpanded = useMemo(
    () =>
      tournamentCard.flatMap((row, idx) => {
        const total = Math.max(row.total_copies ?? 1, 1);
        const used = row.times_counted ?? 0;
        return Array.from({ length: total }, (_, copyIdx) => ({
          row,
          key: `t-${row.row_id}-${idx}-${copyIdx}`,
          copyNum: copyIdx + 1,
          totalCopies: total,
          isUsed: copyIdx < used,
        }));
      }),
    [tournamentCard]
  );
  const tournamentUsedWeightedCount = useMemo(
    () => tournamentCard.reduce((sum, r) => sum + r.times_counted, 0),
    [tournamentCard]
  );
  const [matchPlayCard, setMatchPlayCard] = useState<MatchPlayCardRow[]>([]);
  const [matchPlayExpanded, setMatchPlayExpanded] = useState(false);
  const [tournamentExpanded, setTournamentExpanded] = useState(false);
  
  const [contactForm, setContactForm] = useState({ phone: '', email: '', date_of_birth: '', discord_handle: '' });
  const [editingContact, setEditingContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactAlert, setContactAlert] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);

  // Profile photo upload state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const PHOTO_MAX_BYTES = 2 * 1024 * 1024; // must match the 2MB bucket limit
  const PHOTO_MIME_EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  // Password change state
  const [passwordData, setPasswordData] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete account state
  const [deleteAccountDialog, setDeleteAccountDialog] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Notification state
  const [notification, setNotification] = useState({
    open: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning',
  });

  // Season Preferences state
  const [teeTimePreference, setTeeTimePreference] = useState<'dont_care' | 'before_4pm' | 'after_4pm' | 'other' | null>(null);
  const [teeTimePreferenceNote, setTeeTimePreferenceNote] = useState('');
  const [teeTimeSaving, setTeeTimeSaving] = useState(false);
  const [activeSeason, setActiveSeason] = useState<{ id: string; name: string; pot_game_fee: number; kp_game_fee: number } | null>(null);
  const [sideGames, setSideGames] = useState<{ in_pot_game: boolean; in_kp_game: boolean; has_paid: boolean; amount_paid: number } | null>(null);
  const [sideGamesSaving, setSideGamesSaving] = useState(false);
  const [enrollConfirm, setEnrollConfirm] = useState<'pot' | 'kp' | null>(null);
  const [seasonPrefsLoading, setSeasonPrefsLoading] = useState(false);
  
  // Collapsible section states
  const [teeTimeExpanded, setTeeTimeExpanded] = useState(false);
  const [teeBoxExpanded, setTeeBoxExpanded] = useState(false);
  const [sideGamesExpanded, setSideGamesExpanded] = useState(false);

  const { features } = useLeague();
  const isOwnProfile = player?.id === playerId;

  // Load season preferences data
  const loadSeasonPreferences = useCallback(async () => {
    if (!isLinked || !player?.id) return;
    setSeasonPrefsLoading(true);
    try {
      // Load tee time preference
      const { data: p } = await (supabase as any)
        .from('players')
        .select('tee_time_preference, tee_time_preference_note')
        .eq('id', player.id)
        .single();
      if (p) {
        setTeeTimePreference(p.tee_time_preference ?? null);
        setTeeTimePreferenceNote(p.tee_time_preference_note ?? '');
      }

      // Load side games
      if (features.sideGames) {
        const { data: season } = await (supabase as any)
          .from('seasons')
          .select('id, name, pot_game_fee, kp_game_fee')
          .eq('is_active', true)
          .single();
        if (season) {
          setActiveSeason({
            id: season.id,
            name: season.name,
            pot_game_fee: season.pot_game_fee ?? 0,
            kp_game_fee: season.kp_game_fee ?? 0,
          });
          
          // Use RPC to get side games (like mobile app does)
          const { data: allSideGames, error: sgError } = await (supabase as any).rpc('get_player_side_games', {});
          
          if (sgError) {
            log('Side games RPC error:', sgError);
          }
          
          // Find this player's record
          const sgData = allSideGames?.find((sg: any) => sg.player_id === player.id);
          
          if (sgData) {
            setSideGames({
              in_pot_game: sgData.in_pot_game ?? false,
              in_kp_game: sgData.in_kp_game ?? false,
              has_paid: sgData.has_paid ?? false,
              amount_paid: sgData.amount_paid ?? 0,
            });
          } else {
            // No record found - player not enrolled
            setSideGames({ in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 });
          }
        }
      }
    } catch (e) {
      log('Error loading season preferences', e);
    } finally {
      setSeasonPrefsLoading(false);
    }
  }, [isLinked, player?.id, supabase, features.sideGames]);

  // Load season preferences on mount
  useEffect(() => {
    loadSeasonPreferences();
  }, [loadSeasonPreferences]);
  useEffect(() => {
    const loadPlayerData = async () => {
      if (!playerId) {
        setError('Player ID is required');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // First get the active season
        const activeSeasonRes = await supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .limit(1)
          .single();

        // Then fetch player data using available PlayerRepository methods
        // Note: PlayerRepository is returned by getPlayerService() until PlayerService is implemented
        const [playerProfile, breakdownResult, tournamentResult, matchPlayResult, indexTrendResult, currentWeekResult] = await Promise.all([
          playerService.getPlayerById(playerId),
          supabase.rpc('get_player_index_breakdown' as any, { p_player_id: playerId }),
          supabase.rpc('get_player_tournament_handicap_card' as any, { p_player_id: playerId, p_season_id: activeSeasonRes.data?.id }),
          supabase.rpc('get_player_handicap_card' as any, { p_player_id: playerId }),
          activeSeasonRes.data?.id
            ? supabase
                .from('player_index_history')
                .select('week_number, index_value')
                // Weekly trend only; the fixed season-end snapshot is a separate row.
                .or('source.is.null,source.neq.season_end')
                .eq('player_id', playerId)
                .eq('season_id', activeSeasonRes.data.id)
                .order('week_number', { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          // Latest completed match week — used to cap the index trend so we don't
          // plot the pre-seeded carry-forward rows for weeks that haven't happened.
          activeSeasonRes.data?.id
            ? supabase
                .from('matches')
                .select('week_number')
                .eq('season_id', activeSeasonRes.data.id)
                .eq('status', 'completed')
                .order('week_number', { ascending: false })
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);
        
        if (!playerProfile) throw new Error('Player not found');
        setProfile(playerProfile);
        setContactForm({
          phone: playerProfile.phone ?? '',
          email: playerProfile.email ?? '',
          date_of_birth: (playerProfile as any)?.date_of_birth
            ? (playerProfile as any).date_of_birth.split('T')[0]
            : '',
          discord_handle: (playerProfile as any)?.discord_handle ?? '',
        });

        if (!breakdownResult.error && breakdownResult.data) {
          setIndexBreakdown(breakdownResult.data as unknown as IndexBreakdown);
        } else {
          setIndexBreakdown(null);
        }

        if (tournamentResult.error) {
          console.error('Tournament card RPC error:', tournamentResult.error);
          setTournamentCard([]);
        } else {
          setTournamentCard(Array.isArray(tournamentResult.data) ? tournamentResult.data as unknown as TournamentCardRow[] : []);
        }

        if (!matchPlayResult.error && matchPlayResult.data) {
          setMatchPlayCard(Array.isArray(matchPlayResult.data) ? matchPlayResult.data : []);
        } else {
          setMatchPlayCard([]);
        }

        if (!indexTrendResult.error && Array.isArray(indexTrendResult.data)) {
          const mapped = indexTrendResult.data.map((r: any) => ({
            week_number: Number(r.week_number),
            index_value: Number(r.index_value),
          }));
          // Cap at the latest completed week so the graph stops at "now" rather
          // than trailing flat marks across future weeks. Fall back to the full
          // set if we couldn't determine the current week (e.g. pre-season).
          const currentWeek = Number((currentWeekResult as any)?.data?.week_number) || 0;
          setIndexTrend(
            currentWeek > 0 ? mapped.filter((p) => p.week_number <= currentWeek) : mapped
          );
        } else {
          setIndexTrend([]);
        }
      } catch (error: any) {
        log('Error loading player data:', error);
        setError(error.message || 'Failed to load player data');
      } finally {
        setLoading(false);
      }
    };

    loadPlayerData();
  }, [playerId, playerService]);

  // Handle back navigation — use explicit URL so direct links don't exit the app
  const handleBack = () => {
    navigate('/players');
  };

  // Validate the picked file, then open the crop dialog. The actual upload
  // happens on crop confirm (uploadPhotoBlob) with the cropped square.
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file || !playerId) return;

    if (!PHOTO_MIME_EXT[file.type]) {
      setNotification({ open: true, message: 'Please choose a JPEG, PNG, or WebP image.', severity: 'error' });
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setNotification({ open: true, message: 'Image must be 2MB or smaller.', severity: 'error' });
      return;
    }
    setCropFile(file);
  };

  // Upload the cropped square (always JPEG) and save the URL. Path is always
  // {playerId}.jpg so the upsert overwrites the same object each time.
  const uploadPhotoBlob = async (blob: Blob) => {
    if (!playerId) return;
    setCropFile(null);
    setUploadingPhoto(true);
    try {
      const path = `${playerId}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('profile-photos')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('profile-photos').getPublicUrl(path);
      // Cache-bust so the new photo shows immediately even though the path is unchanged
      const photoUrl = `${pub.publicUrl}?v=${Date.now()}`;

      const { error: rpcError } = await (supabase as any).rpc('update_own_profile', {
        p_profile_photo_url: photoUrl,
      });
      if (rpcError) throw rpcError;

      setProfile((prev: PlayerProfile | null) => prev ? { ...prev, profile_photo_url: photoUrl } : prev);
      setNotification({ open: true, message: 'Profile photo updated.', severity: 'success' });
    } catch (err: any) {
      setNotification({ open: true, message: err.message || 'Failed to upload photo.', severity: 'error' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleContactSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setContactAlert(null);
    try {
      const { error } = await supabase.rpc('update_own_profile' as any, {
        p_name: null,
        p_phone: contactForm.phone || null,
        p_date_of_birth: contactForm.date_of_birth || null,
        p_year_joined: null,
        p_discord_handle: contactForm.discord_handle || null,
        p_tee_time_preference: null,
        p_tee_time_preference_note: null,
        p_email: contactForm.email || null,
      });
      if (error) throw error;
      setProfile((prev: PlayerProfile | null) => prev ? { ...prev, phone: contactForm.phone || null, email: contactForm.email, date_of_birth: contactForm.date_of_birth || null, discord_handle: contactForm.discord_handle || null } : prev);
      setContactAlert({ severity: 'success', message: 'Profile updated.' });
    } catch (err: any) {
      setContactAlert({ severity: 'error', message: err.message || 'Failed to save.' });
    } finally {
      setSavingContact(false);
    }
  };

  // Password change handlers
  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setPasswordData(prev => ({ ...prev, [name]: value }));
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setNotification({ open: true, message: 'New passwords do not match', severity: 'error' });
      return;
    }
    if (passwordData.newPassword.length < 6) {
      setNotification({ open: true, message: 'Password must be at least 6 characters', severity: 'error' });
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordData.newPassword });
      if (error) throw error;
      setPasswordData({ newPassword: '', confirmPassword: '' });
      setNotification({ open: true, message: 'Password updated successfully', severity: 'success' });
    } catch (error: any) {
      setNotification({ open: true, message: error.message || 'Failed to update password', severity: 'error' });
    } finally {
      setSavingPassword(false);
    }
  };

  // Delete account handlers
  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      setNotification({ open: true, message: 'Please type DELETE to confirm', severity: 'error' });
      return;
    }
    setDeletingAccount(true);
    try {
      setNotification({ open: true, message: 'Account deletion initiated. You will be signed out.', severity: 'info' });
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (error: any) {
      setNotification({ open: true, message: error.message || 'Failed to delete account', severity: 'error' });
    } finally {
      setDeletingAccount(false);
      setDeleteAccountDialog(false);
    }
  };

  // Season Preferences handlers
  const handleSaveTeeTime = async () => {
    if (!player?.id) return;
    setTeeTimeSaving(true);
    try {
      const { error } = await (supabase as any).rpc('update_own_profile', {
        p_name: null,
        p_phone: null,
        p_date_of_birth: null,
        p_year_joined: null,
        p_discord_handle: null,
        p_tee_time_preference: teeTimePreference,
        p_tee_time_preference_note: teeTimePreference === 'other' ? (teeTimePreferenceNote || null) : null,
      });
      if (error) throw error;
      setNotification({ open: true, message: 'Tee time preference saved.', severity: 'success' });
    } catch (e: any) {
      setNotification({ open: true, message: e.message || 'Failed to save preference', severity: 'error' });
    } finally {
      setTeeTimeSaving(false);
    }
  };

  const handleEnrollSideGame = async (game: 'pot' | 'kp') => {
    if (!player?.id || !activeSeason) return;
    setSideGamesSaving(true);
    try {
      const current = sideGames ?? { in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 };
      const { error } = await (supabase as any).rpc('set_player_side_games', {
        p_player_id: player.id,
        p_season_id: activeSeason.id,
        p_in_pot_game: game === 'pot' ? true : current.in_pot_game,
        p_in_kp_game: game === 'kp' ? true : current.in_kp_game,
        p_has_paid: current.has_paid,
        p_amount_paid: current.amount_paid,
      });
      if (error) throw error;
      setSideGames(prev => ({
        ...(prev ?? { in_pot_game: false, in_kp_game: false, has_paid: false, amount_paid: 0 }),
        [game === 'pot' ? 'in_pot_game' : 'in_kp_game']: true,
      }));
      setNotification({
        open: true,
        message: `You're enrolled in the ${game === 'pot' ? 'Pot' : 'KP'} Game! Bring your payment to the next round.`,
        severity: 'success',
      });
    } catch (e: any) {
      setNotification({ open: true, message: e.message || 'Failed to enroll', severity: 'error' });
    } finally {
      setSideGamesSaving(false);
      setEnrollConfirm(null);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !profile) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">
          {error || 'Player not found'}
        </Alert>
        <Box sx={{ mt: 2 }}>
          <Button 
            startIcon={<BackIcon />} 
            variant="outlined" 
            onClick={handleBack}
          >
            
          </Button>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title={isOwnProfile ? 'My Profile' : 'Player Details'}
        subtitle={profile?.name}
        showBackButton
        onBackClick={handleBack}
      />

      {/* First-year banner */}
      {profile?.year_joined === new Date().getFullYear() && (
        <Alert
          severity="warning"
          icon={<AutoAwesomeIcon />}
          sx={{ mb: { xs: 2, sm: 3 }, fontWeight: 500 }}
        >
          First Season — {new Date().getFullYear()} is {profile.name}'s first year in the league
        </Alert>
      )}

      {/* Player Profile Card */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2, gap: { xs: 1, sm: 0 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
            <Box sx={{ position: 'relative', mr: 2 }}>
              <PlayerAvatar
                name={profile.name}
                photoUrl={profile.profile_photo_url}
                size={64}
                sx={{ width: { xs: 48, sm: 64 }, height: { xs: 48, sm: 64 }, fontSize: { xs: '1.1rem', sm: '1.4rem' } }}
              />
              {isOwnProfile && (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={handlePhotoSelect}
                  />
                  <IconButton
                    size="small"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    sx={{
                      position: 'absolute',
                      bottom: -4,
                      right: -4,
                      bgcolor: 'background.paper',
                      border: '1px solid',
                      borderColor: 'divider',
                      width: 24,
                      height: 24,
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    {uploadingPhoto ? <CircularProgress size={14} /> : <PhotoCameraIcon sx={{ fontSize: 14 }} />}
                  </IconButton>
                </>
              )}
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h5" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>{profile.name}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <ContactInfo 
                  email={profile.email}
                  phone={profile.phone}
                  variant="body2"
                  showIcons={true}
                  direction="column"
                  spacing={0.25}
                />
              </Box>
            </Box>
            <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
              <Chip 
                label={profile.is_active ? 'Active' : 'Inactive'} 
                color={profile.is_active ? 'success' : 'default'} 
                size="small"
              />
            </Box>
          </Box>
          <Box sx={{ ml: 'auto', display: { xs: 'none', sm: 'block' } }}>
            <Chip 
              label={profile.is_active ? 'Active' : 'Inactive'} 
              color={profile.is_active ? 'success' : 'default'} 
              size="small"
            />
          </Box>
        </Box>
        
        <Divider sx={{ my: 2 }} />
        
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Index</Typography>
            <Typography variant="body1">{profile.index?.toFixed(1) || 'N/A'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Years in League</Typography>
            <Typography variant="body1">{getYearsInLeague(resolveJoinYear(profile as any), (profile as any)?.skipped_years) ?? 'N/A'}</Typography>
          </Grid>
          {profile.date_of_birth && (
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Date of Birth</Typography>
              <Typography variant="body1">
                {format(parseDateLocal(profile.date_of_birth)!, 'MMMM d, yyyy')}
              </Typography>
            </Grid>
          )}
        </Grid>
      </Paper>
      {/* Weekly index trend (current season) */}
      {indexTrend.length > 0 && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom>Index Trend — This Season</Typography>
          <IndexTrendChart points={indexTrend} />
        </Paper>
      )}

      {/* Career Review — multi-season history from player_season_recap */}
      <PlayerCareerReview playerId={playerId!} />

      {/* Edit Contact Info */}
      {(isAdmin || player?.id === profile.id) && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle1">Profile</Typography>
            {!editingContact && (
              <Button size="small" variant="outlined" onClick={() => setEditingContact(true)}>
                Edit
              </Button>
            )}
          </Box>
          {editingContact && (
            <Box component="form" onSubmit={async (e) => { await handleContactSave(e); setEditingContact(false); }} sx={{ mt: 1.5 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Phone"
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Email"
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Date of Birth"
                    type="date"
                    value={contactForm.date_of_birth}
                    onChange={(e) => setContactForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Discord Handle"
                    value={contactForm.discord_handle}
                    onChange={(e) => setContactForm((f) => ({ ...f, discord_handle: e.target.value }))}
                    placeholder="e.g., johnsmith"
                    helperText="Optional — used for league notifications"
                  />
                </Grid>
              </Grid>
              {contactAlert && (
                <Alert severity={contactAlert.severity} sx={{ mt: 1.5 }}>{contactAlert.message}</Alert>
              )}
              <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                <Button type="submit" variant="contained" startIcon={<SaveIcon />} disabled={savingContact}>
                  {savingContact ? 'Saving...' : 'Save'}
                </Button>
                <Button variant="outlined" onClick={() => setEditingContact(false)} disabled={savingContact}>
                  Cancel
                </Button>
              </Box>
            </Box>
          )}
        </Paper>
      )}

      {/* Season Preferences — 3 Collapsible Cards — own profile only */}
      {isOwnProfile && (
        <>
          {/* Tee Time Preference Card */}
          <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
            <Box
              onClick={() => setTeeTimeExpanded(!teeTimeExpanded)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <AccessTimeIcon color="action" />
                <Typography variant="subtitle1">Tee Time Preference</Typography>
              </Box>
              <IconButton size="small">
                {teeTimeExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              </IconButton>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: 4 }}>
              When do you prefer to tee off? Click to set your preference.
            </Typography>
            <Collapse in={teeTimeExpanded}>
              <Box sx={{ mt: 2 }}>
                <FormControl component="fieldset">
                  <RadioGroup
                    value={teeTimePreference ?? ''}
                    onChange={(e) => setTeeTimePreference(e.target.value as any)}
                  >
                    <FormControlLabel value="dont_care" control={<Radio />} label="No preference" />
                    <FormControlLabel value="before_4pm" control={<Radio />} label="Before 4pm" />
                    <FormControlLabel value="after_4pm" control={<Radio />} label="After 4pm" />
                    <FormControlLabel value="other" control={<Radio />} label="Other (specify below)" />
                  </RadioGroup>
                </FormControl>
                {teeTimePreference === 'other' && (
                  <TextField
                    fullWidth
                    size="small"
                    label="Specify your preference"
                    value={teeTimePreferenceNote}
                    onChange={(e) => setTeeTimePreferenceNote(e.target.value)}
                    sx={{ mt: 1.5, maxWidth: 400 }}
                    placeholder="e.g., Wednesdays only, not before 5pm"
                  />
                )}
                <Box sx={{ mt: 2 }}>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<SaveIcon />}
                    onClick={handleSaveTeeTime}
                    disabled={teeTimeSaving}
                  >
                    {teeTimeSaving ? 'Saving…' : 'Save Preference'}
                  </Button>
                </Box>
              </Box>
            </Collapse>
          </Paper>

          {/* Tee Box Selector Card */}
          {activeSeason?.id && (
            <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
              <Box
                onClick={() => setTeeBoxExpanded(!teeBoxExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <GolfCourseIcon color="action" />
                  <Typography variant="subtitle1">Tee Box Selection</Typography>
                </Box>
                <IconButton size="small">
                  {teeBoxExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: 4 }}>
                Choose your preferred tee box for the season.
              </Typography>
              <Collapse in={teeBoxExpanded}>
                <Box sx={{ mt: 2 }}>
                  <PlayerTeePreferences
                    playerId={player!.id}
                    seasonId={activeSeason.id}
                    isAdminView={false}
                  />
                </Box>
              </Collapse>
            </Paper>
          )}

          {/* Side Games Card */}
          {features.sideGames && (
            <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
              <Box
                onClick={() => setSideGamesExpanded(!sideGamesExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CasinoIcon color="action" />
                  <Typography variant="subtitle1">Side Games</Typography>
                </Box>
                <IconButton size="small">
                  {sideGamesExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: 4 }}>
                Join the pot game and/or KP game for this season.
              </Typography>
              <Collapse in={sideGamesExpanded}>
                <Box sx={{ mt: 2 }}>
                  {seasonPrefsLoading ? (
                    <CircularProgress size={24} />
                  ) : !activeSeason ? (
                    <Alert severity="info">No active season found.</Alert>
                  ) : (
                    <Grid container spacing={2}>
                      {/* Pot Game */}
                      <Grid item xs={12} sm={6}>
                        <Box sx={{ border: 1, borderColor: sideGames?.in_pot_game ? 'success.main' : 'divider', borderRadius: 2, p: 2 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <CasinoIcon color={sideGames?.in_pot_game ? 'success' : 'action'} />
                            <Typography variant="subtitle1" fontWeight={600}>Pot Game</Typography>
                            {activeSeason.pot_game_fee > 0 && (
                              <Chip label={`$${activeSeason.pot_game_fee.toFixed(0)}`} size="small" color="primary" variant="outlined" />
                            )}
                          </Box>
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                            Weekly low gross and low net payouts from the season pot.
                          </Typography>
                          {sideGames?.in_pot_game ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {sideGames.has_paid ? (
                                <Chip icon={<CheckCircleIcon />} label="Enrolled & Paid" color="success" size="small" />
                              ) : (
                                <Chip icon={<PendingIcon />} label="Enrolled — Payment Pending" color="warning" size="small" />
                              )}
                            </Box>
                          ) : (
                            <Button
                              variant="contained"
                              size="small"
                              startIcon={<CasinoIcon />}
                              onClick={() => setEnrollConfirm('pot')}
                              disabled={sideGamesSaving}
                            >
                              Join Pot Game
                            </Button>
                          )}
                        </Box>
                      </Grid>

                      {/* KP Game */}
                      <Grid item xs={12} sm={6}>
                        <Box sx={{ border: 1, borderColor: sideGames?.in_kp_game ? 'success.main' : 'divider', borderRadius: 2, p: 2 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <GolfCourseIcon color={sideGames?.in_kp_game ? 'success' : 'action'} />
                            <Typography variant="subtitle1" fontWeight={600}>KP Game</Typography>
                            {activeSeason.kp_game_fee > 0 && (
                              <Chip label={`$${activeSeason.kp_game_fee.toFixed(0)}`} size="small" color="secondary" variant="outlined" />
                            )}
                          </Box>
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                            Closest to the pin competition each week.
                          </Typography>
                          {sideGames?.in_kp_game ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {sideGames.has_paid ? (
                                <Chip icon={<CheckCircleIcon />} label="Enrolled & Paid" color="success" size="small" />
                              ) : (
                                <Chip icon={<PendingIcon />} label="Enrolled — Payment Pending" color="warning" size="small" />
                              )}
                            </Box>
                          ) : (
                            <Button
                              variant="contained"
                              color="secondary"
                              size="small"
                              startIcon={<GolfCourseIcon />}
                              onClick={() => setEnrollConfirm('kp')}
                              disabled={sideGamesSaving}
                            >
                              Join KP Game
                            </Button>
                          )}
                        </Box>
                      </Grid>
                    </Grid>
                  )}
                  <Divider sx={{ mt: 2.5, mb: 1.5 }} />
                  <Typography variant="caption" color="text.secondary">
                    Contact the board if you need to change your enrollment. Payment is tracked by the admin.
                  </Typography>
                </Box>
              </Collapse>
            </Paper>
          )}

          {/* Side Game Enroll Confirmation Dialog */}
          <Dialog open={enrollConfirm !== null} onClose={() => setEnrollConfirm(null)}>
            <DialogTitle>
              Join {enrollConfirm === 'pot' ? 'Pot Game' : 'KP Game'}?
            </DialogTitle>
            <DialogContent>
              <DialogContentText>
                {enrollConfirm === 'pot'
                  ? `You're committing to the Pot Game for ${activeSeason?.name ?? 'this season'}${activeSeason?.pot_game_fee ? ` — $${activeSeason.pot_game_fee.toFixed(0)} due at your next round` : ''}.`
                  : `You're committing to the KP Game for ${activeSeason?.name ?? 'this season'}${activeSeason?.kp_game_fee ? ` — $${activeSeason.kp_game_fee.toFixed(0)} due at your next round` : ''}.`
                }
                {' '}Enrollment cannot be undone.
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEnrollConfirm(null)} disabled={sideGamesSaving}>Cancel</Button>
              <Button
                variant="contained"
                onClick={() => enrollConfirm && handleEnrollSideGame(enrollConfirm)}
                disabled={sideGamesSaving}
              >
                {sideGamesSaving ? 'Enrolling…' : "Yes, I'm In"}
              </Button>
            </DialogActions>
          </Dialog>
        </>
      )}

      {/* Index Breakdown */}
      {(indexBreakdown || matchPlayCard.length > 0 || tournamentCard.length > 0) && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>Index Breakdown</Typography>
          {indexBreakdown && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 3 }} flexWrap="wrap" useFlexGap>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Match Index
                  {indexBreakdown.is_first_year && (
                    <Chip
                      label="1st year · 3×"
                      size="small"
                      color="info"
                      sx={{ ml: 0.5, height: 16, fontSize: '0.65rem' }}
                    />
                  )}
                </Typography>
                <Typography variant="body2" fontWeight="bold">
                  {indexBreakdown.match_index != null ? indexBreakdown.match_index.toFixed(1) : 'N/A'}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {' × '}{indexBreakdown.tournament_index != null ? `${(indexBreakdown.match_weight * 100).toFixed(0)}%` : '100%'}
                  </Typography>
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Tournament Index
                  {indexBreakdown.tournament_source !== 'none' && (
                    <Chip
                      label={
                        indexBreakdown.tournament_source === 'historical' ? 'Historical' :
                        indexBreakdown.tournament_source === 'mixed' ? 'Mixed' :
                        'Live'
                      }
                      size="small"
                      color={
                        indexBreakdown.tournament_source === 'historical' ? 'warning' :
                        indexBreakdown.tournament_source === 'mixed' ? 'info' :
                        'success'
                      }
                      sx={{ ml: 0.5, height: 16, fontSize: '0.65rem' }}
                    />
                  )}
                </Typography>
                <Typography variant="body2" fontWeight="bold">
                  {indexBreakdown.tournament_index != null ? indexBreakdown.tournament_index.toFixed(1) : 'N/A'}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {indexBreakdown.tournament_index != null
                      ? ` × ${(indexBreakdown.tournament_weight * 100).toFixed(0)}% (${indexBreakdown.tournament_count} rounds)`
                      : ' (no data)'}
                  </Typography>
                </Typography>
              </Box>
              <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
              <Box>
                <Typography variant="caption" color="text.secondary">Combined Index</Typography>
                <Typography variant="body2" fontWeight="bold" color="primary">
                  {indexBreakdown.stored_index != null ? indexBreakdown.stored_index.toFixed(1) : 'N/A'}
                </Typography>
              </Box>
            </Stack>
          )}

          {/* Match Play Rounds (collapsible) */}
          {matchPlayCard.length > 0 && (
            <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
              <Box
                onClick={() => setMatchPlayExpanded(!matchPlayExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: matchPlayExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Match Play Rounds
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {matchPlayExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!matchPlayExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {matchPlayCard.length} round{matchPlayCard.length !== 1 ? 's' : ''} · Click to expand
                </Typography>
              )}

              {matchPlayExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    Best 8 differentials highlighted. Orange border = adjusted score.
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {matchPlayCard.slice(0, 20).concat(Array.from({ length: Math.max(0, 20 - matchPlayCard.length) }, () => ({ match_id: null, differential: null, gross_total: null, adjusted_gross_total: null, tee_name: null, round_date: null, is_historical: null }))).map((row, idx) => {
                      const isEmpty = row.differential == null;
                      const diffs = matchPlayCard
                        .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
                        .sort((a, b) => a.d - b.d)
                        .slice(0, 8)
                        .map((x) => x.i);
                      const isUsed = !isEmpty && diffs.includes(idx);
                      const wasAdjusted = !isEmpty && row.gross_total != null && row.adjusted_gross_total != null && row.gross_total !== row.adjusted_gross_total;

                      return (
                        <Box
                          key={idx}
                          sx={{
                            border: '1px solid',
                            borderColor: wasAdjusted ? 'warning.main' : 'divider',
                            borderRadius: 1,
                            p: 0.75,
                            textAlign: 'center',
                            backgroundColor: isEmpty ? 'grey.100' : isUsed ? 'success.light' : 'background.paper',
                            minHeight: 80,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                          }}
                        >
                          {isEmpty ? (
                            <Typography variant="caption" color="text.disabled">—</Typography>
                          ) : (
                            <>
                              {row.gross_total && !row.is_historical ? (
                                <Typography variant="body2" fontWeight="bold" color={wasAdjusted ? 'warning.main' : 'text.primary'} noWrap component={Link as any} to={`/matchDetails/${row.match_id}/scorecard`} sx={{ textDecoration: 'underline', cursor: 'pointer' }}>
                                  {wasAdjusted ? `${row.gross_total}/A${row.adjusted_gross_total}` : `${row.gross_total}`}
                                </Typography>
                              ) : (
                                <Typography variant="body2" fontWeight="bold" color={wasAdjusted ? 'warning.main' : 'text.primary'} noWrap>
                                  {row.gross_total ? (wasAdjusted ? `${row.gross_total}/A${row.adjusted_gross_total}` : `${row.gross_total}`) : ''}
                                </Typography>
                              )}
                              <Typography variant="caption" color={isUsed ? 'success.dark' : 'text.secondary'} noWrap>
                                Diff: {row.differential?.toFixed(1)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                                {row.round_date ? format(parseDateLocal(row.round_date)!, 'M/d/yy') : ''}
                              </Typography>
                            </>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
            </Box>
          )}

          {/* Tournament Rounds Table (collapsible) */}
          <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
            {tournamentCard.length === 0 ? (
              <Typography variant="caption" color="text.secondary">No tournament rounds recorded</Typography>
            ) : (
            <Box>
              <Box
                onClick={() => setTournamentExpanded(!tournamentExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: tournamentExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Tournament Rounds
                  {indexBreakdown?.tournament_source === 'historical' && (
                    <Chip label="Historical" size="small" color="warning" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                  )}
                  {indexBreakdown?.tournament_source === 'mixed' && (
                    <Chip label="Historical + Live" size="small" color="info" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                  )}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {tournamentExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!tournamentExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {tournamentUsedWeightedCount} of {tournamentCardExpanded.length} score{tournamentCardExpanded.length !== 1 ? 's' : ''} used in index · Click to expand
                </Typography>
              )}

              {tournamentExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    {tournamentUsedWeightedCount} of {tournamentCardExpanded.length} scores used in index (best highlighted). A 2x/3x weighted round appears as multiple cards.{' '}
                    {indexBreakdown?.tournament_source === 'historical' ? 'Historical rounds shown in chronological order.' :
                     indexBreakdown?.tournament_source === 'mixed' ? 'Historical and live rounds combined. Best highlighted rounds count toward index.' : ''}
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {tournamentCardExpanded.map(({ row, key, copyNum, totalCopies, isUsed }) => (
                      <Box
                        key={key}
                        sx={{
                          position: 'relative',
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          p: 0.75,
                          textAlign: 'center',
                          backgroundColor: isUsed ? 'success.light' : 'background.paper',
                          minHeight: 80,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        {totalCopies > 1 && (
                          <Chip
                            label={`${totalCopies}x ${copyNum}/${totalCopies}`}
                            size="small"
                            color="success"
                            sx={{ position: 'absolute', top: -8, right: -4, height: 16, fontSize: '0.55rem', '& .MuiChip-label': { px: 0.5 } }}
                          />
                        )}
                        <Typography variant="body2" fontWeight="bold" color={isUsed ? 'success.dark' : 'text.primary'}>
                          {row.differential_9h?.toFixed(1)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          G{row.gross_score}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {row.rating}/{row.slope}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                          {row.source === 'historical'
                            ? row.course_nickname
                            : row.tournament_name?.endsWith(' (Front 9)')
                              ? row.tournament_name.slice(0, -10).substring(0, 7) + ' F9'
                              : row.tournament_name?.endsWith(' (Back 9)')
                                ? row.tournament_name.slice(0, -9).substring(0, 8) + ' B9'
                                : row.tournament_name?.substring(0, 10)
                          }
                        </Typography>
                        {row.round_date && row.source !== 'historical' && (
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                            {format(parseDateLocal(row.round_date)!, 'M/d/yy')}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          )}
          </Box>
        </Paper>
      )}

      {/* Password Change — own profile only */}
      {isOwnProfile && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom>Change Password</Typography>
          <Box component="form" onSubmit={handlePasswordUpdate}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="New Password"
                  name="newPassword"
                  type={showNewPassword ? 'text' : 'password'}
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                  required
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton onClick={() => setShowNewPassword(!showNewPassword)} edge="end">
                          {showNewPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Confirm New Password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                  required
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton onClick={() => setShowConfirmPassword(!showConfirmPassword)} edge="end">
                          {showConfirmPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
            </Grid>
            <Box sx={{ mt: 2 }}>
              <Button type="submit" variant="contained" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </Box>
          </Box>
        </Paper>
      )}

      {/* Delete Account — own profile only */}
      {isOwnProfile && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom color="error">Danger Zone</Typography>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Deleting your account will remove your authentication but preserve your player data.
          </Typography>
          <Button variant="outlined" color="error" onClick={() => setDeleteAccountDialog(true)}>
            Delete Account
          </Button>
        </Paper>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteAccountDialog} onClose={() => setDeleteAccountDialog(false)}>
        <DialogTitle>Delete Account</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This action cannot be undone. Your authentication will be removed but your player data will be preserved.
            Type "DELETE" to confirm.
          </DialogContentText>
          <TextField
            autoFocus
            margin="dense"
            fullWidth
            variant="outlined"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteAccountDialog(false)}>Cancel</Button>
          <Button onClick={handleDeleteAccount} color="error" disabled={deletingAccount}>
            {deletingAccount ? 'Deleting...' : 'Delete Account'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={() => setNotification({ ...notification, open: false })}
      >
        <Alert onClose={() => setNotification({ ...notification, open: false })} severity={notification.severity} sx={{ width: '100%' }}>
          {notification.message}
        </Alert>
      </Snackbar>

      <PhotoCropDialog
        open={!!cropFile}
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onCropped={uploadPhotoBlob}
      />
    </Box>
  );
};

export default PlayerDetails;
