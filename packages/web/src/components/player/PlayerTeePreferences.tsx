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
import { PlayerTeePreferenceService, PlayerTeeEligibilityInfo } from '@saps-golf/shared/services/playerTeePreferenceService';
import { useAuth } from '../../contexts/AuthContext';
import { useSupabase } from '../../contexts/SupabaseContext';

interface PlayerTeePreferencesProps {
  playerId?: string; // If not provided, uses current user's player
  seasonId?: string; // If not provided, uses active season
  isAdminView?: boolean; // If true, shows admin controls
  onPreferenceUpdated?: () => void; // Callback when preference is updated
}

export const PlayerTeePreferences: React.FC<PlayerTeePreferencesProps> = ({
  playerId,
  seasonId,
  isAdminView = false,
  onPreferenceUpdated
}) => {
  const { player } = useAuth();
  const supabase = useSupabase();
  const [eligibilityInfo, setEligibilityInfo] = useState<PlayerTeeEligibilityInfo | null>(null);
  const [selectedTee, setSelectedTee] = useState<'Blue' | 'White' | 'Yellow'>('Blue');
  const [useAgeAdjusted, setUseAgeAdjusted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const currentPlayerId = playerId || player?.id;
  const teePreferenceService = new PlayerTeePreferenceService(supabase);

  useEffect(() => {
    if (currentPlayerId) {
      loadEligibilityInfo();
    }
  }, [currentPlayerId, seasonId]);

  const loadEligibilityInfo = async () => {
    if (!currentPlayerId) return;

    setLoading(true);
    setError(null);

    try {
      const info = await teePreferenceService.getPlayerTeeEligibilityInfo(
        currentPlayerId,
        seasonId
      );

      if (info) {
        setEligibilityInfo(info);
        setSelectedTee((info.current_preference as 'Blue' | 'White' | 'Yellow') || 'Blue');
        setUseAgeAdjusted(info.uses_age_adjusted);
      }
    } catch (err) {
      setError('Failed to load tee preference information');
      console.error('Error loading eligibility info:', err);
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
          preferred_tee_name: selectedTee,
          use_age_adjusted_tee: useAgeAdjusted
        },
        isAdminView // Admin override if this is admin view
      );

      if (result.success) {
        setSuccess('Tee preference updated successfully');
        await loadEligibilityInfo(); // Reload to get updated info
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

  const getAvailableTeeOptions = (): Array<{
    value: 'Blue' | 'White' | 'Yellow';
    label: string;
    description: string;
    available: boolean;
  }> => {
    if (!eligibilityInfo) return [];

    const options: Array<{
      value: 'Blue' | 'White' | 'Yellow';
      label: string;
      description: string;
      available: boolean;
    }> = [
      {
        value: 'Blue' as const,
        label: 'Blue Tees',
        description: 'Standard for positions 1-3',
        available: true
      },
      {
        value: 'White' as const,
        label: 'White Tees',
        description: 'Standard for positions 4-6, or age 60+',
        available: true
      }
    ];

    // Add Yellow tees if eligible
    if (eligibilityInfo.eligible_for_yellow) {
      options.push({
        value: 'Yellow' as const,
        label: 'Yellow Tees',
        description: 'Available for age 70+',
        available: true
      });
    }

    return options;
  };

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

  const teeOptions = getAvailableTeeOptions();

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Tee Preferences
        </Typography>

        {/* Age and Eligibility Info */}
        <Box mb={2}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {eligibilityInfo.current_age 
              ? `Current Age: ${eligibilityInfo.current_age}` 
              : 'Age information not available'
            }
          </Typography>
          
          <Box display="flex" gap={1} flexWrap="wrap" mb={1}>
            {eligibilityInfo.eligible_for_white && (
              <Chip 
                label="Eligible for White Tees" 
                color="primary" 
                size="small" 
              />
            )}
            {eligibilityInfo.eligible_for_yellow && (
              <Chip 
                label="Eligible for Yellow Tees" 
                color="secondary" 
                size="small" 
              />
            )}
            {!eligibilityInfo.eligible_for_white && eligibilityInfo.years_until_white_tee && (
              <Chip 
                label={`${eligibilityInfo.years_until_white_tee} years until White tees`} 
                variant="outlined" 
                size="small" 
              />
            )}
            {!eligibilityInfo.eligible_for_yellow && eligibilityInfo.years_until_yellow_tee && (
              <Chip 
                label={`${eligibilityInfo.years_until_yellow_tee} years until Yellow tees`} 
                variant="outlined" 
                size="small" 
              />
            )}
          </Box>
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Preference Locked Warning */}
        {eligibilityInfo.preference_locked && !isAdminView && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Tee preferences are locked for this season. Only an administrator can make changes.
          </Alert>
        )}

        {/* Age-Adjusted Tee Checkbox */}
        {(eligibilityInfo.eligible_for_white || eligibilityInfo.eligible_for_yellow) && (
          <Box mb={2}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={useAgeAdjusted}
                  onChange={(e) => setUseAgeAdjusted(e.target.checked)}
                  disabled={eligibilityInfo.preference_locked && !isAdminView}
                />
              }
              label="Use age-adjusted tee selection"
            />
            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
              Check this box to use tees based on your age eligibility instead of your team position
            </Typography>
          </Box>
        )}

        {/* Tee Selection */}
        {useAgeAdjusted && (
          <FormControl component="fieldset" sx={{ mb: 2 }}>
            <FormLabel component="legend">Select Your Preferred Tee</FormLabel>
            <RadioGroup
              value={selectedTee}
              onChange={(e) => setSelectedTee(e.target.value as 'Blue' | 'White' | 'Yellow')}
            >
              {teeOptions.map((option) => (
                <FormControlLabel
                  key={option.value}
                  value={option.value}
                  control={<Radio />}
                  label={
                    <Box>
                      <Typography variant="body1">{option.label}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {option.description}
                      </Typography>
                    </Box>
                  }
                  disabled={
                    (eligibilityInfo.preference_locked && !isAdminView) ||
                    (option.value === 'Yellow' && !eligibilityInfo.eligible_for_yellow)
                  }
                />
              ))}
            </RadioGroup>
          </FormControl>
        )}

        {/* Current Selection Summary */}
        <Box mb={2}>
          <Typography variant="body2" color="text.secondary">
            <strong>Current Selection:</strong>{' '}
            {useAgeAdjusted 
              ? `${selectedTee} tees (age-adjusted)`
              : 'Position-based tees (Blue for positions 1-3, White for positions 4-6)'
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
