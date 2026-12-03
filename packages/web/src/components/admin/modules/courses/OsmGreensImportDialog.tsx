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
import { fetchCourseMappingData, findGreenAt, CourseMapping, MappedHole, OsmGreen } from '@saps-golf/core';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import GreenMapPreview from './GreenMapPreview';

// A hole whose green was assigned by hand: an OpenStreetMap green clicked on the map
// (outline kept), or a point placed where no green is drawn (center only).
type EditableHole = MappedHole & { manual?: boolean };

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
  const [editedHoles, setEditedHoles] = useState<EditableHole[] | null>(null);
  const [placeHole, setPlaceHole] = useState<number | ''>('');
  const [newPar, setNewPar] = useState(4);
  const [osmGreens, setOsmGreens] = useState<OsmGreen[]>([]);
  const [coursePars, setCoursePars] = useState<Record<number, number>>({});
  const [greensOnly, setGreensOnly] = useState(false);

  useEffect(() => {
    if (!open || !course) return;
    setMappings([]);
    setSelectedCourse('');
    setError(null);
    setOsmGreens([]);
    setGreensOnly(false);
    // Pars from the course's tee data, for holes OpenStreetMap doesn't number.
    supabase
      .from('course_data')
      .select('hole_number, par')
      .eq('course_id', course.id)
      .then(({ data }) => {
        const pars: Record<number, number> = {};
        ((data ?? []) as { hole_number: number; par: number | null }[]).forEach((r) => {
          if (r.par != null && pars[r.hole_number] == null) pars[r.hole_number] = r.par;
        });
        setCoursePars(pars);
      });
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

  // Manual edits belong to the course picked in OpenStreetMap; start over when it changes.
  useEffect(() => {
    setEditedHoles(null);
    // A greens-only course starts assigning at hole 1.
    setPlaceHole(greensOnly ? 1 : '');
  }, [selectedCourse, mappings, greensOnly]);

  const holes: EditableHole[] = [...(editedHoles ?? selected?.holes ?? [])].sort((a, b) => a.holeNumber - b.holeNumber);
  const holeCount = Math.max(18, ...holes.map((h) => h.holeNumber));
  const manualHoles = new Set(holes.filter((h) => h.manual).map((h) => h.holeNumber));
  // Warnings about a hole are settled once its green has been placed by hand.
  const warnings = (selected?.warnings ?? []).filter((w) => {
    const n = /^Hole (\d+):/.exec(w);
    return !(n && manualHoles.has(Number(n[1])));
  });
  const placingExisting = placeHole !== '' && holes.some((h) => h.holeNumber === placeHole);
  const usedGreenIds = new Set(holes.filter((h) => h.outline).map((h) => h.greenId));
  const otherGreens = osmGreens.filter((g) => !usedGreenIds.has(g.id));

  // Clicking a drawn green assigns it to the picked hole (outline kept; a green can
  // only belong to one hole). Clicking elsewhere places a center point. Then the
  // picker moves on to the next hole, so a course can be assigned in order.
  const handleMapClick = (lat: number, lng: number) => {
    if (placeHole === '' || !selected) return;
    const green = findGreenAt({ lat, lng }, osmGreens);
    setEditedHoles((prev) => {
      const base: EditableHole[] = prev ?? selected.holes;
      const existing = base.find((h) => h.holeNumber === placeHole);
      const spot = green
        ? { greenId: green.id, greenLat: green.lat, greenLng: green.lng, outline: green.outline }
        : { greenId: 0, greenLat: lat, greenLng: lng, outline: null };
      const placed: EditableHole = existing
        ? { ...existing, ...spot, gapMeters: 0, manual: true }
        : {
            holeNumber: placeHole,
            par: coursePars[placeHole] ?? newPar,
            ...spot,
            gapMeters: 0,
            teeLat: null as unknown as number,
            teeLng: null as unknown as number,
            manual: true,
          };
      return [
        ...base.filter((h) => h.holeNumber !== placeHole && !(green && h.outline && h.greenId === green.id)),
        placed,
      ];
    });
    setPlaceHole((n) => (n !== '' && n < holeCount ? n + 1 : ''));
  };

  const handleFetch = async () => {
    if (!course || coords?.latitude == null || coords?.longitude == null) {
      setError('This course needs coordinates first. Use the OpenGolf link step to set them.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCourseMappingData(coords.latitude, coords.longitude);
      setOsmGreens(data.greens);
      // Greens drawn but no numbered holes: start an empty card to assign greens to.
      const noHoles = data.mappings.length === 0 && data.greens.length > 0;
      setGreensOnly(noHoles);
      const result = noHoles ? [{ course: course.name, holes: [], warnings: [] }] : data.mappings;
      setMappings(result);
      const simplify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const best =
        result.find((m) => {
          const ours = simplify(course.name);
          const theirs = simplify(m.course);
          return ours.includes(theirs) || theirs.includes(ours);
        }) ?? result[0];
      setSelectedCourse(best?.course ?? '');
      if (result.length === 0) setError('No golf holes or greens found near this course in OpenStreetMap.');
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
    const rows = holes.map((h) => ({
      course_id: course.id,
      hole_number: h.holeNumber,
      par: h.par,
      green_lat: h.greenLat,
      green_lng: h.greenLng,
      green_outline: h.outline ? h.outline.map((p) => ({ lat: p.lat, lng: p.lng })) : null,
      tee_lat: h.teeLat ?? null,
      tee_lng: h.teeLng ?? null,
      gap_meters: h.gapMeters,
      source_green_id: h.greenId || null,
      source: h.manual ? 'manual' : 'openstreetmap',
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
                {greensOnly && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    OpenStreetMap has {osmGreens.length} greens here but no numbered holes. Starting at hole 1,
                    click each hole&apos;s green on the map; the picker moves to the next hole after each click.
                  </Alert>
                )}
                {warnings.length > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    {warnings.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </Alert>
                )}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 1 }}>
                  <TextField
                    select
                    size="small"
                    label="Place green for hole"
                    value={placeHole}
                    onChange={(e) => setPlaceHole(e.target.value === '' ? '' : Number(e.target.value))}
                    sx={{ minWidth: 200 }}
                  >
                    <MenuItem value="">Off (view only)</MenuItem>
                    {Array.from({ length: holeCount }, (_, i) => i + 1).map((n) => (
                      <MenuItem key={n} value={n}>
                        Hole {n}{holes.some((h) => h.holeNumber === n) ? '' : ' (missing)'}
                      </MenuItem>
                    ))}
                  </TextField>
                  {placeHole !== '' && !placingExisting && coursePars[placeHole] == null && (
                    <TextField
                      size="small"
                      type="number"
                      label="Par"
                      value={newPar}
                      onChange={(e) => setNewPar(Math.min(6, Math.max(3, Number(e.target.value) || 4)))}
                      sx={{ width: 90 }}
                    />
                  )}
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {placeHole === ''
                      ? 'To fix or add a green, pick its hole, then click its green on the map.'
                      : `Click hole ${placeHole}'s green. Clicking a drawn green keeps its outline; clicking anywhere else places a point (middle distance only).`}
                  </Typography>
                  {editedHoles && (
                    <Button size="small" onClick={() => setEditedHoles(null)}>
                      Undo manual changes
                    </Button>
                  )}
                </Stack>
                <GreenMapPreview
                  holes={holes}
                  otherGreens={otherGreens}
                  fitKey={selectedCourse}
                  onMapClick={placeHole === '' ? undefined : handleMapClick}
                />
                <Box sx={{ maxHeight: 360, overflow: 'auto' }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>Hole</TableCell>
                        <TableCell>Par</TableCell>
                        <TableCell>Green</TableCell>
                        <TableCell>Gap (m)</TableCell>
                        <TableCell>Source</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {holes.map((h) => (
                        <TableRow key={h.holeNumber} selected={h.holeNumber === placeHole}>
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
                          <TableCell>
                            {h.manual ? (
                              <Chip size="small" color="info" label={h.outline ? 'Assigned by hand' : 'Placed by hand'} />
                            ) : h.greenSource === 'pin' ? (
                              <Chip size="small" label="Flag only" />
                            ) : (
                              'Green outline'
                            )}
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
