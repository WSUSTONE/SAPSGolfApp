import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  CloudDownload as DownloadIcon,
  Refresh as RefreshIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useDebugLogger } from '../../../../contexts/DebugLoggingContext';
import type { FileObject } from '@supabase/storage-js';
import {
  DOCUMENTS_BUCKET,
  DocumentMetadata,
  DocumentType,
  MeetingMinutesEntry,
  fetchAllDocumentMetadata,
  formatBytes,
  formatDate,
  parseMeetingMinutesFile,
  sortMeetingMinutesEntries,
} from '../../../../utils/documents';

const sanitizeSegment = (input: string, fallback: string) => {
  const trimmed = input.trim();
  if (!trimmed) return fallback;
  return trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    || fallback;
};

const buildTimestamp = () => {
  return new Date()
    .toISOString()
    .replace(/[-:TZ]/g, '')
    .slice(0, 14);
};

const documentTypeLabels: Record<DocumentType, string> = {
  code_of_conduct: 'Code of Conduct',
  rules: 'Rules',
  bylaws: 'Bylaws',
};

const DocumentsManagement: React.FC = () => {
  const supabase = useSupabase();
  const { showNotification } = useAdmin();
  const logger = useDebugLogger('documents', 'DocumentsManagement');

  const [docType, setDocType] = useState<DocumentType>('code_of_conduct');
  const [docVersion, setDocVersion] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);

  const [minutesDate, setMinutesDate] = useState('');
  const [minutesTitle, setMinutesTitle] = useState('');
  const [minutesFile, setMinutesFile] = useState<File | null>(null);
  const [uploadingMinutes, setUploadingMinutes] = useState(false);
  const [loadingMinutesList, setLoadingMinutesList] = useState(false);
  const [meetingMinutes, setMeetingMinutes] = useState<MeetingMinutesEntry[]>([]);

  const fetchDocuments = useCallback(async () => {
    setLoadingDocuments(true);
    try {
      const metadata = await fetchAllDocumentMetadata(supabase);
      setDocuments(metadata);
    } catch (err) {
      logger('Failed to load document metadata', err);
      showNotification('Failed to load document metadata', 'error');
    } finally {
      setLoadingDocuments(false);
    }
  }, [showNotification, supabase]);

  const fetchMeetingMinutes = useCallback(async () => {
    setLoadingMinutesList(true);
    try {
      const { data, error } = await supabase
        .storage
        .from('meeting_minutes')
        .list('', { limit: 200, sortBy: { column: 'updated_at', order: 'desc' } });

      if (error) {
        throw error;
      }

      const files = (data || []).filter((item) => !item.name.endsWith('/')) as FileObject[];
      const parsed = files.map(parseMeetingMinutesFile);
      setMeetingMinutes(sortMeetingMinutesEntries(parsed));
    } catch (err) {
      logger('Failed to load meeting minutes', err);
      showNotification('Failed to load meeting minutes', 'error');
    } finally {
      setLoadingMinutesList(false);
    }
  }, [supabase, showNotification]);

  useEffect(() => {
    fetchDocuments();
    fetchMeetingMinutes();
  }, [fetchDocuments, fetchMeetingMinutes]);

  const handleUploadDocument = useCallback(async () => {
    if (!docFile) {
      showNotification('Please select a file to upload', 'warning');
      return;
    }

    if (!docVersion.trim()) {
      showNotification('Version is required', 'warning');
      return;
    }

    if (!docTitle.trim()) {
      showNotification('Display title is required', 'warning');
      return;
    }

    setUploadingDocument(true);
    try {
      const versionSegment = sanitizeSegment(docVersion, 'unversioned');
      const titleSegment = sanitizeSegment(docTitle || docFile.name.replace(/\.[^.]+$/, ''), 'document');
      const extension = docFile.name.split('.').pop() || 'pdf';
      const filePath = `${docType}/${buildTimestamp()}__v${versionSegment}__${titleSegment}.${extension}`;

      const { error: uploadError } = await supabase
        .storage
        .from(DOCUMENTS_BUCKET)
        .upload(filePath, docFile, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      const { error: metadataError } = await (supabase as any).rpc('upsert_document_metadata', {
        p_storage_path: filePath,
        p_doc_type: docType,
        p_version: docVersion.trim(),
        p_title: docTitle.trim(),
      });

      if (metadataError) {
        throw metadataError;
      }

      setDocFile(null);
      setDocVersion('');
      setDocTitle('');
      showNotification('Document uploaded successfully', 'success');
      fetchDocuments();
    } catch (err) {
      logger('Failed to upload document', err);
      showNotification('Failed to upload document', 'error');
    } finally {
      setUploadingDocument(false);
    }
  }, [docFile, docTitle, docType, docVersion, fetchDocuments, showNotification, supabase]);

  const handleUploadMeetingMinutes = useCallback(async () => {
    if (!minutesFile || !minutesDate) {
      showNotification('Meeting date and file are required', 'warning');
      return;
    }

    setUploadingMinutes(true);
    try {
      const titleSegment = sanitizeSegment(minutesTitle || minutesFile.name.replace(/\.[^.]+$/, ''), 'meeting-minutes');
      const extension = minutesFile.name.split('.').pop() || 'pdf';
      const filePath = `${minutesDate}__${titleSegment}__${buildTimestamp()}.${extension}`;

      const { error } = await supabase
        .storage
        .from('meeting_minutes')
        .upload(filePath, minutesFile, {
          cacheControl: '3600',
          upsert: false,
        });

      if (error) {
        throw error;
      }

      setMinutesFile(null);
      setMinutesTitle('');
      showNotification('Meeting minutes uploaded successfully', 'success');
      fetchMeetingMinutes();
    } catch (err) {
      logger('Failed to upload meeting minutes', err);
      showNotification('Failed to upload meeting minutes', 'error');
    } finally {
      setUploadingMinutes(false);
    }
  }, [minutesFile, minutesDate, minutesTitle, supabase, showNotification, fetchMeetingMinutes]);

  const handleDownloadDocument = useCallback(async (path: string) => {
    try {
      const { data, error } = await supabase
        .storage
        .from(DOCUMENTS_BUCKET)
        .createSignedUrl(path, 60 * 60);

      if (error || !data?.signedUrl) {
        throw error || new Error('Unable to create download link');
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      logger('Failed to download document file', err);
      showNotification('Failed to generate download link', 'error');
    }
  }, [showNotification, supabase]);

  const handleDownloadMeetingMinutes = useCallback(async (path: string) => {
    try {
      const { data, error } = await supabase
        .storage
        .from('meeting_minutes')
        .createSignedUrl(path, 60 * 60);

      if (error || !data?.signedUrl) {
        throw error || new Error('Unable to create download link');
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      logger('Failed to download meeting minutes file', err);
      showNotification('Failed to generate download link', 'error');
    }
  }, [showNotification, supabase]);

  const selectedLatest = documents.find((doc) => doc.docType === docType) ?? null;

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Document Management
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Upload and manage official documents accessible to league members. Files are stored in Supabase Storage buckets and versioned by upload date.
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Box>
                  <Typography variant="h6">Official Documents</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Upload Code of Conduct, Rules, and Bylaws PDFs into the shared documents bucket.
                  </Typography>
                </Box>
                <IconButton onClick={fetchDocuments} disabled={loadingDocuments} aria-label="Refresh documents list">
                  {loadingDocuments ? <CircularProgress size={20} /> : <RefreshIcon />}
                </IconButton>
              </Stack>

              <Box mt={3}>
                <Stack spacing={2}>
                  <TextField
                    select
                    label="Document Type"
                    value={docType}
                    onChange={(event) => setDocType(event.target.value as DocumentType)}
                    size="small"
                    fullWidth
                  >
                    {Object.entries(documentTypeLabels).map(([value, label]) => (
                      <MenuItem key={value} value={value}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Version"
                    placeholder="e.g. 2025.1"
                    value={docVersion}
                    onChange={(event) => setDocVersion(event.target.value)}
                    size="small"
                    fullWidth
                  />
                  <TextField
                    label="Display Title"
                    placeholder="Optional friendly title"
                    value={docTitle}
                    onChange={(event) => setDocTitle(event.target.value)}
                    size="small"
                    fullWidth
                  />
                  <Button
                    variant="outlined"
                    component="label"
                    startIcon={<UploadIcon />}
                  >
                    {docFile ? 'Replace File' : 'Select File'}
                    <input
                      hidden
                      type="file"
                      accept="application/pdf,.pdf,.doc,.docx"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        setDocFile(file);
                      }}
                    />
                  </Button>
                  {docFile && (
                    <Typography variant="body2" color="text.secondary">
                      Selected: {docFile.name}
                    </Typography>
                  )}
                  <Button
                    variant="contained"
                    onClick={handleUploadDocument}
                    disabled={uploadingDocument || !docFile}
                  >
                    {uploadingDocument ? 'Uploading…' : 'Upload Document'}
                  </Button>
                </Stack>
              </Box>

              <Divider sx={{ my: 3 }} />

              <Typography variant="subtitle1" gutterBottom>
                Latest {documentTypeLabels[docType]}
              </Typography>

              {selectedLatest ? (
                <Box mb={2} p={2} bgcolor="grey.100" borderRadius={1}>
                  <Typography variant="subtitle2" gutterBottom>
                    v{selectedLatest.version} — {selectedLatest.title}
                  </Typography>
                  <Typography variant="body2">
                    Uploaded: {formatDate(selectedLatest.uploadedAt)}
                  </Typography>
                  <Button
                    sx={{ mt: 1 }}
                    size="small"
                    startIcon={<DownloadIcon />}
                    onClick={() => handleDownloadDocument(selectedLatest.storagePath)}
                  >
                    Download Latest
                  </Button>
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No {documentTypeLabels[docType]} have been uploaded yet.
                </Typography>
              )}

              <TableContainer sx={{ mt: 2 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Type</TableCell>
                      <TableCell>Version</TableCell>
                      <TableCell>Title</TableCell>
                      <TableCell>Uploaded</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {documents.length === 0 && !loadingDocuments && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          <Typography variant="body2" color="text.secondary">
                            No documents uploaded yet.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                    {documents.map((entry) => (
                      <TableRow key={entry.id ?? entry.storagePath}>
                        <TableCell>{documentTypeLabels[entry.docType]}</TableCell>
                        <TableCell>v{entry.version}</TableCell>
                        <TableCell>{entry.title}</TableCell>
                        <TableCell>{formatDate(entry.uploadedAt)}</TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => handleDownloadDocument(entry.storagePath)}
                            aria-label={`Download ${entry.title}`}
                          >
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Box>
                  <Typography variant="h6">Meeting Minutes</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Archive meeting minutes by date so members can reference prior discussions and decisions.
                  </Typography>
                </Box>
                <IconButton onClick={fetchMeetingMinutes} disabled={loadingMinutesList} aria-label="Refresh meeting minutes list">
                  {loadingMinutesList ? <CircularProgress size={20} /> : <RefreshIcon />}
                </IconButton>
              </Stack>

              <Box mt={3}>
                <Stack spacing={2}>
                  <TextField
                    label="Meeting Date"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                    value={minutesDate}
                    onChange={(event) => setMinutesDate(event.target.value)}
                    size="small"
                    fullWidth
                  />
                  <TextField
                    label="Title"
                    placeholder="e.g. Board Meeting"
                    value={minutesTitle}
                    onChange={(event) => setMinutesTitle(event.target.value)}
                    size="small"
                    fullWidth
                  />
                  <Button
                    variant="outlined"
                    component="label"
                    startIcon={<UploadIcon />}
                  >
                    {minutesFile ? 'Replace File' : 'Select File'}
                    <input
                      hidden
                      type="file"
                      accept="application/pdf,.pdf,.doc,.docx"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        setMinutesFile(file);
                      }}
                    />
                  </Button>
                  {minutesFile && (
                    <Typography variant="body2" color="text.secondary">
                      Selected: {minutesFile.name}
                    </Typography>
                  )}
                  <Button
                    variant="contained"
                    onClick={handleUploadMeetingMinutes}
                    disabled={uploadingMinutes || !minutesFile || !minutesDate}
                  >
                    {uploadingMinutes ? 'Uploading…' : 'Upload Meeting Minutes'}
                  </Button>
                </Stack>
              </Box>

              <Divider sx={{ my: 3 }} />

              <Typography variant="subtitle1" gutterBottom>
                Archive
              </Typography>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Title</TableCell>
                      <TableCell>Uploaded</TableCell>
                      <TableCell align="right">Size</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {meetingMinutes.length === 0 && !loadingMinutesList && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          <Typography variant="body2" color="text.secondary">
                            No meeting minutes uploaded yet.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                    {meetingMinutes.map((entry) => (
                      <TableRow key={entry.path}>
                        <TableCell>{entry.meetingDate || 'Unknown'}</TableCell>
                        <TableCell>{entry.title}</TableCell>
                        <TableCell>{formatDate(entry.uploadedAt)}</TableCell>
                        <TableCell align="right">{formatBytes(entry.size)}</TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => handleDownloadMeetingMinutes(entry.path)}
                            aria-label={`Download meeting minutes for ${entry.meetingDate || entry.title}`}
                          >
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default DocumentsManagement;
