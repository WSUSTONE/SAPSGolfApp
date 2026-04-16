import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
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
  CloudUpload as UploadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
  Refresh as RefreshIcon,
  PictureAsPdf as PdfIcon,
  Image as ImageIcon,
  InsertDriveFile as FileIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import { useAdmin } from '../../../../contexts/AdminContext';
import AdminHero from '../../common/AdminHero';
import { format } from 'date-fns';

interface Flyer {
  id: string;
  title: string;
  description: string | null;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number | null;
  is_active: boolean;
  display_order: number;
  updated_at: string;
}

const getFileIcon = (fileType: string | null | undefined) => {
  if (fileType?.includes('pdf')) return <PdfIcon color="error" />;
  if (fileType?.includes('image')) return <ImageIcon color="primary" />;
  return <FileIcon />;
};

const formatFileSize = (bytes: number | null): string => {
  if (!bytes) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const FlyersManagement: React.FC = () => {
  const supabase = useSupabase();
  const { showNotification, showConfirmDialog } = useAdmin();

  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingFlyer, setEditingFlyer] = useState<Flyer | null>(null);
  
  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(0);

  const fetchFlyers = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .order('display_order', { ascending: true })
        .order('updated_at', { ascending: false });

      if (error) throw error;
      setFlyers(data || []);
    } catch (err) {
      console.error('Failed to load flyers:', err);
      showNotification('Failed to load flyers', 'error');
    } finally {
      setLoading(false);
    }
  }, [supabase, showNotification]);

  useEffect(() => {
    fetchFlyers();
  }, [fetchFlyers]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setFile(null);
    setIsActive(true);
    setDisplayOrder(0);
    setEditingFlyer(null);
  };

  const openCreateDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (flyer: Flyer) => {
    setEditingFlyer(flyer);
    setTitle(flyer.title);
    setDescription(flyer.description || '');
    setIsActive(flyer.is_active);
    setDisplayOrder(flyer.display_order);
    setFile(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    resetForm();
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null;
    setFile(selectedFile);
    if (selectedFile && !title) {
      setTitle(selectedFile.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      showNotification('Title is required', 'warning');
      return;
    }

    // For new flyers, file is required
    if (!editingFlyer && !file) {
      showNotification('Please select a file to upload', 'warning');
      return;
    }

    setUploading(true);
    try {
      let filePath = editingFlyer?.file_path || '';
      let fileName = editingFlyer?.file_name || '';
      let fileType = editingFlyer?.file_type || '';
      let fileSize = editingFlyer?.file_size || null;

      // Upload new file if selected
      if (file) {
        const extension = file.name.split('.').pop() || '';
        const timestamp = Date.now();
        const safeName = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        filePath = `flyers/${timestamp}-${safeName}.${extension}`;
        fileName = file.name;
        fileType = file.type;
        fileSize = file.size;

        const { error: uploadError } = await supabase
          .storage
          .from('documents')
          .upload(filePath, file, {
            cacheControl: '3600',
            upsert: false,
          });

        if (uploadError) throw uploadError;

        // Delete old file if editing
        if (editingFlyer && editingFlyer.file_path !== filePath) {
          // Delete old file if path changed
          if (editingFlyer.file_path !== filePath) {
            await supabase.storage.from('documents').remove([editingFlyer.file_path]);
          }
        }
      }

      const flyerData = {
        title: title.trim(),
        description: description.trim() || null,
        file_path: filePath,
        file_name: fileName,
        file_type: fileType,
        file_size: fileSize,
        is_active: isActive,
        display_order: displayOrder,
      };

      if (editingFlyer) {
        const { error } = await supabase
          .from('documents')
          .update(flyerData)
          .eq('id', editingFlyer.id);
        if (error) throw error;
        showNotification('Flyer updated successfully', 'success');
      } else {
        const { error } = await supabase.from('documents').insert(flyerData);
        if (error) throw error;
        showNotification('Flyer uploaded successfully', 'success');
      }

      closeDialog();
      fetchFlyers();
    } catch (err) {
      console.error('Failed to save flyer:', err);
      showNotification('Failed to save flyer', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (flyer: Flyer) => {
    const confirmed = await showConfirmDialog(
      'Delete Flyer',
      `Are you sure you want to delete "${flyer.title}"? This action cannot be undone.`,
      'Delete',
      'error'
    );

    if (!confirmed) return;

    try {
      // Delete from storage first
      if (flyer.file_path) {
        await supabase.storage.from('documents').remove([flyer.file_path]);
      }
      
      // Delete from database
      const { error } = await supabase.from('documents').delete().eq('id', flyer.id);
      if (error) throw error;

      showNotification('Flyer deleted successfully', 'success');
      fetchFlyers();
    } catch (err) {
      console.error('Failed to delete flyer:', err);
      showNotification('Failed to delete flyer', 'error');
    }
  };

  const handleView = async (flyer: Flyer) => {
    try {
      const { data } = await supabase
        .storage
        .from('documents')
        .getPublicUrl(flyer.file_path);
      
      if (data?.publicUrl) {
        window.open(data.publicUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      console.error('Failed to get public URL:', err);
      showNotification('Failed to open flyer', 'error');
    }
  };

  return (
    <Box>
      <AdminHero
        title="Flyers & Announcements"
        subtitle="Upload and manage league flyers, announcements, and shared documents"
        theme="blue"
      />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
            <Box>
              <Typography variant="h6">League Flyers</Typography>
              <Typography variant="body2" color="text.secondary">
                Upload PDFs, images, or documents to share with league members
              </Typography>
            </Box>
            <Stack direction="row" spacing={1}>
              <IconButton onClick={fetchFlyers} disabled={loading} aria-label="Refresh">
                {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
              </IconButton>
              <Button
                variant="contained"
                startIcon={<UploadIcon />}
                onClick={openCreateDialog}
              >
                Upload Flyer
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <TableContainer component={Card}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Order</TableCell>
              <TableCell>Title</TableCell>
              <TableCell>File</TableCell>
              <TableCell>Size</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {flyers.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                    No flyers uploaded yet. Click "Upload Flyer" to add one.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {flyers.map((flyer) => (
              <TableRow key={flyer.id}>
                <TableCell>{flyer.display_order}</TableCell>
                <TableCell>
                  <Typography variant="body2" fontWeight="medium">
                    {flyer.title}
                  </Typography>
                  {flyer.description && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      {flyer.description}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    {getFileIcon(flyer.file_type)}
                    <Typography variant="body2" noWrap sx={{ maxWidth: 150 }}>
                      {flyer.file_name}
                    </Typography>
                  </Stack>
                </TableCell>
                <TableCell>{formatFileSize(flyer.file_size)}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={flyer.is_active ? 'Active' : 'Hidden'}
                    color={flyer.is_active ? 'success' : 'default'}
                  />
                </TableCell>
                <TableCell>
                  {format(new Date(flyer.updated_at), 'MMM d, yyyy')}
                </TableCell>
                <TableCell align="right">
                  <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                    <IconButton
                      size="small"
                      onClick={() => handleView(flyer)}
                      aria-label="View"
                      title="View"
                    >
                      <ViewIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => openEditDialog(flyer)}
                      aria-label="Edit"
                      title="Edit"
                    >
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => handleDelete(flyer)}
                      aria-label="Delete"
                      title="Delete"
                      color="error"
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingFlyer ? 'Edit Flyer' : 'Upload New Flyer'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ mt: 1 }}>
            <TextField
              label="Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              fullWidth
              placeholder="e.g., Spring Tournament Flyer"
            />
            
            <TextField
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              multiline
              rows={2}
              placeholder="Optional description or notes"
            />

            <TextField
              label="Display Order"
              type="number"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 0)}
              fullWidth
              helperText="Lower numbers appear first"
            />

            <Box>
              <Button
                variant="outlined"
                component="label"
                startIcon={<UploadIcon />}
                fullWidth
              >
                {file ? 'Replace File' : editingFlyer ? 'Replace File (Optional)' : 'Select File *'}
                <input
                  hidden
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleFileSelect}
                />
              </Button>
              {file && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Selected: {file.name} ({formatFileSize(file.size)})
                </Typography>
              )}
              {editingFlyer && !file && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Current file: {editingFlyer.file_name}
                </Typography>
              )}
            </Box>

            <Divider />

            <Box>
              <Typography variant="body2" gutterBottom>
                Status
              </Typography>
              <Stack direction="row" spacing={1}>
                <Chip
                  label="Active"
                  color={isActive ? 'success' : 'default'}
                  onClick={() => setIsActive(true)}
                  variant={isActive ? 'filled' : 'outlined'}
                  sx={{ cursor: 'pointer' }}
                />
                <Chip
                  label="Hidden"
                  color={!isActive ? 'warning' : 'default'}
                  onClick={() => setIsActive(false)}
                  variant={!isActive ? 'filled' : 'outlined'}
                  sx={{ cursor: 'pointer' }}
                />
              </Stack>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={uploading || !title.trim() || (!editingFlyer && !file)}
            startIcon={uploading ? <CircularProgress size={16} /> : null}
          >
            {uploading ? 'Saving...' : editingFlyer ? 'Save Changes' : 'Upload'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default FlyersManagement;
