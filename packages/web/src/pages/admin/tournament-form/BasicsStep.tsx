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
} from '@mui/material';
import { SelectChangeEvent } from '@mui/material/Select';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import {
  Tournament,
  ScoringTypeLabels,
  ScoringTypeRequiresTeams,
  TournamentFormatCategory,
  parseDateLocal,
  getScramblePercentages,
} from '@saps-golf/core';
import { FORMAT_SUBTYPE_OPTIONS, IndividualConfigState } from './types';

interface BasicsStepProps {
  tournament: Partial<Tournament>;
  errors: Record<string, string>;
  seasons: { id: string; name: string }[];
  courses: { id: string; name: string }[];
  formatCategory: TournamentFormatCategory;
  isTeamCup: boolean;
  courseSelectValue: string;
  individualConfig: IndividualConfigState;
  setIndividualConfig: React.Dispatch<React.SetStateAction<IndividualConfigState>>;
  onInputChange: (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | SelectChangeEvent<unknown>
  ) => void;
  onDateChange: (name: string, date: Date | null) => void;
  onTeamSizeInput: (value: string) => void;
}

const getError = (errors: Record<string, string>, field: string) => errors[field];

const BasicsStep: React.FC<BasicsStepProps> = ({
  tournament,
  errors,
  seasons,
  courses,
  formatCategory,
  isTeamCup,
  courseSelectValue,
  individualConfig,
  setIndividualConfig,
  onInputChange,
  onDateChange,
  onTeamSizeInput,
}) => {
  // eslint-disable-next-line no-console
  console.log('[BasicsStep] Registration props:', {
    is_registration_open: tournament.is_registration_open,
    registration_deadline: tournament.registration_deadline,
    max_participants: tournament.max_participants,
    entry_fee: tournament.entry_fee,
  });
  const isScrambleType = tournament.scoring_type === 'scramble_2'
    || tournament.scoring_type === 'scramble_4'
    || tournament.scoring_type === 'scramble_6';
  const scrambleTeamSize = tournament.scoring_type === 'scramble_2' ? 2
    : tournament.scoring_type === 'scramble_4' ? 4
    : 6;
  const defaultScramblePercentages = getScramblePercentages(scrambleTeamSize);
  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <TextField
          name="name"
          label="Tournament Name"
          value={tournament.name || ''}
          onChange={onInputChange}
          fullWidth
          required
          error={!!getError(errors, 'name')}
          helperText={getError(errors, 'name')}
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          name="description"
          label="Description"
          value={tournament.description || ''}
          onChange={onInputChange}
          fullWidth
          multiline
          rows={3}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getError(errors, 'season_id')}>
          <InputLabel id="season-label">Season</InputLabel>
          <Select
            labelId="season-label"
            name="season_id"
            value={tournament.season_id || ''}
            onChange={onInputChange}
            label="Season"
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name}
              </MenuItem>
            ))}
          </Select>
          {getError(errors, 'season_id') && <FormHelperText>{getError(errors, 'season_id')}</FormHelperText>}
        </FormControl>
      </Grid>
      {/* Hide tournament-level course for Team Cup - courses are set per day/session */}
      {!isTeamCup && (
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth>
            <InputLabel id="course-label">Course</InputLabel>
            <Select
              labelId="course-label"
              name="course_id"
              value={courseSelectValue}
              onChange={onInputChange}
              label="Course"
            >
              <MenuItem value="">
                <em>None (TBD)</em>
              </MenuItem>
              {courses.map((course) => (
                <MenuItem key={course.id} value={course.id}>
                  {course.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
      )}
      <Grid item xs={12}>
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          Format & Scoring
        </Typography>
      </Grid>
      {/* Hide scoring type for Team Cup - scoring is determined per session match */}
      {!isTeamCup && (
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth required error={!!getError(errors, 'scoring_type')}>
            <InputLabel id="scoring-type-label">Scoring Type</InputLabel>
            <Select
              labelId="scoring-type-label"
              name="scoring_type"
              value={tournament.scoring_type || 'net'}
              onChange={onInputChange}
              label="Scoring Type"
            >
              {Object.entries(ScoringTypeLabels).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </Select>
            {getError(errors, 'scoring_type') && <FormHelperText>{getError(errors, 'scoring_type')}</FormHelperText>}
          </FormControl>
        </Grid>
      )}
      {/* Hole configuration for scramble tournaments */}
      {isScrambleType && (
        <>
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel id="hole-count-label">Holes</InputLabel>
              <Select
                labelId="hole-count-label"
                value={individualConfig.hole_count || '18'}
                onChange={(e) =>
                  setIndividualConfig((prev) => ({ ...prev, hole_count: e.target.value as '9' | '18' }))
                }
                label="Holes"
              >
                <MenuItem value="9">9 Holes</MenuItem>
                <MenuItem value="18">18 Holes</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {individualConfig.hole_count === '9' && (
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel id="nine-hole-selection-label">9 Hole Selection</InputLabel>
                <Select
                  labelId="nine-hole-selection-label"
                  value={individualConfig.nine_hole_selection || 'front'}
                  onChange={(e) =>
                    setIndividualConfig((prev) => ({
                      ...prev,
                      nine_hole_selection: e.target.value as 'front' | 'back',
                    }))
                  }
                  label="9 Hole Selection"
                >
                  <MenuItem value="front">Front 9 (Holes 1-9)</MenuItem>
                  <MenuItem value="back">Back 9 (Holes 10-18)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
          <Grid item xs={12}>
            <Typography variant="body2" sx={{ mb: 1 }}>
              Scramble Handicap Percentages
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              Percentage of each player&apos;s index applied, ordered from lowest to highest
              handicap on the team. Defaults to USGA percentages for a {scrambleTeamSize}-person
              scramble.
            </Typography>
            <Grid container spacing={1.5}>
              {Array.from({ length: scrambleTeamSize }).map((_, idx) => {
                const defaultPct = Math.round(defaultScramblePercentages[idx] * 100);
                const value = individualConfig.scramble_percentages?.[idx] ?? '';
                return (
                  <Grid item xs={6} sm={3} key={idx}>
                    <TextField
                      label={`Player ${idx + 1} (%)`}
                      type="number"
                      inputProps={{ min: 0, max: 100 }}
                      value={value}
                      placeholder={defaultPct.toString()}
                      onChange={(e) => {
                        const next = [...(individualConfig.scramble_percentages ?? [])];
                        next[idx] = e.target.value;
                        setIndividualConfig((prev) => ({ ...prev, scramble_percentages: next }));
                      }}
                      fullWidth
                      size="small"
                    />
                  </Grid>
                );
              })}
            </Grid>
          </Grid>
        </>
      )}
      {/* Only show tournament-level team_size for non-Team Cup formats (e.g., fourball/foursomes) */}
      {formatCategory !== 'team' && (
        <Grid item xs={12} sm={6}>
          <TextField
            name="team_size"
            label="Team Size (per match)"
            type="number"
            inputProps={{ min: 2, max: 6 }}
            value={tournament.team_size?.toString() ?? ''}
            onChange={(e) => onTeamSizeInput(e.target.value)}
            fullWidth
            required={ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
            disabled={!ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
            error={!!getError(errors, 'team_size')}
            helperText={
              getError(errors, 'team_size') ||
              'Players per side in match (2 for fourball, 4 for foursomes)'
            }
          />
        </Grid>
      )}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getError(errors, 'format_category')}>
          <InputLabel id="format-category-label">Format Category</InputLabel>
          <Select
            labelId="format-category-label"
            name="format_category"
            value={tournament.format_category || 'individual'}
            onChange={onInputChange}
            label="Format Category"
          >
            <MenuItem value="individual">Individual</MenuItem>
            <MenuItem value="team">Team</MenuItem>
          </Select>
          {getError(errors, 'format_category') && (
            <FormHelperText>{getError(errors, 'format_category')}</FormHelperText>
          )}
        </FormControl>
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getError(errors, 'format_subtype')}>
          <InputLabel id="format-subtype-label">Format Subtype</InputLabel>
          <Select
            labelId="format-subtype-label"
            name="format_subtype"
            value={tournament.format_subtype || FORMAT_SUBTYPE_OPTIONS[formatCategory][0].value}
            onChange={onInputChange}
            label="Format Subtype"
          >
            {FORMAT_SUBTYPE_OPTIONS[formatCategory].map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
          {getError(errors, 'format_subtype') && (
            <FormHelperText>{getError(errors, 'format_subtype')}</FormHelperText>
          )}
        </FormControl>
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          Tournament Dates & Status
        </Typography>
      </Grid>
      <Grid item xs={12} sm={4}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <DatePicker
            label="Start Date"
            value={parseDateLocal(tournament.start_date)}
            onChange={(date) => onDateChange('start_date', date)}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                error: !!getError(errors, 'start_date'),
                helperText: getError(errors, 'start_date'),
              },
            }}
          />
        </LocalizationProvider>
      </Grid>
      <Grid item xs={12} sm={4}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <DatePicker
            label="End Date"
            value={parseDateLocal(tournament.end_date)}
            onChange={(date) => onDateChange('end_date', date)}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                error: !!getError(errors, 'end_date'),
                helperText: getError(errors, 'end_date'),
              },
            }}
          />
        </LocalizationProvider>
      </Grid>
      <Grid item xs={12} sm={4}>
        <FormControl fullWidth required>
          <InputLabel id="status-label">Status</InputLabel>
          <Select
            labelId="status-label"
            name="status"
            value={tournament.status || 'scheduled'}
            onChange={onInputChange}
            label="Status"
          >
            <MenuItem value="scheduled">Scheduled</MenuItem>
            <MenuItem value="in_progress">In Progress</MenuItem>
            <MenuItem value="completed">Completed</MenuItem>
          </Select>
        </FormControl>
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          Registration Settings
        </Typography>
      </Grid>
      <Grid item xs={12} sm={3}>
        <FormControlLabel
          control={
            <Switch
              name="is_registration_open"
              checked={tournament.is_registration_open || false}
              onChange={(e) => {
                console.log('[BasicsStep] Switch onChange:', e.target.name, e.target.checked, e.target.type);
                onInputChange(e);
              }}
            />
          }
          label="Open for Registration"
        />
      </Grid>
      <Grid item xs={12} sm={3}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <DatePicker
            label="Registration Deadline"
            value={parseDateLocal(tournament.registration_deadline)}
            onChange={(date) => onDateChange('registration_deadline', date)}
            slotProps={{
              textField: {
                fullWidth: true,
                helperText: 'Optional - closes signup after this date',
              },
            }}
          />
        </LocalizationProvider>
      </Grid>
      <Grid item xs={12} sm={3}>
        <TextField
          name="max_participants"
          label="Max Participants"
          type="number"
          inputProps={{ min: 1 }}
          value={tournament.max_participants?.toString() ?? ''}
          onChange={onInputChange}
          fullWidth
          helperText="Optional - capacity limit"
        />
      </Grid>
      <Grid item xs={12} sm={3}>
        <TextField
          name="entry_fee"
          label="Entry Fee ($)"
          type="number"
          inputProps={{ min: 0, step: 0.01 }}
          value={tournament.entry_fee?.toString() ?? ''}
          onChange={onInputChange}
          fullWidth
          helperText="Optional - payment tracking"
        />
      </Grid>
    </Grid>
  );
};

export default BasicsStep;
