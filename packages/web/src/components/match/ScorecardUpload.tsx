import React, { useState, useRef, useCallback } from 'react';
import {
  Box,
  Button,
  Typography,
  CircularProgress,
  IconButton,
  Dialog,
  DialogContent,
  Alert,
  Paper,
} from '@mui/material';
import {
  CameraAlt as CameraIcon,
  Upload as UploadIcon,
  Delete as DeleteIcon,
  ZoomIn as ZoomInIcon,
  Close as CloseIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

interface ScorecardUploadProps {
  playerMatchId: string;
  existingImageUrl: string | null;
  canEdit: boolean;
  onImageUploaded: (url: string) => void;
  onImageRemoved: () => void;
}

const BUCKET_NAME = 'scorecard-images';

export const ScorecardUpload: React.FC<ScorecardUploadProps> = ({
  playerMatchId,
  existingImageUrl,
  canEdit,
  onImageUploaded,
  onImageRemoved,
}) => {
  const supabase = useSupabase();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [expanded, setExpanded] = useState(!existingImageUrl);

  const uploadFile = useCallback(async (file: File) => {
    if (!supabase || !file) return;

    setUploading(true);
    setError(null);

    try {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        throw new Error('Please select an image file');
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('Image must be less than 10MB');
      }

      // Generate unique file path
      const fileExt = file.name.split('.').pop() || 'jpg';
      const filePath = `${playerMatchId}/${Date.now()}.${fileExt}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      // Save URL to player_matches record via RPC (bypasses RLS)
      const { error: updateError } = await (supabase as any)
        .rpc('update_scorecard_image_url', {
          p_player_match_id: playerMatchId,
          p_image_url: publicUrl,
        });

      if (updateError) {
        console.error('[ScorecardUpload] RPC update error:', updateError);
        throw updateError;
      }

      setExpanded(true);
      onImageUploaded(publicUrl);
    } catch (err: any) {
      console.error('[ScorecardUpload] Upload failed:', err);
      setError(err.message || 'Failed to upload image');
    } finally {
      setUploading(false);
    }
  }, [supabase, playerMatchId, onImageUploaded]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFile(file);
    }
    // Reset input so same file can be selected again
    e.target.value = '';
  }, [uploadFile]);

  const handleRemoveImage = useCallback(async () => {
    if (!supabase || !existingImageUrl) return;

    setUploading(true);
    setError(null);

    try {
      // Extract file path from URL
      const urlParts = existingImageUrl.split(`${BUCKET_NAME}/`);
      if (urlParts.length > 1) {
        const filePath = urlParts[1];
        await supabase.storage.from(BUCKET_NAME).remove([filePath]);
      }

      // Clear URL from player_matches record via RPC (bypasses RLS)
      const { error: updateError } = await (supabase as any)
        .rpc('remove_scorecard_image_url', {
          p_player_match_id: playerMatchId,
        });

      if (updateError) throw updateError;

      setExpanded(false);
      onImageRemoved();
    } catch (err: any) {
      console.error('[ScorecardUpload] Remove failed:', err);
      setError(err.message || 'Failed to remove image');
    } finally {
      setUploading(false);
    }
  }, [supabase, existingImageUrl, playerMatchId, onImageRemoved]);

  return (
    <Paper sx={{ p: 2, mb: 2 }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', mb: expanded ? 1 : 0 }}
        onClick={() => setExpanded(prev => !prev)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle1" fontWeight="bold">
            Scorecard Photo
          </Typography>
          {existingImageUrl && !expanded && (
            <Typography variant="caption" color="success.main" fontWeight="medium">
              ✓ Photo linked
            </Typography>
          )}
        </Box>
        <IconButton size="small">
          {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        </IconButton>
      </Box>

      {expanded && error && (
        <Alert severity="error" sx={{ mb: 1 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {expanded && existingImageUrl ? (
        // Display uploaded image
        <Box>
          <Box
            sx={{
              position: 'relative',
              cursor: 'pointer',
              '&:hover .overlay': { opacity: 1 },
              borderRadius: 1,
              overflow: 'hidden',
              maxHeight: 200,
            }}
            onClick={() => setPreviewOpen(true)}
          >
            <Box
              component="img"
              src={existingImageUrl}
              alt="Scorecard"
              sx={{
                width: '100%',
                maxHeight: 200,
                objectFit: 'cover',
                display: 'block',
              }}
            />
            <Box
              className="overlay"
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                bgcolor: 'rgba(0,0,0,0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: 0,
                transition: 'opacity 0.2s',
              }}
            >
              <ZoomInIcon sx={{ color: 'white', fontSize: 40 }} />
            </Box>
          </Box>

          {canEdit && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <Button
                size="small"
                color="error"
                startIcon={<DeleteIcon />}
                onClick={handleRemoveImage}
                disabled={uploading}
              >
                Remove
              </Button>
              <Button
                size="small"
                startIcon={<UploadIcon />}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                Replace
              </Button>
            </Box>
          )}
        </Box>
      ) : expanded && canEdit ? (
        // Upload buttons
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={uploading ? <CircularProgress size={18} /> : <CameraIcon />}
            onClick={() => cameraInputRef.current?.click()}
            disabled={uploading}
          >
            Take Photo
          </Button>
          <Button
            variant="outlined"
            startIcon={uploading ? <CircularProgress size={18} /> : <UploadIcon />}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            Upload Image
          </Button>
        </Box>
      ) : expanded ? (
        <Typography variant="body2" color="text.secondary">
          No scorecard photo uploaded
        </Typography>
      ) : null}

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {/* Full-screen preview dialog */}
      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogContent sx={{ p: 0, position: 'relative' }}>
          <IconButton
            onClick={() => setPreviewOpen(false)}
            sx={{
              position: 'absolute',
              top: 8,
              right: 8,
              bgcolor: 'rgba(0,0,0,0.5)',
              color: 'white',
              '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' },
              zIndex: 1,
            }}
          >
            <CloseIcon />
          </IconButton>
          {existingImageUrl && (
            <Box
              component="img"
              src={existingImageUrl}
              alt="Scorecard full view"
              sx={{
                width: '100%',
                height: 'auto',
                display: 'block',
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Paper>
  );
};
