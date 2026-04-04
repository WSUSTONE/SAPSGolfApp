import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardActionArea,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Grid,
  Stack,
} from '@mui/material';
import {
  CalendarMonth as CalendarMonthIcon,
  Description as DescriptionIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import type { FileObject } from '@supabase/storage-js';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import {
  MeetingMinutesEntry,
  formatBytes,
  formatDate,
  parseMeetingMinutesFile,
  sortMeetingMinutesEntries,
} from '../utils/documents';
import MainHero from '../components/common/MainHero';
import { Typography } from '@mui/material';

const MEETING_MINUTES_BUCKET = 'meeting_minutes';

type GroupedMinutes = Record<string, MeetingMinutesEntry[]>;

const buildGroupedMinutes = (entries: MeetingMinutesEntry[]): GroupedMinutes => {
  return entries.reduce<GroupedMinutes>((groups, entry) => {
    const year = entry.meetingDate ? entry.meetingDate.slice(0, 4) : 'Unscheduled';
    if (!groups[year]) {
      groups[year] = [];
    }
    groups[year].push(entry);
    return groups;
  }, {});
};

const MeetingMinutesPage = () => {
  const supabase = useSupabase();
  const logger = useDebugLogger('documents', 'MeetingMinutesPage');
  const [entries, setEntries] = useState<MeetingMinutesEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [openingPath, setOpeningPath] = useState<string | null>(null);

  useEffect(() => {
    const fetchMinutes = async () => {
      setLoading(true);
      setError(null);

      try {
        const { data, error: storageError } = await supabase
          .storage
          .from(MEETING_MINUTES_BUCKET)
          .list('', { limit: 500, sortBy: { column: 'updated_at', order: 'desc' } });

        if (storageError) {
          throw storageError;
        }

        const files = (data ?? []).filter((file) => !file.name.endsWith('/')) as FileObject[];
        const parsed = files.map(parseMeetingMinutesFile);
        const sorted = sortMeetingMinutesEntries(parsed);
        setEntries(sorted);
      } catch (fetchError: any) {
        logger('Failed to load minutes', fetchError);
        setError(fetchError.message ?? 'Failed to load meeting minutes.');
      } finally {
        setLoading(false);
      }
    };

    fetchMinutes();
  }, [supabase]);

  const grouped = useMemo(() => buildGroupedMinutes(entries), [entries]);
  const orderedYears = useMemo(() => Object.keys(grouped).sort((a, b) => b.localeCompare(a)), [grouped]);

  const handleOpen = async (path: string) => {
    const previewWindow = window.open('', '_blank');
    try {
      setOpeningPath(path);
      const { data, error: downloadError } = await supabase
        .storage
        .from(MEETING_MINUTES_BUCKET)
        .download(path);

      if (downloadError || !data) {
        throw downloadError || new Error('Unable to fetch meeting minutes');
      }

      const objectUrl = URL.createObjectURL(data);
      if (previewWindow) {
        previewWindow.location.href = objectUrl;
      } else {
        window.open(objectUrl, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60 * 1000);
    } catch (error: any) {
      logger('Failed to open minutes', error);
      previewWindow?.close();
      setError('Unable to open meeting minutes. Please try again.');
    } finally {
      setOpeningPath(null);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Stack spacing={4}>
        <MainHero
          title="Meeting Minutes Archive"
          subtitle="Browse and download official SAPS meeting minutes"
        />

        {error && <Alert severity="error">{error}</Alert>}

        {loading ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress />
          </Box>
        ) : entries.length === 0 ? (
          <Alert severity="info">No meeting minutes have been published yet.</Alert>
        ) : (
          orderedYears.map((year) => (
            <Stack key={year} spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <CalendarMonthIcon color="action" />
                <Typography variant="h5" component="h2">
                  {year === 'Unscheduled' ? 'Undated Meetings' : `${year} Minutes`}
                </Typography>
                <Chip label={`${grouped[year].length} meetings`} size="small" />
              </Stack>

              <Grid container spacing={2}>
                {grouped[year].map((entry) => (
                  <Grid item xs={12} md={6} key={entry.path}>
                    <Card elevation={2} sx={{ height: '100%' }}>
                      <CardActionArea onClick={() => handleOpen(entry.path)} disabled={openingPath === entry.path}>
                        <CardContent>
                          <Stack direction="row" spacing={2} alignItems="center">
                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                              <DescriptionIcon />
                            </Avatar>
                            <Box>
                              <Typography variant="subtitle2" color="text.secondary">
                                {entry.meetingDate
                                  ? formatDate(new Date(entry.meetingDate), { dateStyle: 'long' })
                                  : 'Date TBD'}
                              </Typography>
                              <Typography variant="h6" component="h3">
                                {entry.title}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                Uploaded {formatDate(entry.uploadedAt, { dateStyle: 'medium', timeStyle: 'short' })} • {formatBytes(entry.size)}
                              </Typography>
                            </Box>
                          </Stack>
                        </CardContent>
                      </CardActionArea>
                      <CardActions>
                        <Button
                          size="small"
                          startIcon={<OpenInNewIcon />}
                          onClick={() => handleOpen(entry.path)}
                          disabled={openingPath === entry.path}
                        >
                          {openingPath === entry.path ? 'Opening…' : 'Open in Browser'}
                        </Button>
                      </CardActions>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Stack>
          ))
        )}
      </Stack>
    </Container>
  );
};

export default MeetingMinutesPage;
