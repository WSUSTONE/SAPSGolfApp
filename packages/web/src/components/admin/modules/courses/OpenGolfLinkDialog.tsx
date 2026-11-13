import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

const OPENGOLF_BASE = 'https://api.opengolfapi.org/api/v1';

interface LinkableCourse {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  opengolf_course_id?: string | null;
}

interface OpenGolfCandidate {
  id: string;
  course_name: string;
  city: string | null;
  state: string | null;
  lat: number;
  lng: number;
  holes: number;
  par: number;
}

interface OpenGolfLinkDialogProps {
  open: boolean;
  course: LinkableCourse | null;
  onClose: () => void;
  onLinked: (message: string) => void;
}

const MAX_SUSPICIOUS_MILES = 25;

function isSuspicious(candidate: OpenGolfCandidate, km: number | null): boolean {
  if (!candidate.holes) return true;
  return km != null && km * 0.621371 > MAX_SUSPICIOUS_MILES;
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

async function fetchCandidates(course: LinkableCourse, query: string): Promise<OpenGolfCandidate[]> {
  const urls: string[] = [];
  if (query.trim()) {
    urls.push(`${OPENGOLF_BASE}/courses/search?q=${encodeURIComponent(query.trim())}&limit=15`);
  }
  if (course.latitude != null && course.longitude != null) {
    urls.push(
      `${OPENGOLF_BASE}/courses/search?lat=${course.latitude}&lng=${course.longitude}&limit=15`
    );
  }

  const responses = await Promise.all(urls.map((url) => fetch(url).then((r) => r.json())));
  const byId = new Map<string, OpenGolfCandidate>();
  responses.forEach((data) => {
    (data.courses || []).forEach((c: OpenGolfCandidate) => {
      if (c.lat != null && c.lng != null) byId.set(c.id, c);
    });
  });
  return Array.from(byId.values());
}

const OpenGolfLinkDialog: React.FC<OpenGolfLinkDialogProps> = ({ open, course, onClose, onLinked }) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<OpenGolfCandidate[]>([]);

  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const runSearch = (q: string) => {
    if (!course) return;
    setConfirmId(null);
    setLoading(true);
    setError(null);
    fetchCandidates(course, q)
      .then(setCandidates)
      .catch(() => setError('Could not reach OpenGolf. Try again.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!open || !course) return;
    setQuery(course.name);
    runSearch(course.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, course]);

  const ranked = useMemo(() => {
    if (!course || course.latitude == null || course.longitude == null) {
      return candidates.map((c) => ({ candidate: c, km: null as number | null }));
    }
    return candidates
      .map((c) => ({
        candidate: c,
        km: distanceKm(course.latitude as number, course.longitude as number, c.lat, c.lng),
      }))
      .sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  }, [candidates, course]);

  const handleLink = async (candidate: OpenGolfCandidate) => {
    if (!course) return;
    setSaving(true);
    const update: { opengolf_course_id: string; latitude?: number; longitude?: number } = {
      opengolf_course_id: candidate.id,
    };
    if (course.latitude == null || course.longitude == null) {
      update.latitude = candidate.lat;
      update.longitude = candidate.lng;
    }
    const { data: updated, error: updateError } = await supabase
      .from('courses')
      .update(update)
      .eq('id', course.id)
      .select('id');
    setSaving(false);
    if (updateError) {
      setError(`Could not save link: ${updateError.message}`);
      return;
    }
    if (!updated || updated.length === 0) {
      setError('Link not saved: the database did not allow this update. Check admin permissions on courses.');
      return;
    }
    onLinked(`Linked "${course.name}" to OpenGolf`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Link OpenGolf course</DialogTitle>
      <DialogContent dividers>
        {course && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {course.name}
            {course.city ? ` · ${course.city}` : ''}
            {course.state ? `, ${course.state}` : ''}
            {course.opengolf_course_id ? ' · currently linked' : ''}
          </Typography>
        )}

        <Box component="form" sx={{ display: 'flex', gap: 1, mb: 2 }} onSubmit={(e: React.FormEvent) => { e.preventDefault(); runSearch(query); }}>
          <TextField
            size="small"
            fullWidth
            label="Search OpenGolf by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button type="submit" variant="outlined" disabled={loading || !query.trim()}>
            Search
          </Button>
        </Box>

        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        )}

        {error && (
          <Typography color="error" variant="body2">
            {error}
          </Typography>
        )}

        {!loading && !error && ranked.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No OpenGolf matches found.
          </Typography>
        )}

        {!loading && ranked.length > 0 && (
          <List dense disablePadding>
            {ranked.map(({ candidate, km }) => (
              <ListItemButton
                key={candidate.id}
                disabled={saving}
                onClick={() => {
                  if (isSuspicious(candidate, km) && confirmId !== candidate.id) {
                    setConfirmId(candidate.id);
                    return;
                  }
                  handleLink(candidate);
                }}
                sx={{ borderRadius: 1 }}
              >
                <ListItemText
                  primary={candidate.course_name}
                  secondary={
                    <>
                      {[
                        [candidate.city, candidate.state].filter(Boolean).join(', '),
                        candidate.holes ? `${candidate.holes} holes · par ${candidate.par}` : 'no hole data',
                        km != null ? `${(km * 0.621371).toFixed(1)} mi away` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {isSuspicious(candidate, km) && (
                        <Typography component="span" variant="caption" color="warning.main" display="block">
                          {confirmId === candidate.id
                            ? 'Click again to confirm this link'
                            : 'Check before linking: missing hole data or far from this course'}
                        </Typography>
                      )}
                    </>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default OpenGolfLinkDialog;
