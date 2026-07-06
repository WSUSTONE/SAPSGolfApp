import { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardContent,
  Stack,
  Typography,
  TextField,
  Button,
  Alert,
  Divider,
  CircularProgress,
  Box,
  Chip,
} from '@mui/material';
import SystemUpdateIcon from '@mui/icons-material/SystemUpdate';
import SaveIcon from '@mui/icons-material/Save';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import AdminHero from '../../common/AdminHero';

const PLATFORMS = ['ios', 'android'] as const;
type Platform = (typeof PLATFORMS)[number];

type Draft = { latest_version: string; min_version: string; release_notes: string; updated_at?: string };

const emptyDraft = (): Draft => ({ latest_version: '', min_version: '', release_notes: '' });

// Compare dotted numeric versions: <0 if a<b, 0 if equal, >0 if a>b.
// Returns null if either side isn't clean numeric semver (guard is skipped).
const compareSemver = (a: string, b: string): number | null => {
  const parse = (v: string) => v.split('.').map((p) => Number(p));
  const av = parse(a);
  const bv = parse(b);
  if ([...av, ...bv].some((n) => !Number.isFinite(n))) return null;
  const len = Math.max(av.length, bv.length);
  for (let i = 0; i < len; i += 1) {
    const x = av[i] ?? 0;
    const y = bv[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
};

// Admin management for the mobile app_releases table.
//  - latest_version drives the soft, dismissible "update available" banner.
//  - min_version drives the hard, non-dismissible force-update gate: any
//    installed build BELOW it is blocked until updated. Leave blank to disable
//    forcing. Setting it too high locks every user out until it's corrected.
const AppReleasesManagement = () => {
  const supabase = useSupabase();
  const [drafts, setDrafts] = useState<Record<Platform, Draft>>({ ios: emptyDraft(), android: emptyDraft() });
  const [loading, setLoading] = useState(true);
  const [savingPlatform, setSavingPlatform] = useState<Platform | null>(null);
  const [alert, setAlert] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await (supabase as any).from('app_releases').select('*');
    if (!error && Array.isArray(data)) {
      const next: Record<Platform, Draft> = { ios: emptyDraft(), android: emptyDraft() };
      data.forEach((r: any) => {
        if (r.platform === 'ios' || r.platform === 'android') {
          next[r.platform as Platform] = {
            latest_version: r.latest_version ?? '',
            min_version: r.min_version ?? '',
            release_notes: r.release_notes ?? '',
            updated_at: r.updated_at,
          };
        }
      });
      setDrafts(next);
    } else if (error) {
      setAlert({ severity: 'error', message: error.message || 'Failed to load app releases' });
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (platform: Platform, field: keyof Draft, value: string) => {
    setDrafts((prev) => ({ ...prev, [platform]: { ...prev[platform], [field]: value } }));
  };

  const handleSave = async (platform: Platform) => {
    const d = drafts[platform];
    const latest = d.latest_version.trim();
    const min = d.min_version.trim();
    if (!latest) {
      setAlert({ severity: 'error', message: 'Latest version is required.' });
      return;
    }
    // Client-side mirror of the server guard: block a min above latest before
    // the round-trip, with a friendly message. The RPC enforces it regardless.
    if (min) {
      const cmp = compareSemver(min, latest);
      if (cmp !== null && cmp > 0) {
        setAlert({
          severity: 'error',
          message: `Minimum version (${min}) can't be greater than latest version (${latest}) — that would lock out every user.`,
        });
        return;
      }
    }
    setSavingPlatform(platform);
    setAlert(null);
    try {
      const { error } = await (supabase as any).rpc('admin_upsert_app_release', {
        p_platform: platform,
        p_latest_version: d.latest_version.trim(),
        p_min_version: d.min_version.trim() || null,
        p_release_notes: d.release_notes.trim() || null,
      });
      if (error) throw error;
      setAlert({ severity: 'success', message: `${platform.toUpperCase()} release saved.` });
      await load();
    } catch (err: any) {
      setAlert({ severity: 'error', message: err.message || 'Failed to save release' });
    } finally {
      setSavingPlatform(null);
    }
  };

  return (
    <>
      <AdminHero
        theme="green"
        title="App Releases"
        subtitle="Control the mobile update banner and the force-update gate per platform"
      />

      {alert && (
        <Alert severity={alert.severity} sx={{ mb: 2 }} onClose={() => setAlert(null)}>
          {alert.message}
        </Alert>
      )}

      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Latest version</strong> shows a dismissible “update available” banner when a user is behind.{' '}
        <strong>Minimum version</strong> hard-blocks any older build with a non-dismissible “update required” screen —
        leave it blank to disable forcing. Only raise the minimum for builds that are genuinely broken, and never above a
        version that is actually live in the store, or you will lock everyone out.
      </Alert>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Stack spacing={3}>
          {PLATFORMS.map((platform) => {
            const d = drafts[platform];
            return (
              <Card key={platform}>
                <CardContent>
                  <Stack spacing={2}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <SystemUpdateIcon color="primary" />
                      <Typography variant="h6" component="h2">
                        {platform === 'ios' ? 'iOS' : 'Android'}
                      </Typography>
                      {d.min_version.trim() && (
                        <Chip size="small" color="warning" label={`Force-update ≥ ${d.min_version.trim()}`} />
                      )}
                      {d.updated_at && (
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                          Updated {new Date(d.updated_at).toLocaleString()}
                        </Typography>
                      )}
                    </Stack>
                    <Divider />
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Latest version"
                        size="small"
                        fullWidth
                        placeholder="1.4.13"
                        value={d.latest_version}
                        onChange={(e) => setField(platform, 'latest_version', e.target.value)}
                        helperText="Live store version — drives the soft update banner"
                      />
                      <TextField
                        label="Minimum version (force update)"
                        size="small"
                        fullWidth
                        placeholder="blank = no forced update"
                        value={d.min_version}
                        onChange={(e) => setField(platform, 'min_version', e.target.value)}
                        helperText="Builds below this are hard-blocked"
                      />
                    </Stack>
                    <TextField
                      label="Release notes (optional)"
                      size="small"
                      fullWidth
                      multiline
                      minRows={2}
                      value={d.release_notes}
                      onChange={(e) => setField(platform, 'release_notes', e.target.value)}
                      helperText="Shown beneath the banner / on the update screen"
                    />
                    <Box>
                      <Button
                        variant="contained"
                        startIcon={savingPlatform === platform ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                        onClick={() => handleSave(platform)}
                        disabled={savingPlatform !== null}
                      >
                        Save {platform === 'ios' ? 'iOS' : 'Android'}
                      </Button>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </>
  );
};

export default AppReleasesManagement;
