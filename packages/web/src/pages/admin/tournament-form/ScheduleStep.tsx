import React from 'react';
import {
  Box,
  Typography,
  Button,
  Alert,
  Paper,
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  Tooltip,
  FormHelperText,
  FormControlLabel,
  Switch,
  Divider,
} from '@mui/material';
import { AddCircleOutline, Delete as DeleteIcon } from '@mui/icons-material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import { parseDateLocal } from '@saps-golf/core';
import { ScheduleDayState, ScheduleSessionState, MATCH_FORMAT_OPTIONS } from './types';

interface ScheduleStepProps {
  schedule: ScheduleDayState[];
  courses: { id: string; name: string }[];
  errors: Record<string, string>;
  onAddDay: () => void;
  onRemoveDay: (index: number) => void;
  onUpdateDayField: (
    index: number,
    field: keyof ScheduleDayState,
    value: string | number | Date | null
  ) => void;
  onAddSession: (dayIndex: number) => void;
  onRemoveSession: (dayIndex: number, sessionIndex: number) => void;
  onUpdateSessionField: (
    dayIndex: number,
    sessionIndex: number,
    field: keyof ScheduleSessionState,
    value: string | number | boolean
  ) => void;
}

const getError = (errors: Record<string, string>, field: string) => errors[field];

const ScheduleStep: React.FC<ScheduleStepProps> = ({
  schedule,
  courses,
  errors,
  onAddDay,
  onRemoveDay,
  onUpdateDayField,
  onAddSession,
  onRemoveSession,
  onUpdateSessionField,
}) => {
  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle1">Tournament Days & Sessions</Typography>
        <Button startIcon={<AddCircleOutline />} variant="outlined" onClick={onAddDay}>
          Add Day
        </Button>
      </Box>
      {getError(errors, 'schedule') && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {getError(errors, 'schedule')}
        </Alert>
      )}
      {schedule.length === 0 ? (
        <Typography color="text.secondary">No days added yet.</Typography>
      ) : (
        schedule.map((day, dayIndex) => (
          <Paper key={dayIndex} variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="subtitle2">Day {day.day_number}</Typography>
              <Tooltip title="Remove day">
                <span>
                  <IconButton color="error" onClick={() => onRemoveDay(dayIndex)}>
                    <DeleteIcon />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Day Number"
                  type="number"
                  value={day.day_number}
                  onChange={(e) => onUpdateDayField(dayIndex, 'day_number', Number(e.target.value))}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  <DatePicker
                    label="Date"
                    value={parseDateLocal(day.date)}
                    onChange={(date) => onUpdateDayField(dayIndex, 'date', date)}
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        error: !!getError(errors, `schedule.day_${dayIndex}.date`),
                        helperText: getError(errors, `schedule.day_${dayIndex}.date`),
                      },
                    }}
                  />
                </LocalizationProvider>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Sessions"
                  value={day.sessions.length}
                  InputProps={{ readOnly: true }}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id={`course-select-${dayIndex}`}>Course</InputLabel>
                  <Select
                    labelId={`course-select-${dayIndex}`}
                    value={day.course_id || ''}
                    label="Course"
                    onChange={(e) =>
                      onUpdateDayField(dayIndex, 'course_id', e.target.value as string)
                    }
                  >
                    <MenuItem value="">
                      <em>Use tournament course</em>
                    </MenuItem>
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="subtitle2">Sessions</Typography>
                  <Button
                    size="small"
                    startIcon={<AddCircleOutline />}
                    onClick={() => onAddSession(dayIndex)}
                  >
                    Add Session
                  </Button>
                </Box>
                {getError(errors, `schedule.day_${dayIndex}.sessions`) && (
                  <FormHelperText error>
                    {getError(errors, `schedule.day_${dayIndex}.sessions`)}
                  </FormHelperText>
                )}
                {day.sessions.length === 0 ? (
                  <Typography color="text.secondary">No sessions yet.</Typography>
                ) : (
                  day.sessions.map((session, sessionIndex) => (
                    <Paper key={sessionIndex} variant="outlined" sx={{ p: 2, mt: 2 }}>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={3}>
                          <TextField
                            label="Session Name"
                            value={session.name}
                            onChange={(e) =>
                              onUpdateSessionField(dayIndex, sessionIndex, 'name', e.target.value)
                            }
                            fullWidth
                            error={
                              !!getError(errors, `schedule.day_${dayIndex}.session_${sessionIndex}.name`)
                            }
                            helperText={getError(
                              errors,
                              `schedule.day_${dayIndex}.session_${sessionIndex}.name`
                            )}
                          />
                        </Grid>
                        <Grid item xs={12} sm={3}>
                          <FormControl
                            fullWidth
                            error={
                              !!getError(
                                errors,
                                `schedule.day_${dayIndex}.session_${sessionIndex}.match_format`
                              )
                            }
                          >
                            <InputLabel id={`match-format-${dayIndex}-${sessionIndex}`}>
                              Match Format
                            </InputLabel>
                            <Select
                              labelId={`match-format-${dayIndex}-${sessionIndex}`}
                              value={session.match_format}
                              label="Match Format"
                              onChange={(e) =>
                                onUpdateSessionField(
                                  dayIndex,
                                  sessionIndex,
                                  'match_format',
                                  e.target.value as string
                                )
                              }
                            >
                              {MATCH_FORMAT_OPTIONS.map((option) => (
                                <MenuItem key={option.value} value={option.value}>
                                  {option.label}
                                </MenuItem>
                              ))}
                            </Select>
                            {getError(
                              errors,
                              `schedule.day_${dayIndex}.session_${sessionIndex}.match_format`
                            ) && (
                              <FormHelperText>
                                {getError(
                                  errors,
                                  `schedule.day_${dayIndex}.session_${sessionIndex}.match_format`
                                )}
                              </FormHelperText>
                            )}
                          </FormControl>
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <TextField
                            label="Max Matches"
                            type="number"
                            value={session.max_matches || ''}
                            onChange={(e) =>
                              onUpdateSessionField(
                                dayIndex,
                                sessionIndex,
                                'max_matches',
                                e.target.value
                              )
                            }
                            fullWidth
                          />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <TextField
                            label="Points / Match"
                            type="number"
                            value={session.points_per_match || '1'}
                            onChange={(e) =>
                              onUpdateSessionField(
                                dayIndex,
                                sessionIndex,
                                'points_per_match',
                                e.target.value
                              )
                            }
                            fullWidth
                          />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <FormControlLabel
                            control={(
                              <Switch
                                checked={session.is_team_format ?? true}
                                onChange={(e) =>
                                  onUpdateSessionField(
                                    dayIndex,
                                    sessionIndex,
                                    'is_team_format',
                                    e.target.checked
                                  )
                                }
                              />
                            )}
                            label="Team Format"
                          />
                          <Tooltip title="Remove session">
                            <span>
                              <IconButton
                                color="error"
                                onClick={() => onRemoveSession(dayIndex, sessionIndex)}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Grid>
                      </Grid>
                    </Paper>
                  ))
                )}
              </Grid>
            </Grid>
          </Paper>
        ))
      )}
    </Box>
  );
};

export default ScheduleStep;
