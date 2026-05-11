import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  Typography,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Checkbox,
  Button,
  Alert,
  Box,
  Chip,
  Divider
} from '@mui/material';
import {
  PlayerTeePreferenceService,
  PlayerTeeEligibilityInfo,
  AvailableTeeOption
} from '@saps-golf/core/services/playerTeePreferenceService';
import { useAuth } from '../../contexts/AuthContext';
import { useSupabase } from '../../contexts/SupabaseContext';

interface PlayerTeePreferencesProps {
  playerId?: string;
  seasonId?: string;
  position?: number;
  isAdminView?: boolean;
  onPreferenceUpdated?: () => void;
}

export const PlayerTeePreferences: React.FC<PlayerTeePreferencesProps> = ({
  playerId,
  seasonId,
  position = 1,
  isAdminView = false,
  onPreferenceUpdated
}) => {
  const { player } = useAuth();
  const supabase = useSupabase();
  const [eligibilityInfo, setEligibilityInfo] = useState<PlayerTeeEligibilityInfo | null>(null);
  const [availableTees, setAvailableTees] = useState<AvailableTeeOption[]>([]);
  const [selectedTeeId, setSelectedTeeId] = useState<string | null>(null);
  const [useAgeAdjusted, setUseAgeAdjusted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const currentPlayerId = playerId || player?.id;
  const teePreferenceService = new PlayerTeePreferenceService(supabase);
  const eligibilityOverrides = (((eligibilityInfo as any)?.eligible_age_overrides) || []) as Array<{
    tee_name: string;
    min_age: number;
    eligible: boolean;
    years_until: number | null;
  }>;

  useEffect(() => {
    if (currentPlayerId) {
      loadData();
    }
  }, [currentPlayerId, seasonId, position]);

  const loadData = async () => {
    if (!currentPlayerId || !seasonId) return;

    setLoading(true);
    setError(null);

    try {
      const [info, teeOptions] = await Promise.all([
        teePreferenceService.getPlayerTeeEligibilityInfo(currentPlayerId, seasonId),
        teePreferenceService.getAvailableTeeOptions(currentPlayerId, seasonId, position, isAdminView)
      ]);

      if (info) {
        setEligibilityInfo(info);
        setSelectedTeeId(info.current_preference_tee_id || null);
        setUseAgeAdjusted(info.uses_age_adjusted);
      }
      setAvailableTees(teeOptions);
    } catch (err) {
      setError('Failed to load tee preference information');
      console.error('Error loading tee data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePreference = async () => {
    if (!currentPlayerId || !seasonId) {
      setError('Missing player ID or season ID');
      return;
    }

    if (useAgeAdjusted && currentAge == null) {
      setError('This player has no date of birth on file. Please set their date of birth before enabling age-adjusted tee selection.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await teePreferenceService.updatePlayerTeePreference(
        currentPlayerId,
        seasonId,
        {
          preferred_tee_id: useAgeAdjusted ? selectedTeeId : null,
          use_age_adjusted_tee: useAgeAdjusted
        },
        isAdminView
      );

      if (result.success) {
        setSuccess('Tee preference updated successfully');
        await loadData();
        onPreferenceUpdated?.();
      } else {
        setError(result.error || 'Failed to update tee preference');
      }
    } catch (err) {
      setError('Failed to save tee preference');
      console.error('Error saving preference:', err);
    } finally {
      setSaving(false);
    }
  };

  // Determine if player can use age-adjusted options
  const hasAgeEligibleOverrideTees = eligibilityOverrides.some(o => o.eligible);
  const hasMappedForwardTees = availableTees.some(t => !t.is_default_for_position);
  const isAgeEligibleByThreshold = (eligibilityInfo?.current_age ?? 0) >= 60;
  const canUseAgeAdjustedTees = isAdminView || isAgeEligibleByThreshold || hasAgeEligibleOverrideTees;
  const hasAgeAdjustedChoices = hasMappedForwardTees || hasAgeEligibleOverrideTees;
  const showAgeAdjustedToggle = useAgeAdjusted || isAdminView || (canUseAgeAdjustedTees && hasAgeAdjustedChoices);
  const currentAge = eligibilityInfo?.current_age ?? null;
  const disableAgeAdjustedToggle = (currentAge != null && currentAge < 60) || (eligibilityInfo?.preference_locked && !isAdminView);

  // Tees available when age-adjusted is selected (age overrides only)
  const ageAdjustedTees = availableTees.filter(t => !t.is_default_for_position);
  // Default position tee for display
  const defaultTee = availableTees.find(t => t.is_default_for_position);

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Typography>Loading tee preferences...</Typography>
        </CardContent>
      </Card>
    );
  }

  if (!eligibilityInfo) {
    return (
      <Card>
        <CardContent>
          <Alert severity="error">
            Unable to load tee preference information. Please try again later.
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Tee Preferences
        </Typography>

        {/* Age and Eligibility Info */}
        <Box mb={2}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {teePreferenceService.getTeeEligibilityDisplayText(eligibilityInfo)}
          </Typography>

          {defaultTee && (
            <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
              <Chip
                label={`Position default: ${defaultTee.tee_name}`}
                size="small"
                variant="outlined"
              />
              {currentAge != null && currentAge >= 60 && currentAge < 70 && (
                <Chip label="Eligible: Light Blue (60+ - Selectable)" color="primary" size="small" />
              )}
              {currentAge != null && currentAge >= 70 && (
                <>
                  <Chip label="Eligible: Light Blue (60+)" color="primary" size="small" />
                  <Chip label="Eligible: Grey (70+)" color="secondary" size="small" />
                </>
              )}
            </Box>
          )}
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Preference Locked Warning */}
        {eligibilityInfo.preference_locked && !isAdminView && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Tee preferences are locked for this season. Only an administrator can make changes.
          </Alert>
        )}

        {useAgeAdjusted && ageAdjustedTees.length === 0 && (currentAge == null || currentAge < 60) && (
          <Alert severity="info" sx={{ mb: 2 }}>
            No forward tee choices are configured for this season. Uncheck to use your normal position tee.
          </Alert>
        )}

        {useAgeAdjusted && currentAge == null && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            This player has no date of birth on file. Age-adjusted tee selection cannot be saved until a date of birth is set on their profile.
          </Alert>
        )}

        {/* Use Forward Tees Checkbox */}
        {showAgeAdjustedToggle && (
          <Box mb={2}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={useAgeAdjusted}
                  onChange={(e) => {
                    setUseAgeAdjusted(e.target.checked);
                    if (!e.target.checked) setSelectedTeeId(null);
                  }}
                  disabled={disableAgeAdjustedToggle}
                />
              }
              label="Use age-adjusted tees"
            />
            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
              {currentAge != null && currentAge >= 70
                ? 'Choose to play from Light Blue (forward) or Grey (most forward) tees.'
                : currentAge != null && currentAge >= 60
                  ? 'Choose to play from Light Blue tees (one step forward from your position).'
                  : 'Enable age-adjusted tee selection when you turn 60.'}
            </Typography>
          </Box>
        )}

        {/* 60-69: explicit tee selection (Light Blue only) */}
        {useAgeAdjusted && currentAge != null && currentAge >= 60 && currentAge < 70 && ageAdjustedTees.length > 0 && (
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Select your tee</FormLabel>
            <RadioGroup
              value={selectedTeeId || ''}
              onChange={(e) => setSelectedTeeId(e.target.value)}
            >
              {ageAdjustedTees
                .filter(option => option.label.toLowerCase().includes('light blue'))
                .map((option) => (
                  <FormControlLabel
                    key={option.tee_id}
                    value={option.tee_id}
                    control={<Radio />}
                    label={
                      <Box>
                        <Typography variant="body1">{option.label}</Typography>
                        {(option.slope || option.rating) ? (
                          <Typography variant="body2" color="text.secondary">
                            Slope: {option.slope} | Rating: {option.rating}
                          </Typography>
                        ) : null}
                      </Box>
                    }
                    disabled={eligibilityInfo.preference_locked && !isAdminView}
                  />
                ))}
            </RadioGroup>
            {!selectedTeeId && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                Please select a tee to complete your preference.
              </Alert>
            )}
          </FormControl>
        )}

        {/* 70+: explicit tee selection (Light Blue OR Grey) */}
        {useAgeAdjusted && currentAge != null && currentAge >= 70 && ageAdjustedTees.length > 0 && (
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Select your forward tee</FormLabel>
            <RadioGroup
              value={selectedTeeId || ''}
              onChange={(e) => setSelectedTeeId(e.target.value)}
            >
              {ageAdjustedTees.map((option) => (
                <FormControlLabel
                  key={option.tee_id}
                  value={option.tee_id}
                  control={<Radio />}
                  label={
                    <Box>
                      <Typography variant="body1">{option.label}</Typography>
                      {(option.slope || option.rating) ? (
                        <Typography variant="body2" color="text.secondary">
                          Slope: {option.slope} | Rating: {option.rating}
                        </Typography>
                      ) : null}
                    </Box>
                  }
                  disabled={eligibilityInfo.preference_locked && !isAdminView}
                />
              ))}
            </RadioGroup>
            {!selectedTeeId && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                Please select a tee to complete your preference.
              </Alert>
            )}
          </FormControl>
        )}

        {/* Admin: show radio even without a DOB age (manual override) */}
        {useAgeAdjusted && (currentAge == null || currentAge < 60) && isAdminView && ageAdjustedTees.length > 0 && (
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Select forward tee (admin override)</FormLabel>
            <RadioGroup
              value={selectedTeeId || ''}
              onChange={(e) => setSelectedTeeId(e.target.value)}
            >
              {ageAdjustedTees.map((option) => (
                <FormControlLabel
                  key={option.tee_id}
                  value={option.tee_id}
                  control={<Radio />}
                  label={<Typography variant="body1">{option.label}</Typography>}
                />
              ))}
            </RadioGroup>
          </FormControl>
        )}

        {/* Current Selection Summary */}
        <Box mb={2}>
          <Typography variant="body2" color="text.secondary">
            <strong>Current Selection:</strong>{' '}
            {useAgeAdjusted && selectedTeeId
              ? `${availableTees.find(t => t.tee_id === selectedTeeId)?.tee_name || 'Selected'} tees (forward — age-adjusted)`
              : useAgeAdjusted && currentAge != null && currentAge >= 60 && currentAge < 70
                ? 'Light Blue tees (forward — age-adjusted)'
              : useAgeAdjusted
                ? 'Forward tees (age-adjusted)'
              : defaultTee
                ? `${defaultTee.tee_name} tees (position default)`
                : 'Position-based tees'
            }
          </Typography>
        </Box>

        {/* Error/Success Messages */}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        {/* Save Button */}
        {(!eligibilityInfo.preference_locked || isAdminView) && (
          <Button
            variant="contained"
            onClick={handleSavePreference}
            disabled={saving}
            fullWidth
          >
            {saving ? 'Saving...' : 'Save Tee Preference'}
          </Button>
        )}

        {/* Admin Override Notice */}
        {isAdminView && (
          <Alert severity="info" sx={{ mt: 2 }}>
            You are viewing this as an administrator. You can override locked preferences.
          </Alert>
        )}
      </CardContent>
    </Card>
  );
};
