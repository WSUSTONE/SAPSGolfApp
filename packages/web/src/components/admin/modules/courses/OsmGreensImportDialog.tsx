import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { buildCourseMapping, CourseMapping } from '@saps-golf/core';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import GreenMapPreview from './GreenMapPreview';

interface GreenCourse {
  id: string;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface OsmGreensImportDialogProps {
  open: boolean;
  course: GreenCourse | null;
  onClose: () => void;
  onDone: (message: string) => void;
}

const OsmGreensImportDialog: React.FC<OsmGreensImportDialogProps> = ({ open, course, onClose, onDone }) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mappings, setMappings] = useState<CourseMapping[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [savedStatus, setSavedStatus] = useState<{ count: number; status: string } | null>(null);
  const [coords, setCoords] = useState<{ latitude: number | null; longitude: number | null } | null>(null);

  useEffect(() => {
    if (!open || !course) return;
    setMappings([]);
    setSelectedCourse('');
    setError(null);
    supabase
      .from('courses')
      .select('latitude, longitude')
      .eq('id', course.id)
      .maybeSingle()
      .then(({ data }) => setCoords(data ?? null));
    supabase
      .from('course_greens')
      .select('status')
      .eq('course_id', course.id)
      .then(({ data }) => {
        if (!data || data.length === 0) {
          setSavedStatus(null);
          return;
        }
        const allApproved = data.every((r) => r.status === 'approved');
        setSavedStatus({ count: data.length, status: allApproved ? 'approved' : 'pending' });
      });
  }, [open, course, supabase]);

  const selected = mappings.find((m) => m.course === selectedCourse) ?? null;

  const handleFetch = async () => {
    if (!course || coords?.latitude == null || coords?.longitude == null) {
      setError('This course needs coordinates first. Use the OpenGolf link step to set them.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await buildCourseMapping(coords.latitude, coords.longitude);
      setMappings(result);
      const simplify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const best =
        result.find((m) => {
          const ours = simplify(course.name);
          const theirs = simplify(m.course);
          return ours.includes(theirs) || theirs.includes(ours);
        }) ?? result[0];
      setSelectedCourse(best?.course ?? '');
      if (result.length === 0) setError('No golf holes found near this course in OpenStreetMap.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OpenStreetMap request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePending = async () => {
    if (!course || !selected) return;
    setSaving(true);
    setError(null);
    const { error: deleteError } = await supabase.from('course_greens').delete().eq('course_id', course.id);
    if (deleteError) {
      setSaving(false);
      setError(`Could not replace existing greens: ${deleteError.message}`);
      return;
    }
    const rows = selected.holes.map((h) => ({
      course_id: course.id,
      hole_number: h.holeNumber,
      par: h.par,
      green_lat: h.greenLat,
      green_lng: h.greenLng,
      green_outline: h.outline ? h.outline.map((p) => ({ lat: p.lat, lng: p.lng })) : null,
      tee_lat: h.teeLat,
      tee_lng: h.teeLng,
      gap_meters: h.gapMeters,
      source_green_id: h.greenId,
      source: 'openstreetmap',
      status: 'pending',
    }));
    const { error: insertError } = await supabase.from('course_greens').insert(rows);
    setSaving(false);
    if (insertError) {
      setError(`Could not save greens: ${insertError.message}`);
      return;
    }
    setSavedStatus({ count: rows.length, status: 'pending' });
    onDone(`Saved ${rows.length} greens for "${course.name}" as pending`);
  };

  const handleApprove = async () => {
    if (!course) return;
    setSaving(true);
    const { data: approved, error: approveError } = await supabase
      .from('course_greens')
      .update({ status: 'approved' })
      .eq('course_id', course.id)
      .select('hole_number');
    setSaving(false);
    if (approveError) {
      setError(`Could not approve: ${approveError.message}`);
      return;
    }
    if (!approved || approved.length === 0) {
      setError('Nothing was approved: no saved greens were found, or the database did not allow the update.');
      return;
    }
    setSavedStatus((prev) => (prev ? { ...prev, status: 'approved' } : prev));
    onDone(`Approved greens for "${course.name}"`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Map greens from OpenStreetMap</DialogTitle>
      <DialogContent dividers>
        {course && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {course.name}
            {savedStatus
              ? ` · ${savedStatus.count} greens saved (${savedStatus.status})`
              : ' · no greens saved yet'}
          </Typography>
        )}

        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
          <Button variant="outlined" onClick={handleFetch} disabled={loading || saving}>
            {mappings.length ? 'Fetch again' : 'Fetch from OpenStreetMap'}
          </Button>
          {loading && <CircularProgress size={24} />}
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {mappings.length > 0 && (
          <>
            <TextField
              select
              fullWidth
              size="small"
              label="Course in OpenStreetMap"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              sx={{ mb: 2 }}
            >
              {mappings.map((m) => (
                <MenuItem key={m.course} value={m.course}>
                  {m.course} · {m.holes.length} holes
                </MenuItem>
              ))}
            </TextField>

            {selected && (
              <>
                {selected.warnings.length > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    {selected.warnings.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </Alert>
                )}
                <GreenMapPreview holes={selected.holes} />
                <Box sx={{ maxHeight: 360, overflow: 'auto' }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>Hole</TableCell>
                        <TableCell>Par</TableCell>
                        <TableCell>Green</TableCell>
                        <TableCell>Gap (m)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selected.holes.map((h) => (
                        <TableRow key={h.holeNumber}>
                          <TableCell>{h.holeNumber}</TableCell>
                          <TableCell>{h.par}</TableCell>
                          <TableCell>
                            {h.greenLat.toFixed(5)}, {h.greenLng.toFixed(5)}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={h.gapMeters}
                              color={h.gapMeters > 25 ? 'warning' : 'default'}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Close
        </Button>
        <Button onClick={handleSavePending} disabled={!selected || saving}>
          Save as pending
        </Button>
        <Button
          variant="contained"
          onClick={handleApprove}
          disabled={saving || !savedStatus || savedStatus.status === 'approved'}
        >
          Approve for scoring
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default OsmGreensImportDialog;
