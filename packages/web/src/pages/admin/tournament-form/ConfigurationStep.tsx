import React from 'react';
import {
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  FormControlLabel,
  Switch,
  Divider,
  Typography,
  Box,
} from '@mui/material';
import { TournamentFormatCategory } from '@saps-golf/core';
import {
  TeamConfigState,
  IndividualConfigState,
  ROSTER_TYPES,
} from './types';

interface ConfigurationStepProps {
  formatCategory: TournamentFormatCategory;
  teamConfig: TeamConfigState;
  individualConfig: IndividualConfigState;
  errors: Record<string, string>;
  isNetScoring: boolean;
  onTeamConfigChange: (field: keyof TeamConfigState, value: string | number | boolean) => void;
  onIndividualConfigChange: (field: keyof IndividualConfigState, value: string) => void;
  usesDraft?: boolean;
  onUsesDraftChange?: (value: boolean) => void;
}

const getError = (errors: Record<string, string>, field: string) => errors[field];

const TeamConfiguration: React.FC<{
  teamConfig: TeamConfigState;
  errors: Record<string, string>;
  onTeamConfigChange: (field: keyof TeamConfigState, value: string | number | boolean) => void;
}> = ({ teamConfig, errors, onTeamConfigChange }) => (
  <Grid container spacing={3}>
    <Grid item xs={12} sm={4}>
      <TextField
        label="Roster Size"
        type="number"
        inputProps={{ min: 2, max: 24 }}
        value={teamConfig.team_size ?? ''}
        onChange={(e) => onTeamConfigChange('team_size', Number(e.target.value))}
        fullWidth
        required
        error={!!getError(errors, 'team_config.team_size')}
        helperText={getError(errors, 'team_config.team_size') || 'Players per team roster (e.g., 12)'}
      />
    </Grid>
    <Grid item xs={12} sm={4}>
      <TextField
        label="Total Teams"
        type="number"
        inputProps={{ min: 2 }}
        value={teamConfig.total_teams ?? 2}
        onChange={(e) => onTeamConfigChange('total_teams', Number(e.target.value))}
        fullWidth
        required
        error={!!getError(errors, 'team_config.total_teams')}
        helperText={getError(errors, 'team_config.total_teams')}
      />
    </Grid>
    <Grid item xs={12} sm={4}>
      <FormControl fullWidth required error={!!getError(errors, 'team_config.roster_type')}>
        <InputLabel id="roster-type-label">Roster Type</InputLabel>
        <Select
          labelId="roster-type-label"
          value={teamConfig.roster_type || 'fixed'}
          label="Roster Type"
          onChange={(e) => onTeamConfigChange('roster_type', e.target.value)}
        >
          {ROSTER_TYPES.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </Select>
        {getError(errors, 'team_config.roster_type') && (
          <FormHelperText>{getError(errors, 'team_config.roster_type')}</FormHelperText>
        )}
      </FormControl>
    </Grid>
    <Grid item xs={12}>
      <Divider sx={{ my: 2 }} />
      <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>
        Points to Win Configuration
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Configure the points needed to win the tournament. For Team Cup events, the defending champion may need fewer points.
      </Typography>
    </Grid>
    <Grid item xs={12} sm={4}>
      <TextField
        label="Total Points Available"
        type="number"
        inputProps={{ min: 1, step: 0.5 }}
        value={teamConfig.total_points_available || ''}
        onChange={(e) => onTeamConfigChange('total_points_available', e.target.value)}
        fullWidth
        helperText="Total points across all matches (e.g., 28)"
      />
    </Grid>
    <Grid item xs={12} sm={4}>
      <TextField
        label="Points to Win (Challenger)"
        type="number"
        inputProps={{ min: 1, step: 0.5 }}
        value={teamConfig.default_points_to_win || ''}
        onChange={(e) => onTeamConfigChange('default_points_to_win', e.target.value)}
        fullWidth
        helperText="Points needed to win (e.g., 15)"
      />
    </Grid>
    <Grid item xs={12} sm={4}>
      <TextField
        label="Defending Champ Advantage"
        type="number"
        inputProps={{ min: 0, max: 2, step: 0.5 }}
        value={teamConfig.defending_champion_advantage || ''}
        onChange={(e) => onTeamConfigChange('defending_champion_advantage', e.target.value)}
        fullWidth
        helperText="Points fewer needed (e.g., 1 = needs 14)"
      />
    </Grid>
    <Grid item xs={12}>
      <TextField
        label="Last Year's Champion"
        value={teamConfig.last_champion || ''}
        onChange={(e) => onTeamConfigChange('last_champion', e.target.value)}
        fullWidth
        helperText="Name of the defending champion team (for reference when setting up teams)"
        placeholder="e.g., Team Alpha"
      />
    </Grid>
    <Grid item xs={12}>
      <Divider sx={{ my: 2 }} />
    </Grid>
    <Grid item xs={12}>
      <TextField
        label="Points Rule (JSON)"
        multiline
        rows={4}
        value={teamConfig.points_rule || ''}
        onChange={(e) => onTeamConfigChange('points_rule', e.target.value)}
        fullWidth
        error={!!getError(errors, 'team_config.points_rule')}
        helperText={
          getError(errors, 'team_config.points_rule') ||
          'Optional: leave blank to use default 1 point per match.'
        }
      />
    </Grid>
    <Grid item xs={12}>
      <FormControlLabel
        control={(
          <Switch
            checked={teamConfig.allow_substitutions ?? false}
            onChange={(e) => onTeamConfigChange('allow_substitutions', e.target.checked)}
          />
        )}
        label="Allow substitutions between sessions"
      />
    </Grid>
    <Grid item xs={12}>
      <TextField
        label="Notes"
        multiline
        rows={3}
        value={teamConfig.notes || ''}
        onChange={(e) => onTeamConfigChange('notes', e.target.value)}
        fullWidth
      />
    </Grid>
  </Grid>
);

const IndividualConfiguration: React.FC<{
  individualConfig: IndividualConfigState;
  errors: Record<string, string>;
  isNetScoring: boolean;
  onIndividualConfigChange: (field: keyof IndividualConfigState, value: string) => void;
}> = ({ individualConfig, errors, isNetScoring, onIndividualConfigChange }) => (
  <Grid container spacing={3}>
    <Grid item xs={12} sm={6}>
      <TextField
        label="Tee Time Interval (minutes)"
        type="number"
        value={individualConfig.tee_time_interval_minutes || ''}
        onChange={(e) => onIndividualConfigChange('tee_time_interval_minutes', e.target.value)}
        fullWidth
        error={!!getError(errors, 'individual_config.tee_time_interval_minutes')}
        helperText={getError(errors, 'individual_config.tee_time_interval_minutes')}
      />
    </Grid>
    <Grid item xs={12} sm={6}>
      <TextField
        label="Cut Line"
        type="number"
        value={individualConfig.cut_line || ''}
        onChange={(e) => onIndividualConfigChange('cut_line', e.target.value)}
        fullWidth
        error={!!getError(errors, 'individual_config.cut_line')}
        helperText={getError(errors, 'individual_config.cut_line')}
      />
    </Grid>
    {isNetScoring && (
      <Grid item xs={12} sm={6}>
        <TextField
          label="Max Handicap Cap"
          type="number"
          inputProps={{ min: 1 }}
          value={individualConfig.max_handicap || ''}
          onChange={(e) => onIndividualConfigChange('max_handicap', e.target.value)}
          fullWidth
          helperText={`Max strokes any player can receive (${individualConfig.hole_count === '9' ? '9-hole' : '18-hole'}). Leave blank for no cap.`}
        />
      </Grid>
    )}
    <Grid item xs={12}>
      <TextField
        label="Handicap Adjustment Rule"
        value={individualConfig.handicap_adjustment_rule || ''}
        onChange={(e) => onIndividualConfigChange('handicap_adjustment_rule', e.target.value)}
        fullWidth
      />
    </Grid>
    <Grid item xs={12}>
      <TextField
        label="Notes"
        multiline
        rows={3}
        value={individualConfig.notes || ''}
        onChange={(e) => onIndividualConfigChange('notes', e.target.value)}
        fullWidth
      />
    </Grid>
  </Grid>
);

const ConfigurationStep: React.FC<ConfigurationStepProps> = ({
  formatCategory,
  teamConfig,
  individualConfig,
  errors,
  isNetScoring,
  onTeamConfigChange,
  onIndividualConfigChange,
  usesDraft,
  onUsesDraftChange,
}) => {
  return (
    <Box>
      {formatCategory === 'team' && onUsesDraftChange && (
        <Box sx={{ mb: 2 }}>
          <FormControlLabel
            control={
              <Switch
                checked={!!usesDraft}
                onChange={(e) => onUsesDraftChange(e.target.checked)}
              />
            }
            label="Draft tournament (captains draft 4-person teams from the signup field)"
          />
        </Box>
      )}
      {formatCategory === 'team' ? (
        <TeamConfiguration
          teamConfig={teamConfig}
          errors={errors}
          onTeamConfigChange={onTeamConfigChange}
        />
      ) : (
        <IndividualConfiguration
          individualConfig={individualConfig}
          errors={errors}
          isNetScoring={isNetScoring}
          onIndividualConfigChange={onIndividualConfigChange}
        />
      )}
    </Box>
  );
};

export default ConfigurationStep;
