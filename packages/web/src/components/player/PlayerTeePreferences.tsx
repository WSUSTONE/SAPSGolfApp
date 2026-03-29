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
  const yearsUntil60 = currentAge == null ? null : Math.max(0, 60 - currentAge);
  const yearsUntil70 = currentAge == null ? null : Math.max(0, 70 - currentAge);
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
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
            Age-adjusted rules: 60+ can use forward (positions 4-6) mapping; 70+ can also use senior tees when configured.
          </Typography>
          
          <Box display="flex" gap={1} flexWrap="wrap" mb={1}>
            <Chip
              label={
                yearsUntil60 == null
                  ? '60+ forward tee mapping eligibility unavailable'
                  : yearsUntil60 === 0
                    ? 'Eligible now for 60+ forward tee mapping'
                    : `${yearsUntil60} years until 60+ forward tee mapping`
              }
              color={yearsUntil60 === 0 ? 'primary' : 'default'}
              variant={yearsUntil60 === 0 ? 'filled' : 'outlined'}
              size="small"
            />
            <Chip
              label={
                yearsUntil70 == null
                  ? '70+ senior tee mapping eligibility unavailable'
                  : yearsUntil70 === 0
                    ? 'Eligible now for 70+ senior tee mapping'
                    : `${yearsUntil70} years until 70+ senior tee mapping`
              }
              color={yearsUntil70 === 0 ? 'primary' : 'default'}
              variant={yearsUntil70 === 0 ? 'filled' : 'outlined'}
              size="small"
            />
          </Box>
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Preference Locked Warning */}
        {eligibilityInfo.preference_locked && !isAdminView && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Tee preferences are locked for this season. Only an administrator can make changes.
          </Alert>
        )}

        {useAgeAdjusted && ageAdjustedTees.length === 0 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            No senior/forward tee choices are configured for this season. Uncheck age-adjusted to use normal position-based tees.
          </Alert>
        )}

        {/* Age-Adjusted Tee Checkbox */}
        {showAgeAdjustedToggle && (
          <Box mb={2}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={useAgeAdjusted}
                  onChange={(e) => setUseAgeAdjusted(e.target.checked)}
                  disabled={disableAgeAdjustedToggle}
                />
              }
              label="Use age-adjusted tee selection"
            />
            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
              Check this box to use age-adjusted mapping (60+: forward tees, 70+: senior tees if configured)
            </Typography>
          </Box>
        )}

        {/* Tee Selection */}
        {useAgeAdjusted && ageAdjustedTees.length > 0 && (
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Select Your Preferred Tee</FormLabel>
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
                      <Typography variant="body2" color="text.secondary">
                        Slope: {option.slope} | Rating: {option.rating}
                      </Typography>
                    </Box>
                  }
                  disabled={eligibilityInfo.preference_locked && !isAdminView}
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
              ? `${availableTees.find(t => t.tee_id === selectedTeeId)?.tee_name || 'Selected'} tees (age-adjusted)`
              : useAgeAdjusted
                ? 'Senior/forward tee mapping (age-adjusted)'
              : defaultTee
                ? `${defaultTee.tee_name} tees (position-based default)`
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
